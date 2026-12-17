import { prisma } from "@/lib/prisma";
import { calculateExpiration, renewalStartsAt } from "@/lib/subscription";
import type { PaymentProviderId } from "@/lib/payments/types";

export interface FulfillmentVerificationContext {
  expectedProvider?: PaymentProviderId;
  expectedUserId?: string;
  expectedPlanId?: string;
  paymentChannel?: string | null;
  verificationStatus?: string;
  paidAt?: Date | string | null;
}

export async function handleSuccessfulPayment(
  reference: string,
  providerReference: string | null,
  currency: string,
  amountStr: string | null,
  raw: any,
  context?: FulfillmentVerificationContext
) {
  const payment: any = await prisma.payment.findUnique({ where: { reference }, include: { plan: true } });
  if (!payment) throw new Error("Payment not found for reference " + reference);

  // Validate provider, user ownership, and subscription plan if supplied
  if (context?.expectedProvider && payment.provider && payment.provider !== context.expectedProvider) {
    throw new Error(`Provider mismatch expected ${payment.provider} got ${context.expectedProvider}`);
  }
  if (context?.expectedUserId && payment.userId !== context.expectedUserId) {
    throw new Error(`Transaction ownership mismatch for reference ${reference}`);
  }
  if (context?.expectedPlanId && payment.planId !== context.expectedPlanId) {
    throw new Error(`Subscription plan mismatch expected ${payment.planId} got ${context.expectedPlanId}`);
  }

  if (payment.status === "SUCCESSFUL") return { already: true, payment }; // idempotent

  // Validate amount/currency against immutable snapshot (chargedAmount/currency if multi-currency, else amount/currency)
  const expectedCurrency = (payment.chargedCurrency || payment.currency || "").toUpperCase();
  const gotCurrency = currency ? currency.toUpperCase() : "";
  const expectedAmount = payment.chargedAmount != null ? payment.chargedAmount.toString() : payment.amount.toString();
  if (gotCurrency && gotCurrency !== expectedCurrency) {
    throw new Error(`Currency mismatch expected ${expectedCurrency} got ${gotCurrency}`);
  }
  if (amountStr != null && amountStr !== "") {
    const expected = Number(expectedAmount);
    const got = Number(String(amountStr).replace(/[^0-9.]/g, ""));
    if (!isNaN(expected) && !isNaN(got) && Math.abs(expected - got) > 0.01) {
      throw new Error(`Amount mismatch expected ${expected} got ${got}`);
    }
  }
  // Also validate countryCode if present (must match snapshot)
  if (payment.countryCode && raw && raw.countryCode && raw.countryCode !== payment.countryCode) {
    console.warn("[audit] country mismatch reference=%s expected %s got %s", reference, payment.countryCode, raw.countryCode);
  }

  // Determine subscription window — queue after existing active (never destroy)
  const plan = payment.plan as any;
  const now = new Date();
  const paidAt = context?.paidAt ? new Date(context.paidAt) : now;

  const result = await prisma.$transaction(async (tx) => {
    // Re-read inside transaction for atomic idempotency under concurrent webhook + callback
    const current: any = await tx.payment.findUnique({ where: { id: payment.id } });
    if (current?.status === "SUCCESSFUL") {
      const existingSub = await tx.subscription.findUnique({ where: { paymentId: payment.id } });
      return { already: true, payment: current, subscription: existingSub };
    }

    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "SUCCESSFUL",
        providerReference: providerReference || payment.providerReference,
        paymentChannel: context?.paymentChannel || payment.paymentChannel || undefined,
        verificationStatus: context?.verificationStatus || "VERIFIED",
        paidAt: isNaN(paidAt.getTime()) ? now : paidAt,
        verifiedAt: now,
        providerResponse: raw as any,
      },
    });

    // If a subscription already exists for this payment (retry/race), return it without extending twice
    const existingSub = await tx.subscription.findUnique({ where: { paymentId: payment.id } });
    if (existingSub) return { already: true, payment: updatedPayment, subscription: existingSub };

    // Find active sub for renewal policy inside transaction
    const existing = await tx.subscription.findFirst({
      where: { userId: payment.userId, status: "ACTIVE", expiresAt: { gt: now } },
      orderBy: { expiresAt: "desc" },
    });
    const startsAt = renewalStartsAt(existing?.expiresAt || null, now);
    const expiresAt = calculateExpiration(startsAt, plan);

    const sub = await tx.subscription.create({
      data: {
        userId: payment.userId,
        planId: plan.id,
        paymentId: payment.id,
        startsAt,
        expiresAt,
        status: "ACTIVE",
      },
    });

    console.info(
      "[audit] payment_success provider=%s reference=%s user=%s plan=%s amount=%s %s expires=%s",
      payment.provider || "KORA",
      reference,
      payment.userId,
      plan.name,
      expectedAmount,
      expectedCurrency,
      expiresAt.toISOString()
    );

    return { already: false, payment: updatedPayment, subscription: sub };
  });

  return result;
}
