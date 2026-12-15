import { prisma } from "@/lib/prisma";
import { calculateExpiration, renewalStartsAt } from "@/lib/subscription";

export async function handleSuccessfulPayment(reference: string, providerReference: string | null, currency: string, amountStr: string | null, raw: any) {
  const payment: any = await prisma.payment.findUnique({ where: { reference }, include: { plan: true } });
  if (!payment) throw new Error("Payment not found for reference " + reference);
  if (payment.status === "SUCCESSFUL") return { already: true, payment }; // idempotent

  // Validate amount/currency against immutable snapshot (chargedAmount/currency if multi-currency, else amount/currency)
  const expectedCurrency = payment.chargedCurrency || payment.currency;
  const expectedAmount = payment.chargedAmount != null ? payment.chargedAmount.toString() : payment.amount.toString();
  if (currency && currency !== expectedCurrency) throw new Error(`Currency mismatch expected ${expectedCurrency} got ${currency}`);
  if (amountStr) {
    const expected = Number(expectedAmount);
    const got = Number(String(amountStr).replace(/[^0-9.]/g, ""));
    if (!isNaN(expected) && !isNaN(got) && Math.abs(expected - got) > 0.01) throw new Error(`Amount mismatch expected ${expected} got ${got}`);
  }
  // Also validate countryCode if present (must match snapshot)
  if (payment.countryCode && raw && raw.countryCode && raw.countryCode !== payment.countryCode) {
    console.warn("[audit] country mismatch reference=%s expected %s got %s", reference, payment.countryCode, raw.countryCode);
  }

  // Determine subscription window — queue after existing active (never destroy)
  const plan = payment.plan as any;
  const now = new Date();
  // Find active sub for renewal policy
  const existing = await prisma.subscription.findFirst({
    where: { userId: payment.userId, status: "ACTIVE", expiresAt: { gt: now } },
    orderBy: { expiresAt: "desc" },
  });
  const startsAt = renewalStartsAt(existing?.expiresAt || null, now);
  const expiresAt = calculateExpiration(startsAt, plan);

  const result = await prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: { status: "SUCCESSFUL", providerReference: providerReference || payment.providerReference, paidAt: now, verifiedAt: now, providerResponse: raw as any },
    });

    // If a subscription already exists for this payment (retry), return it
    const existingSub = await tx.subscription.findUnique({ where: { paymentId: payment.id } });
    if (existingSub) return { payment: updatedPayment, subscription: existingSub };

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

    // link back not needed (payment.subscription via relation)
    await tx.payment.update({ where: { id: payment.id }, data: {} });

    console.info("[audit] payment_success reference=%s user=%s plan=%s expires=%s", reference, payment.userId, plan.name, expiresAt.toISOString());

    return { payment: updatedPayment, subscription: sub };
  });

  return { already: false, ...result };
}
