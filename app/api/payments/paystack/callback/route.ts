import { NextRequest, NextResponse } from "next/server";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { verifyAndFulfillPayment } from "@/lib/payments/orchestrator";
import { getAppBaseUrl } from "@/lib/payments/app-url";

// Paystack redirects customers here after hosted checkout: ?reference=SD-...&trxref=SD-...
// Never treats browser redirect or query params as proof of payment — always verifies via Paystack API.

async function handleCallback(reference: string | null, isBrowser: boolean) {
  if (!reference) {
    if (isBrowser) {
      return NextResponse.redirect(new URL("/payment/result?error=missing_reference", getAppBaseUrl()));
    }
    return NextResponse.json({ success: false, error: "Missing reference", code: "MISSING_REFERENCE" }, { status: 400 });
  }

  const outcome = await verifyAndFulfillPayment({
    reference,
    expectedProvider: "PAYSTACK",
    source: "callback",
  });

  const resultUrl = new URL("/payment/result", getAppBaseUrl());
  resultUrl.searchParams.set("ref", reference);
  resultUrl.searchParams.set("provider", "PAYSTACK");

  if (isBrowser) {
    return NextResponse.redirect(resultUrl);
  }

  if (outcome.ok) {
    return NextResponse.json({
      success: true,
      status: outcome.status,
      reference,
      already: outcome.already || false,
    });
  }

  const httpStatus =
    outcome.code === "NOT_FOUND"
      ? 404
      : outcome.code === "NOT_VERIFIED"
      ? 202
      : outcome.code === "AMOUNT_MISMATCH" || outcome.code === "PROVIDER_MISMATCH"
      ? 400
      : 400;

  return NextResponse.json(
    { success: false, status: outcome.status, code: outcome.code, error: outcome.error, reference },
    { status: httpStatus }
  );
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`paystack_callback:${ip}`, 60, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });

  const url = req.nextUrl;
  const reference = url.searchParams.get("reference") || url.searchParams.get("trxref") || url.searchParams.get("ref");
  const isBrowser = Boolean(req.headers.get("accept")?.includes("text/html"));
  return handleCallback(reference, isBrowser);
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`paystack_callback:${ip}`, 60, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });

  const body = await req.json().catch(() => ({}));
  const reference = body?.reference || body?.trxref || req.nextUrl.searchParams.get("reference");
  return handleCallback(reference || null, false);
}
