import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { verifyPaystackWebhookSignature } from "@/lib/payments/paystack.adapter";
import { verifyAndFulfillPayment } from "@/lib/payments/orchestrator";

const RECOGNIZED_EVENTS = new Set([
  "charge.success",
  "charge.failed",
  "charge.abandoned",
  "charge.reversed",
  "refund.processed",
]);

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`paystack_webhook:${ip}`, 100, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });
  }

  // Raw request body is required for official HMAC-SHA512 signature verification
  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature");

  if (!verifyPaystackWebhookSignature(raw, signature)) {
    console.warn("[paystack webhook] invalid signature");
    return NextResponse.json({ error: "Invalid signature", code: "INVALID_SIGNATURE" }, { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON", code: "INVALID_JSON" }, { status: 400 });
  }

  const eventType: string = String(body?.event || "").toLowerCase();
  const data = body?.data || {};
  const reference: string | undefined = data?.reference || data?.transaction_reference || body?.reference;

  if (!RECOGNIZED_EVENTS.has(eventType)) {
    // Acknowledge unrecognized events cleanly without processing
    return NextResponse.json({ ok: true, ignored: true, event: eventType || "unknown" });
  }

  if (!reference) {
    return NextResponse.json({ error: "Missing reference", code: "MISSING_REFERENCE" }, { status: 400 });
  }

  // Deterministic event identifier for idempotency across retries
  const providerEventId = body?.id || data?.id ? `${eventType}:${body?.id || data?.id}:${reference}` : null;
  const eventReference = providerEventId
    ? `psk_${crypto.createHash("sha256").update(providerEventId).digest("hex").slice(0, 28)}`
    : `psk_${crypto.createHash("sha256").update(raw).digest("hex").slice(0, 28)}`;

  try {
    await prisma.paymentWebhookEvent.create({
      data: {
        provider: "PAYSTACK",
        eventReference,
        paymentReference: reference,
        eventType,
        processingStatus: "PENDING",
        payload: body as any,
      },
    });
  } catch (e: any) {
    if (e?.code === "P2002") {
      return NextResponse.json({ ok: true, already: true, duplicate: true });
    }
    console.warn("[paystack webhook] event log create failed:", e?.message?.slice(0, 200));
  }

  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) {
    await prisma.paymentWebhookEvent
      .update({ where: { eventReference }, data: { processingStatus: "NOT_FOUND", processedAt: new Date() } })
      .catch(() => {});
    return NextResponse.json({ error: "Payment not found", code: "NOT_FOUND" }, { status: 404 });
  }

  if (payment.provider !== "PAYSTACK") {
    await prisma.paymentWebhookEvent
      .update({ where: { eventReference }, data: { processingStatus: "PROVIDER_MISMATCH", processedAt: new Date() } })
      .catch(() => {});
    return NextResponse.json({ error: "Provider mismatch", code: "PROVIDER_MISMATCH" }, { status: 400 });
  }

  // Handle non-success terminal events (never activate a subscription)
  if (eventType === "charge.failed" || eventType === "charge.abandoned" || eventType === "charge.reversed" || eventType === "refund.processed") {
    const mappedStatus =
      eventType === "charge.failed"
        ? "FAILED"
        : eventType === "charge.abandoned"
        ? "ABANDONED"
        : eventType === "charge.reversed"
        ? "REVERSED"
        : "REFUNDED";

    // Only transition if not already SUCCESSFUL (except reversal/refund which can mark REVERSED/REFUNDED)
    const shouldUpdate =
      payment.status !== "SUCCESSFUL" || mappedStatus === "REVERSED" || mappedStatus === "REFUNDED";

    if (shouldUpdate) {
      await prisma.payment
        .update({
          where: { id: payment.id },
          data: {
            status: mappedStatus as any,
            verificationStatus: `WEBHOOK_${mappedStatus}`,
            providerResponse: body as any,
          },
        })
        .catch(() => {});
    }

    await prisma.paymentWebhookEvent
      .update({ where: { eventReference }, data: { processingStatus: "PROCESSED", processedAt: new Date() } })
      .catch(() => {});

    return NextResponse.json({ ok: true, status: mappedStatus });
  }

  // charge.success: always independently verify via Paystack Verification API before activating subscription
  if (payment.status === "SUCCESSFUL") {
    await prisma.paymentWebhookEvent
      .update({ where: { eventReference }, data: { processingStatus: "DUPLICATE", processedAt: new Date() } })
      .catch(() => {});
    return NextResponse.json({ ok: true, already: true, status: "SUCCESSFUL" });
  }

  const outcome = await verifyAndFulfillPayment({
    reference,
    expectedProvider: "PAYSTACK",
    source: "webhook",
    rawEventPayload: body,
  });

  if (outcome.ok) {
    await prisma.paymentWebhookEvent
      .update({
        where: { eventReference },
        data: { processingStatus: outcome.already ? "DUPLICATE" : "PROCESSED", processedAt: new Date() },
      })
      .catch(() => {});
    return NextResponse.json({ ok: true, status: "SUCCESSFUL", already: outcome.already || false });
  }

  await prisma.paymentWebhookEvent
    .update({
      where: { eventReference },
      data: { processingStatus: "FAILED", processedAt: new Date() },
    })
    .catch(() => {});

  if (outcome.code === "AMOUNT_MISMATCH" || outcome.code === "USER_MISMATCH" || outcome.code === "PLAN_MISMATCH") {
    return NextResponse.json({ error: outcome.error, code: outcome.code }, { status: 400 });
  }

  return NextResponse.json({ error: outcome.error || "Verification failed", code: outcome.code || "VERIFY_FAILED" }, { status: 502 });
}
