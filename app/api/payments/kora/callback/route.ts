import { NextRequest, NextResponse } from "next/server";
import { koraVerifyCharge, isKoraMock } from "@/lib/kora";
import { handleSuccessfulPayment } from "@/lib/payment-helpers";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

// Kora may redirect the user here after checkout: ?reference=SD-... or ?payment_reference=...
// This endpoint MUST verify with Kora before activating — never trust query param alone.

async function handleCallback(reference: string | null, rawQuery: any) {
  if (!reference) {
    return NextResponse.json({ success: false, error: "Missing reference", code: "MISSING_REFERENCE" }, { status: 400 });
  }

  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) {
    return NextResponse.json({ success: false, error: "Payment not found", code: "NOT_FOUND" }, { status: 404 });
  }

  if (payment.status === "SUCCESSFUL") {
    // Already active — redirect to result as success
    const url = new URL(`/payment/result`, rawQuery?.origin || "http://localhost:3000");
    url.searchParams.set("ref", reference);
    // If this is a browser GET, redirect; if API, return JSON
    if (rawQuery?.isBrowser) return NextResponse.redirect(url);
    return NextResponse.json({ success: true, status: "SUCCESSFUL", reference });
  }

  // Verify with Kora (unless mock)
  if (!isKoraMock()) {
    const verify = await koraVerifyCharge(payment.providerReference || reference);
    if (!verify.ok) {
      // Don't activate — keep PENDING, show pending/failed
      return NextResponse.json({ success: false, error: "Payment not yet verified. Please try again shortly.", code: "NOT_VERIFIED", verify: verify.raw }, { status: 202 });
    }
  }

  // If mock or verify ok, try to activate via handleSuccessfulPayment (which checks amount/currency)
  try {
    await handleSuccessfulPayment(reference, payment.providerReference, payment.currency, payment.amount.toString(), { callback: true, query: rawQuery });
    const url = new URL(`/payment/result`, rawQuery?.origin || "http://localhost:3000");
    url.searchParams.set("ref", reference);
    if (rawQuery?.isBrowser) return NextResponse.redirect(url);
    return NextResponse.json({ success: true, status: "SUCCESSFUL", reference });
  } catch (e: any) {
    if (e.message?.includes("Amount mismatch") || e.message?.includes("Currency mismatch")) {
      return NextResponse.json({ success: false, error: e.message, code: "AMOUNT_MISMATCH" }, { status: 400 });
    }
    return NextResponse.json({ success: false, error: "Failed to process callback", code: "PROCESSING_ERROR" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`kora_callback:${ip}`, 60, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });
  const url = req.nextUrl;
  const reference = url.searchParams.get("reference") || url.searchParams.get("payment_reference") || url.searchParams.get("ref") || url.searchParams.get("transaction_id");
  const isBrowser = req.headers.get("accept")?.includes("text/html");
  // For browser, redirect; for API JSON, return JSON
  const result = await handleCallback(reference, { origin: url.origin, isBrowser, query: Object.fromEntries(url.searchParams) });
  // If result is a redirect, return it; otherwise JSON already
  return result;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`kora_callback:${ip}`, 60, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const url = req.nextUrl;
  const reference = body.reference || body.payment_reference || url.searchParams.get("reference");
  const result = await handleCallback(reference, { origin: url.origin, isBrowser: false, body });
  return result;
}
