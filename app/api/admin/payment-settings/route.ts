import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { koraAdapter } from "@/lib/payments/kora.adapter";
import { paystackAdapter, maskSecretKey, ALL_PAYSTACK_CHANNELS } from "@/lib/payments/paystack.adapter";
import { listCountryPaymentConfigs } from "@/lib/payments/country-config.service";

function assertAdmin(s: any) {
  if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function GET() {
  const session = await getSession();
  try {
    assertAdmin(session);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.status || 403 });
  }

  const countries = await listCountryPaymentConfigs();

  let recentPayments: any[] = [];
  let providerStats: any[] = [];
  try {
    const [recent, grouped] = await Promise.all([
      prisma.payment.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          user: { select: { email: true, firstName: true, lastName: true } },
          plan: { select: { name: true, code: true } },
        },
      }),
      prisma.payment.groupBy({
        by: ["provider", "status"],
        _count: { _all: true },
      }),
    ]);
    recentPayments = recent.map((p: any) => ({
      ...p,
      amount: p.amount.toString(),
    }));
    providerStats = grouped.map((g: any) => ({
      provider: g.provider,
      status: g.status,
      count: g._count._all,
    }));
  } catch {}

  const appUrl = (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

  const koraEnabledCountries = countries.filter((c) => c.koraEnabled).map((c) => c.countryCode);
  const paystackEnabledCountries = countries.filter((c) => c.paystackEnabled).map((c) => c.countryCode);

  return NextResponse.json({
    success: true,
    providers: {
      KORA: {
        provider: "KORA",
        configured: koraAdapter.isConfigured(),
        environment: koraAdapter.getEnvironment(),
        publicKeyMasked: maskSecretKey(process.env.KORA_PUBLIC_KEY),
        secretKeyMasked: maskSecretKey(process.env.KORA_SECRET_KEY),
        webhookConfigured: Boolean(process.env.KORA_WEBHOOK_SECRET && process.env.KORA_WEBHOOK_SECRET !== "whsec_mock"),
        webhookUrl: `${appUrl}/api/payments/kora/webhook`,
        supportedCurrencies: koraAdapter.getSupportedCurrencies(),
        availableChannels: ["mobile_money", "bank"],
        enabledCountries: koraEnabledCountries,
      },
      PAYSTACK: {
        provider: "PAYSTACK",
        configured: paystackAdapter.isConfigured(),
        environment: paystackAdapter.getEnvironment(),
        publicKeyMasked: maskSecretKey(process.env.PAYSTACK_PUBLIC_KEY),
        secretKeyMasked: maskSecretKey(process.env.PAYSTACK_SECRET_KEY),
        webhookConfigured: Boolean(
          (process.env.PAYSTACK_WEBHOOK_SECRET && process.env.PAYSTACK_WEBHOOK_SECRET !== "sk_test_replace_me") ||
            (process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_SECRET_KEY !== "sk_test_replace_me")
        ),
        webhookUrl: `${appUrl}/api/payments/paystack/webhook`,
        callbackUrl: `${appUrl}/api/payments/paystack/callback`,
        supportedCurrencies: paystackAdapter.getSupportedCurrencies(),
        availableChannels: ALL_PAYSTACK_CHANNELS,
        enabledCountries: paystackEnabledCountries,
      },
    },
    countries,
    recentPayments,
    providerStats,
  });
}
