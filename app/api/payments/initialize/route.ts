import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { normalizeKePhone } from "@/lib/phone";
import { koraInitializeCharge, generateReference, isKoraMock } from "@/lib/kora";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { initializePaymentSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized — please login" }, { status: 401 });

  const ip = getClientIp(req);
  const rl = rateLimit(`pay_init:${session.userId}:${ip}`, 5, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many payment attempts, try later" }, { status: 429 });

  const body = await req.json().catch(() => null);
  const planId: string = body?.planId;
  const phoneRaw: string = body?.phoneNumber || body?.phone || "";
  const parsed = initializePaymentSchema.safeParse({ planId, phoneNumber: phoneRaw });
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.errors[0]?.message, code: "VALIDATION_ERROR" }, { status: 400 });

  const phone = normalizeKePhone(phoneRaw);
  if (!phone) return NextResponse.json({ success: false, error: "Invalid Kenyan phone number", code: "INVALID_PHONE" }, { status: 400 });

  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan || !plan.isActive) return NextResponse.json({ error: "Package not available" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const reference = generateReference();
  const amountStr = plan.price.toString();

  // Create payment INITIATED
  const payment = await prisma.payment.create({
    data: {
      userId: user.id,
      planId: plan.id,
      reference,
      amount: plan.price,
      currency: "KES",
      phoneNumber: phone,
      status: "INITIATED",
      paymentMethod: "MOBILE_MONEY",
    },
  });

  // Call Kora
  const kora = await koraInitializeCharge({
    reference,
    amount: amountStr,
    currency: "KES",
    phoneNumber: phone,
    email: user.email,
    narration: `ScoreDash ${plan.name}`,
  });

  if (!kora.ok) {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED", providerResponse: kora.raw as any } });
    return NextResponse.json({ success: false, error: kora.error || "Payment initiation failed", code: "PROVIDER_ERROR" }, { status: 502 });
  }

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: { status: "PENDING", providerReference: kora.providerReference, checkoutUrl: kora.checkoutUrl, providerResponse: kora.raw as any },
  });

  // Mock auto-confirm after 4s (dev only) — simulates webhook
  if (isKoraMock()) {
    setTimeout(async () => {
      try {
        const p = await prisma.payment.findUnique({ where: { reference } });
        if (!p || p.status !== "PENDING") return;
        // Simulate successful webhook processing inline
        const { handleSuccessfulPayment } = await import("@/lib/payment-helpers");
        await handleSuccessfulPayment(reference, kora.providerReference || reference, "KES", amountStr, { mock: true });
      } catch {}
    }, 4000);
  }

  console.info("[audit] payment_initialize user=%s plan=%s ref=%s phone=%s", session.userId, plan.id, reference, phone);
  return NextResponse.json({ success: true, reference: updated.reference, status: updated.status, checkout_url: updated.checkoutUrl, checkoutUrl: updated.checkoutUrl, amount: amountStr, currency: "KES" });
}
