import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { normalizeInternationalPhone } from "@/lib/phone";
import { koraInitializeCharge, generateReference, isKoraMock } from "@/lib/kora";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { initializePaymentSchema } from "@/lib/validation";
import { getLocalizedPlanPrice } from "@/lib/currency.service";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getRegionalConfig } from "@/lib/geo/country-config";
import { getAppBaseUrl } from "@/lib/payments/app-url";

// Spec endpoint: POST /api/payments/kora/initialize
// Reuses same logic as /api/payments/initialize (DB is source of truth for price)
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized — please login", code: "UNAUTHORIZED" }, { status: 401 });

  try {
    getAppBaseUrl();
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Application base URL is misconfigured",
        code: "APP_URL_MISCONFIGURED",
      },
      { status: 500 }
    );
  }

  const ip = getClientIp(req);
  const rl = rateLimit(`pay_kora_init:${session.userId}:${ip}`, 5, 60_000);
  if (!rl.allowed) return NextResponse.json({ success: false, error: "Too many payment attempts, try later", code: "RATE_LIMITED" }, { status: 429 });

  const body = await req.json().catch(() => null);
  const planId: string = body?.planId;
  const phoneRaw: string = body?.phoneNumber || body?.phone || "";
  const parsed = initializePaymentSchema.safeParse({
    planId,
    phoneNumber: phoneRaw,
    countryCode: body?.countryCode,
    paymentMethod: body?.paymentMethod,
  });
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.errors[0]?.message, code: "VALIDATION_ERROR" }, { status: 400 });

  let plan: any = null;
  try {
    plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: "Database unavailable", code: "DB_UNAVAILABLE" }, { status: 500 });
  }
  if (!plan || !plan.isActive) return NextResponse.json({ success: false, error: "Package not available", code: "NOT_AVAILABLE" }, { status: 400 });

  let user: any = null;
  try {
    user = await prisma.user.findUnique({ where: { id: session.userId } });
  } catch {}
  if (!user) return NextResponse.json({ success: false, error: "User not found", code: "NOT_FOUND" }, { status: 404 });

  // Server-authoritative country & payment configuration validation
  const geo = await resolveRegionalContext({
    headers: req.headers as any,
    cookies: req.cookies as any,
    ip,
    userCountry: user.countryCode || null,
    userCountrySource: user.countrySource || null,
  });
  const requestedCode = parsed.data.countryCode;
  const cfg = (requestedCode ? getRegionalConfig(requestedCode) : null) || geo.regional;
  if (!cfg) {
    return NextResponse.json({ success: false, error: "Unsupported country", code: "UNSUPPORTED_COUNTRY" }, { status: 400 });
  }

  // Validate against DB CountryCurrency.isEnabled
  const dbCountry = await prisma.countryCurrency.findUnique({ where: { countryCode: cfg.countryCode } }).catch(() => null);
  if (!cfg.isPaymentSupported || !cfg.paymentMethods.length || (dbCountry && !dbCountry.isEnabled)) {
    return NextResponse.json({ success: false, error: `Payments are not enabled for ${cfg.country} (${cfg.currency})`, code: "UNSUPPORTED_COUNTRY" }, { status: 400 });
  }

  // Validate Kora payment channel
  const chosenMethod = (parsed.data.paymentMethod || cfg.paymentMethods[0]).toLowerCase();
  if (!cfg.paymentMethods.includes(chosenMethod)) {
    return NextResponse.json({ success: false, error: `Payment method ${chosenMethod} is not supported in ${cfg.country}`, code: "UNSUPPORTED_PAYMENT_METHOD" }, { status: 400 });
  }

  const phone = normalizeInternationalPhone(phoneRaw, cfg.countryCode);
  if (!phone) return NextResponse.json({ success: false, error: `Invalid phone number for ${cfg.country}`, code: "INVALID_PHONE" }, { status: 400 });

  const localized = await getLocalizedPlanPrice({ id: plan.id, price: plan.price.toString(), currency: (plan as any).currency || "KES" }, cfg.countryCode);
  const amountStr = localized.amount.toString();
  const currency = localized.currency;
  const pricingSource = localized.source;
  const exchangeRate = localized.rate?.toString() || null;

  // M8: If user changed country during checkout, safely cancel any older pending/initiated attempt for this plan in a different country/currency
  try {
    await prisma.payment.updateMany({
      where: {
        userId: user.id,
        planId: plan.id,
        status: { in: ["INITIATED", "PENDING"] },
        OR: [
          { countryCode: { not: cfg.countryCode } },
          { currency: { not: currency } },
        ],
      },
      data: { status: "CANCELLED" },
    });
  } catch {}

  const reference = generateReference();

  let payment: any = null;
  try {
    payment = await prisma.payment.create({
      data: {
        userId: user.id,
        planId: plan.id,
        reference,
        amount: localized.amount as any,
        currency,
        phoneNumber: phone,
        status: "INITIATED",
        paymentMethod: chosenMethod.toUpperCase(),
        countryCode: cfg.countryCode,
        originalAmount: plan.price as any,
        originalCurrency: (plan as any).currency || "KES",
        exchangeRate: exchangeRate as any,
        chargedAmount: localized.amount as any,
        chargedCurrency: currency,
        pricingSource,
        pricingTimestamp: new Date(),
      },
    });
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ success: false, error: "Duplicate reference, retry", code: "DUPLICATE" }, { status: 409 });
    return NextResponse.json({ success: false, error: "Failed to create payment", code: "DB_ERROR" }, { status: 500 });
  }

  const kora = await koraInitializeCharge({
    reference,
    amount: amountStr,
    currency,
    phoneNumber: phone,
    email: user.email,
    narration: `ScoreDash ${plan.name}`,
    paymentMethod: chosenMethod,
  });

  if (!kora.ok) {
    try {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED", providerResponse: kora.raw as any } });
    } catch {}
    return NextResponse.json({ success: false, error: (kora as any).error || "Payment initiation failed", code: "PROVIDER_ERROR" }, { status: 502 });
  }

  let updated: any = null;
  try {
    updated = await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "PENDING", providerReference: kora.providerReference, checkoutUrl: kora.checkoutUrl, providerResponse: kora.raw as any },
    });
  } catch {}

  if (isKoraMock()) {
    setTimeout(async () => {
      try {
        const p = await prisma.payment.findUnique({ where: { reference } });
        if (!p || p.status !== "PENDING") return;
        const { handleSuccessfulPayment } = await import("@/lib/payment-helpers");
        await handleSuccessfulPayment(reference, kora.providerReference || reference, currency, amountStr, { mock: true });
      } catch {}
    }, 4000);
  }

  return NextResponse.json({
    success: true,
    reference: updated?.reference || reference,
    status: updated?.status || "PENDING",
    checkout_url: updated?.checkoutUrl || kora.checkoutUrl,
    checkoutUrl: updated?.checkoutUrl || kora.checkoutUrl,
    amount: amountStr,
    currency,
    countryCode: cfg.countryCode,
    paymentMethod: chosenMethod,
  });
}
