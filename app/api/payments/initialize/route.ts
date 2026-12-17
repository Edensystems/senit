import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { initializePaymentSchema } from "@/lib/validation";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getRegionalConfig } from "@/lib/geo/country-config";
import { initializeOrchestratedPayment } from "@/lib/payments/orchestrator";

// Unified payment initialization endpoint supporting KORA and PAYSTACK via Payment Orchestrator.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized — please login", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const ip = getClientIp(req);
  const rl = rateLimit(`pay_init:${session.userId}:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ success: false, error: "Too many payment attempts, try later", code: "RATE_LIMITED" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = initializePaymentSchema.safeParse({
    planId: body?.planId,
    phoneNumber: body?.phoneNumber || body?.phone || "",
    countryCode: body?.countryCode,
    paymentMethod: body?.paymentMethod || body?.channel,
    provider: body?.provider ? String(body.provider).toUpperCase() : undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.errors[0]?.message || "Invalid input", code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }

  let plan: any = null;
  try {
    plan = await prisma.subscriptionPlan.findUnique({ where: { id: parsed.data.planId } });
  } catch {
    return NextResponse.json({ success: false, error: "Database unavailable", code: "DB_UNAVAILABLE" }, { status: 500 });
  }
  if (!plan || !plan.isActive) {
    return NextResponse.json({ success: false, error: "Package not available", code: "NOT_AVAILABLE" }, { status: 400 });
  }

  let user: any = null;
  try {
    user = await prisma.user.findUnique({ where: { id: session.userId } });
  } catch {}
  if (!user) {
    return NextResponse.json({ success: false, error: "User not found", code: "NOT_FOUND" }, { status: 404 });
  }

  const geo = await resolveRegionalContext({
    headers: req.headers as any,
    cookies: req.cookies as any,
    ip,
    userCountry: user.countryCode || null,
    userCountrySource: user.countrySource || null,
  });
  const cfg = (parsed.data.countryCode ? getRegionalConfig(parsed.data.countryCode) : null) || geo.regional;
  if (!cfg) {
    return NextResponse.json({ success: false, error: "Unsupported country", code: "UNSUPPORTED_COUNTRY" }, { status: 400 });
  }

  const appUrl = (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
  const callbackUrl =
    parsed.data.provider === "PAYSTACK"
      ? `${appUrl}/api/payments/paystack/callback`
      : `${appUrl}/api/payments/kora/callback`;

  const outcome = await initializeOrchestratedPayment({
    user: { id: user.id, email: user.email, phoneNumber: user.phoneNumber },
    plan,
    countryCode: cfg.countryCode,
    provider: parsed.data.provider,
    paymentMethod: parsed.data.paymentMethod || null,
    phoneNumber: parsed.data.phoneNumber || user.phoneNumber || null,
    callbackUrl,
  });

  if (!outcome.ok) {
    return NextResponse.json({ success: false, error: outcome.error, code: outcome.code }, { status: outcome.status });
  }

  return NextResponse.json({
    success: true,
    provider: outcome.provider,
    reference: outcome.reference,
    providerReference: outcome.providerReference,
    status: outcome.status,
    checkout_url: outcome.checkoutUrl,
    checkoutUrl: outcome.checkoutUrl,
    authorizationUrl: outcome.checkoutUrl,
    amount: outcome.amount,
    amountInSubunits: outcome.amountInSubunits,
    currency: outcome.currency,
    countryCode: outcome.countryCode,
    paymentMethod: outcome.paymentMethod,
    channels: outcome.channels,
  });
}
