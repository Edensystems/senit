import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getLocalizedPlanPrice } from "@/lib/currency.service";
import { getRegionalConfig } from "@/lib/geo/country-config";
import { normalizeInternationalPhone } from "@/lib/phone";
import { generateReference } from "@/lib/kora";
import { handleSuccessfulPayment } from "@/lib/payment-helpers";
import { toSubunits, validateMinimumAmount } from "./currency-subunits";
import { koraAdapter } from "./kora.adapter";
import { paystackAdapter } from "./paystack.adapter";
import { getEligibleGatewaysForCountry } from "./country-config.service";
import { getAppBaseUrl } from "./app-url";
import type {
  PaymentProviderId,
  PricingSnapshot,
  ProviderAdapter,
  ProviderVerifyResult,
} from "./types";

export function getProviderAdapter(provider: PaymentProviderId): ProviderAdapter {
  if (provider === "PAYSTACK") return paystackAdapter;
  return koraAdapter;
}

export interface OrchestratorInitInput {
  user: {
    id: string;
    email: string;
    phoneNumber?: string | null;
  };
  plan: {
    id: string;
    name: string;
    code?: string | null;
    price: any;
    currency?: string | null;
    durationHours: number;
    durationValue?: number | null;
    durationUnit?: string | null;
    isActive: boolean;
  };
  countryCode: string;
  provider?: PaymentProviderId;
  paymentMethod?: string | null;
  phoneNumber?: string | null;
}

export type OrchestratorInitOutcome =
  | {
      ok: true;
      provider: PaymentProviderId;
      reference: string;
      providerReference: string | null;
      status: string;
      checkoutUrl: string | null;
      accessCode: string | null;
      amount: string;
      amountInSubunits: number;
      currency: string;
      countryCode: string;
      paymentMethod: string;
      channels: string[];
      pricingSnapshot: PricingSnapshot;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    };

export async function initializeOrchestratedPayment(input: OrchestratorInitInput): Promise<OrchestratorInitOutcome> {
  const { user, plan } = input;
  if (!plan || !plan.isActive) {
    return { ok: false, status: 400, code: "NOT_AVAILABLE", error: "Package not available" };
  }

  const cfg = getRegionalConfig(input.countryCode);
  if (!cfg) {
    return { ok: false, status: 400, code: "UNSUPPORTED_COUNTRY", error: "Unsupported country" };
  }

  // Server-side localized pricing (reuses existing pricing precedence)
  const localized = await getLocalizedPlanPrice(
    { id: plan.id, price: plan.price.toString(), currency: plan.currency || "KES" },
    cfg.countryCode
  );
  const amountStr = localized.amount.toString();
  const currency = localized.currency.toUpperCase();

  // Resolve eligible gateways for this country + currency
  const eligibility = await getEligibleGatewaysForCountry(cfg.countryCode, currency);
  if (eligibility.gateways.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "GATEWAY_UNAVAILABLE",
      error: eligibility.unavailableReason || `Payments are not enabled for ${cfg.country} (${currency})`,
    };
  }

  const chosenProvider: PaymentProviderId = input.provider || eligibility.defaultProvider || eligibility.gateways[0].provider;
  const gatewayOption = eligibility.gateways.find((g) => g.provider === chosenProvider);
  if (!gatewayOption) {
    return {
      ok: false,
      status: 400,
      code: "GATEWAY_DISABLED",
      error: `${chosenProvider} is not enabled or supported for ${cfg.country} (${currency}).`,
    };
  }

  try {
    getAppBaseUrl();
  } catch (error) {
    return {
      ok: false,
      status: 500,
      code: "APP_URL_MISCONFIGURED",
      error: error instanceof Error ? error.message : "Application base URL is misconfigured",
    };
  }

  // Validate currency subunit rules & minimum transaction amount
  const minCheck = validateMinimumAmount(amountStr, currency);
  if (!minCheck.ok) {
    return { ok: false, status: 400, code: "INVALID_AMOUNT", error: minCheck.error || "Invalid transaction amount" };
  }
  let amountInSubunits: number;
  try {
    amountInSubunits = toSubunits(amountStr, currency);
  } catch (e: any) {
    return { ok: false, status: 400, code: "UNSUPPORTED_CURRENCY", error: e?.message || "Unsupported currency" };
  }

  // Validate requested channel against country + provider allowed channels
  const requestedChannel = input.paymentMethod ? input.paymentMethod.trim().toLowerCase() : null;
  let effectiveChannels: string[];
  let chosenMethod: string;

  if (requestedChannel) {
    if (!gatewayOption.channels.includes(requestedChannel)) {
      return {
        ok: false,
        status: 400,
        code: "UNSUPPORTED_PAYMENT_METHOD",
        error: `Payment channel ${requestedChannel} is not enabled for ${chosenProvider} in ${cfg.country}`,
      };
    }
    chosenMethod = requestedChannel;
    effectiveChannels = chosenProvider === "PAYSTACK" ? [requestedChannel] : [requestedChannel];
  } else {
    chosenMethod = gatewayOption.channels[0];
    effectiveChannels = [...gatewayOption.channels];
  }

  // Phone number validation: required for Kora mobile_money; optional for Paystack redirect
  let normalizedPhone: string | null = null;
  const rawPhone = (input.phoneNumber || user.phoneNumber || "").trim();
  if (chosenProvider === "KORA") {
    const phone = normalizeInternationalPhone(rawPhone, cfg.countryCode);
    if (!phone) {
      return { ok: false, status: 400, code: "INVALID_PHONE", error: `Invalid phone number for ${cfg.country}` };
    }
    normalizedPhone = phone;
  } else if (rawPhone) {
    normalizedPhone = normalizeInternationalPhone(rawPhone, cfg.countryCode) || rawPhone;
  }

  // Safely cancel older pending attempts for this plan in a different country/currency
  try {
    await prisma.payment.updateMany({
      where: {
        userId: user.id,
        planId: plan.id,
        status: { in: ["INITIATED", "PENDING"] },
        OR: [{ countryCode: { not: cfg.countryCode } }, { currency: { not: currency } }],
      },
      data: { status: "CANCELLED" },
    });
  } catch {}

  const reference = generateReference();
  const snapshotId = crypto.randomUUID();
  const capturedAt = new Date();
  const exchangeRate = localized.rate ? localized.rate.toString() : null;

  const pricingSnapshot: PricingSnapshot = {
    snapshotId,
    planId: plan.id,
    planName: plan.name,
    planCode: plan.code || null,
    durationHours: plan.durationHours,
    durationValue: plan.durationValue ?? null,
    durationUnit: plan.durationUnit ?? null,
    originalPrice: plan.price.toString(),
    originalCurrency: (plan.currency || "KES").toUpperCase(),
    transactionAmount: amountStr,
    transactionAmountInSubunits: amountInSubunits,
    transactionCurrency: currency,
    countryCode: cfg.countryCode,
    provider: chosenProvider,
    exchangeRate,
    pricingSource: localized.source,
    rateSource: localized.rateSource || null,
    capturedAt: capturedAt.toISOString(),
  };

  // Persist immutable payment record as INITIATED before calling provider
  let payment: any;
  try {
    payment = await prisma.payment.create({
      data: {
        userId: user.id,
        planId: plan.id,
        provider: chosenProvider,
        reference,
        amount: localized.amount as any,
        amountInSubunits,
        currency,
        phoneNumber: normalizedPhone,
        status: "INITIATED",
        paymentMethod: chosenMethod.toUpperCase(),
        paymentChannel: chosenMethod,
        verificationStatus: "UNVERIFIED",
        countryCode: cfg.countryCode,
        originalAmount: plan.price as any,
        originalCurrency: (plan.currency || "KES").toUpperCase(),
        exchangeRate: exchangeRate as any,
        chargedAmount: localized.amount as any,
        chargedCurrency: currency,
        pricingSource: localized.source,
        pricingTimestamp: capturedAt,
        pricingSnapshot: pricingSnapshot as any,
      },
    });
  } catch (e: any) {
    if (e?.code === "P2002") {
      return { ok: false, status: 409, code: "DUPLICATE", error: "Duplicate reference, please retry" };
    }
    return { ok: false, status: 500, code: "DB_ERROR", error: "Failed to create payment record" };
  }

  const adapter = getProviderAdapter(chosenProvider);
  const initRes = await adapter.initialize({
    reference,
    amount: amountStr,
    amountInSubunits,
    currency,
    email: user.email,
    phoneNumber: normalizedPhone,
    narration: `ScoreDash ${plan.name}`,
    paymentMethod: chosenMethod,
    channels: effectiveChannels,
    metadata: {
      userId: user.id,
      subscriptionPlanId: plan.id,
      subscriptionDurationHours: plan.durationHours,
      subscriptionDurationValue: plan.durationValue ?? null,
      subscriptionDurationUnit: plan.durationUnit ?? null,
      countryCode: cfg.countryCode,
      currency,
      internalReference: reference,
      pricingSnapshotId: snapshotId,
    },
  });

  if (!initRes.ok) {
    try {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED", verificationStatus: "INIT_FAILED", providerResponse: initRes.raw as any },
      });
    } catch {}
    return {
      ok: false,
      status: 502,
      code: "PROVIDER_ERROR",
      error: initRes.error || `${chosenProvider} payment initiation failed`,
    };
  }

  try {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "PENDING",
        providerReference: initRes.providerReference,
        checkoutUrl: initRes.checkoutUrl,
        providerResponse: initRes.raw as any,
      },
    });
  } catch {}

  // Kora mock mode preserves existing 4s auto-complete simulation
  if (chosenProvider === "KORA" && adapter.isMock()) {
    setTimeout(async () => {
      try {
        const p = await prisma.payment.findUnique({ where: { reference } });
        if (!p || p.status !== "PENDING") return;
        await handleSuccessfulPayment(reference, initRes.providerReference || reference, currency, amountStr, { mock: true }, {
          expectedProvider: "KORA",
          expectedUserId: user.id,
          expectedPlanId: plan.id,
          paymentChannel: chosenMethod,
          verificationStatus: "VERIFIED_MOCK",
        });
      } catch {}
    }, 4000);
  }

  return {
    ok: true,
    provider: chosenProvider,
    reference,
    providerReference: initRes.providerReference,
    status: "PENDING",
    checkoutUrl: initRes.checkoutUrl,
    accessCode: initRes.accessCode || null,
    amount: amountStr,
    amountInSubunits,
    currency,
    countryCode: cfg.countryCode,
    paymentMethod: chosenMethod,
    channels: effectiveChannels,
    pricingSnapshot,
  };
}

/**
 * Shared backend verification & fulfillment service for both Kora and Paystack.
 * Independently verifies with the provider API before activating any subscription.
 */
export async function verifyAndFulfillPayment(params: {
  reference: string;
  expectedProvider: PaymentProviderId;
  expectedUserId?: string;
  source: "webhook" | "callback" | "manual_check";
  rawEventPayload?: unknown;
}): Promise<{
  ok: boolean;
  status: string;
  already?: boolean;
  code?: string;
  error?: string;
  verify?: ProviderVerifyResult;
}> {
  const payment: any = await prisma.payment.findUnique({ where: { reference: params.reference } });
  if (!payment) {
    return { ok: false, status: "NOT_FOUND", code: "NOT_FOUND", error: "Payment not found" };
  }

  if (payment.provider !== params.expectedProvider) {
    return {
      ok: false,
      status: payment.status,
      code: "PROVIDER_MISMATCH",
      error: `Payment belongs to ${payment.provider}, not ${params.expectedProvider}`,
    };
  }

  if (params.expectedUserId && payment.userId !== params.expectedUserId) {
    return { ok: false, status: payment.status, code: "FORBIDDEN", error: "Transaction ownership mismatch" };
  }

  if (payment.status === "SUCCESSFUL") {
    return { ok: true, status: "SUCCESSFUL", already: true };
  }

  const adapter = getProviderAdapter(params.expectedProvider);
  const verifyRef = params.expectedProvider === "PAYSTACK" ? payment.reference : payment.providerReference || payment.reference;
  const verify = await adapter.verify(verifyRef);

  // Validate provider metadata ownership/plan if present
  const meta = verify.metadata as Record<string, any> | null | undefined;
  if (meta?.userId && meta.userId !== payment.userId) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", verificationStatus: "USER_MISMATCH", providerResponse: verify.raw as any },
    }).catch(() => {});
    return { ok: false, status: "FAILED", code: "USER_MISMATCH", error: "Verified transaction user mismatch", verify };
  }
  if (meta?.subscriptionPlanId && meta.subscriptionPlanId !== payment.planId) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", verificationStatus: "PLAN_MISMATCH", providerResponse: verify.raw as any },
    }).catch(() => {});
    return { ok: false, status: "FAILED", code: "PLAN_MISMATCH", error: "Verified transaction plan mismatch", verify };
  }
  if (verify.reference && verify.reference !== payment.reference && verify.reference !== payment.providerReference) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", verificationStatus: "REFERENCE_MISMATCH", providerResponse: verify.raw as any },
    }).catch(() => {});
    return { ok: false, status: "FAILED", code: "REFERENCE_MISMATCH", error: "Verified transaction reference mismatch", verify };
  }

  // Non-success statuses must NEVER activate a subscription
  if (!verify.ok || verify.status !== "SUCCESSFUL") {
    const nextStatus =
      verify.status === "FAILED" ||
      verify.status === "ABANDONED" ||
      verify.status === "REVERSED" ||
      verify.status === "REFUNDED" ||
      verify.status === "CANCELLED" ||
      verify.status === "EXPIRED"
        ? verify.status
        : verify.status === "PROCESSING"
        ? "PROCESSING"
        : payment.status;

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: nextStatus as any,
        paymentChannel: verify.channel || payment.paymentChannel || undefined,
        verificationStatus: `PROVIDER_${verify.providerStatus.toUpperCase()}`,
        providerResponse: (params.rawEventPayload ? { event: params.rawEventPayload, verify: verify.raw } : verify.raw) as any,
      },
    }).catch(() => {});

    return {
      ok: false,
      status: nextStatus,
      code: verify.status === "PENDING" || verify.status === "PROCESSING" ? "NOT_VERIFIED" : "PAYMENT_NOT_SUCCESSFUL",
      error: verify.error || `Payment status is ${nextStatus}`,
      verify,
    };
  }

  // Validate subunit amount directly if available
  if (verify.amountInSubunits != null && payment.amountInSubunits != null && verify.amountInSubunits !== payment.amountInSubunits) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "FAILED",
        verificationStatus: "AMOUNT_MISMATCH",
        providerResponse: verify.raw as any,
      },
    }).catch(() => {});
    return {
      ok: false,
      status: "FAILED",
      code: "AMOUNT_MISMATCH",
      error: `Amount mismatch expected ${payment.amountInSubunits} subunits got ${verify.amountInSubunits}`,
      verify,
    };
  }

  const verifiedCurrency = verify.currency || payment.chargedCurrency || payment.currency;
  const verifiedAmount = verify.amount || (adapter.isMock() ? (payment.chargedAmount || payment.amount).toString() : null);

  try {
    const fulfilled = await handleSuccessfulPayment(
      payment.reference,
      verify.providerReference || payment.providerReference,
      verifiedCurrency,
      verifiedAmount,
      params.rawEventPayload ? { event: params.rawEventPayload, verify: verify.raw } : verify.raw,
      {
        expectedProvider: params.expectedProvider,
        expectedUserId: payment.userId,
        expectedPlanId: payment.planId,
        paymentChannel: verify.channel || payment.paymentChannel,
        verificationStatus: adapter.isMock() ? "VERIFIED_MOCK" : "VERIFIED",
        paidAt: verify.paidAt,
      }
    );

    return { ok: true, status: "SUCCESSFUL", already: Boolean((fulfilled as any).already), verify };
  } catch (e: any) {
    const msg = e?.message || "Fulfillment failed";
    const isMismatch = msg.includes("Amount mismatch") || msg.includes("Currency mismatch") || msg.includes("mismatch");
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: isMismatch ? "FAILED" : payment.status,
        verificationStatus: isMismatch ? "VALIDATION_FAILED" : "FULFILLMENT_ERROR",
        providerResponse: verify.raw as any,
      },
    }).catch(() => {});
    return { ok: false, status: isMismatch ? "FAILED" : payment.status, code: isMismatch ? "AMOUNT_MISMATCH" : "PROCESSING_ERROR", error: msg, verify };
  }
}
