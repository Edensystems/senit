import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { verifyKoraWebhookSignature, koraVerifyCharge, isKoraMock } from "@/lib/kora";
import { handleSuccessfulPayment } from "@/lib/payment-helpers";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`kora_webhook:${ip}`, 100, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });
  const raw = await req.text();
  const sig = req.headers.get("x-kora-signature") || req.headers.get("x-korapay-signature") || req.headers.get("x-signature") || req.headers.get("x-webhook-signature");

  const okSig = verifyKoraWebhookSignature(raw, sig);
  if (!okSig && !isKoraMock()) {
    console.warn("[kora webhook] invalid signature");
    return NextResponse.json({ error: "Invalid signature", code: "INVALID_SIGNATURE" }, { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON", code: "INVALID_JSON" }, { status: 400 });
  }

  const data = body.data || body;
  const reference: string | undefined = data.reference || data.payment_reference || body.reference || data.paymentReference;
  const statusRaw: string | undefined = (data.status || data.payment_status || body.status || body.event) as string;
  const amount = data.amount != null ? String(data.amount) : body.amount != null ? String(body.amount) : null;
  const currency: string | undefined = data.currency || body.currency || "KES";
  const eventType: string | undefined = body.event || data.event || statusRaw;

  if (!reference) return NextResponse.json({ error: "Missing reference", code: "MISSING_REFERENCE" }, { status: 400 });

  // Generate deterministic eventReference for dedup (hash of raw + sig)
  const eventReference = crypto.createHash("sha256").update(raw + (sig || "")).digest("hex").slice(0, 32);

  // Try to record webhook event for idempotency
  try {
    await prisma.paymentWebhookEvent.create({
      data: {
        eventReference,
        paymentReference: reference,
        eventType: eventType || statusRaw || "unknown",
        processingStatus: "PENDING",
        payload: body as any,
      },
    });
  } catch (e: any) {
    if (e?.code === "P2002") {
      // Duplicate delivery — already processed
      return NextResponse.json({ ok: true, already: true, duplicate: true });
    }
    // If table not yet migrated, log but continue (for backward compat)
    if (!String(e?.message || "").includes("payment_webhook_events")) {
      console.warn("[kora webhook] event create failed:", e?.message?.slice(0, 300));
    }
  }

  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) {
    // Mark event failed
    try {
      await prisma.paymentWebhookEvent.update({ where: { eventReference }, data: { processingStatus: "FAILED", processedAt: new Date() } });
    } catch {}
    return NextResponse.json({ error: "Payment not found", code: "NOT_FOUND" }, { status: 404 });
  }

  // Idempotency: already successful
  if (payment.status === "SUCCESSFUL") {
    try {
      await prisma.paymentWebhookEvent.update({ where: { eventReference }, data: { processingStatus: "DUPLICATE", processedAt: new Date() } });
    } catch {}
    return NextResponse.json({ ok: true, already: true, status: "SUCCESSFUL" });
  }

  const isSuccess = statusRaw ? /success/i.test(statusRaw) : true;
  const isFailed = statusRaw ? /fail|cancel|error|expired/i.test(statusRaw) : false;

  if (isFailed) {
    try {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED", providerResponse: body as any } });
      await prisma.paymentWebhookEvent.update({ where: { eventReference }, data: { processingStatus: "PROCESSED", processedAt: new Date() } });
    } catch {}
    return NextResponse.json({ ok: true, status: "FAILED" });
  }

  if (!isSuccess) {
    try {
      await prisma.paymentWebhookEvent.update({ where: { eventReference }, data: { processingStatus: "PROCESSED", processedAt: new Date() } });
    } catch {}
    return NextResponse.json({ ok: true, status: statusRaw || "pending" });
  }

  // Server-side verify with Kora (unless mock)
  if (!isKoraMock()) {
    try {
      const verify = await koraVerifyCharge(payment.providerReference || reference);
      if (!verify.ok) {
        await prisma.payment.update({ where: { id: payment.id }, data: { providerResponse: body as any } });
        try {
          await prisma.paymentWebhookEvent.update({ where: { eventReference }, data: { processingStatus: "FAILED", processedAt: new Date() } });
        } catch {}
        return NextResponse.json({ error: "Verification failed", code: "VERIFY_FAILED", detail: verify.raw }, { status: 502 });
      }
      // Also verify amount/currency if verify returns them
      if (verify.amount != null && amount != null) {
        const vAmt = Number(String(verify.amount).replace(/[^0-9.]/g, ""));
        const pAmt = Number(amount);
        if (!isNaN(vAmt) && !isNaN(pAmt) && Math.abs(vAmt - pAmt) > 0.01) {
          console.warn("[kora webhook] amount mismatch verify vs webhook", vAmt, pAmt);
        }
      }
    } catch (e: any) {
      console.warn("[kora webhook] verify error:", e?.message);
    }
  }

  try {
    const result = await handleSuccessfulPayment(reference, (data as any).provider_reference || payment.providerReference, currency, amount, body);
    try {
      await prisma.paymentWebhookEvent.update({ where: { eventReference }, data: { processingStatus: "PROCESSED", processedAt: new Date() } });
    } catch {}
    return NextResponse.json({ ok: true, status: "SUCCESSFUL", already: (result as any).already || false });
  } catch (e: any) {
    console.error("[kora webhook] handleSuccessfulPayment failed:", e?.message);
    const isAmount = e.message?.includes("Amount mismatch") || e.message?.includes("Currency mismatch");
    try {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: isAmount ? "FAILED" : "PENDING", providerResponse: body as any } });
      await prisma.paymentWebhookEvent.update({ where: { eventReference }, data: { processingStatus: isAmount ? "FAILED" : "PENDING", processedAt: new Date() } });
    } catch {}
    if (isAmount) return NextResponse.json({ error: e.message, code: "AMOUNT_MISMATCH" }, { status: 400 });
    return NextResponse.json({ error: "Failed to process payment", code: "PROCESSING_ERROR" }, { status: 500 });
  }
}
