import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getRegionalConfig } from "@/lib/geo/country-config";
import { getLocalizedPlanPrice } from "@/lib/currency.service";
import { getEligibleGatewaysForCountry } from "@/lib/payments/country-config.service";

// Customer-facing endpoint: GET /api/payments/options?country=KE&planId=...
// Returns eligible payment gateways, enabled channels, default gateway, and localized pricing.
export async function GET(req: NextRequest) {
  const session = await getSession().catch(() => null);
  let userCountry: string | null = null;
  let userCountrySource: string | null = null;
  if (session) {
    try {
      const u = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { countryCode: true, countrySource: true },
      });
      userCountry = u?.countryCode || null;
      userCountrySource = u?.countrySource || null;
    } catch {}
  }

  const qCountry = req.nextUrl.searchParams.get("country");
  const planId = req.nextUrl.searchParams.get("planId");

  const geo = await resolveRegionalContext({
    headers: req.headers as any,
    cookies: req.cookies as any,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null,
    userCountry,
    userCountrySource,
  });

  const cfg = (qCountry ? getRegionalConfig(qCountry) : null) || geo.regional;
  if (!cfg) {
    return NextResponse.json({ success: false, error: "Unsupported country", code: "UNSUPPORTED_COUNTRY" }, { status: 400 });
  }

  let transactionCurrency = cfg.currency;
  let plans: Array<{
    id: string;
    name: string;
    code: string | null;
    description: string | null;
    price: string;
    currency: string;
    localizedPrice: string;
    localizedCurrency: string;
    pricingSource: string;
    durationHours: number;
    durationValue: number | null;
    durationUnit: string | null;
    benefits: unknown;
    badge: string | null;
    isPopular: boolean;
    displayOrder: number;
  }> = [];

  try {
    const planRows = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: "asc" },
    });
    plans = await Promise.all(
      planRows.map(async (p: any) => {
        const loc = await getLocalizedPlanPrice(
          { id: p.id, price: p.price.toString(), currency: p.currency || "KES" },
          cfg.countryCode
        );
        return {
          id: p.id,
          name: p.name,
          code: p.code || null,
          description: p.description || null,
          price: p.price.toString(),
          currency: p.currency || "KES",
          localizedPrice: loc.amount.toString(),
          localizedCurrency: loc.currency,
          pricingSource: loc.source,
          durationHours: p.durationHours,
          durationValue: p.durationValue ?? null,
          durationUnit: p.durationUnit ?? null,
          benefits: p.benefits,
          badge: p.badge || null,
          isPopular: Boolean(p.isPopular),
          displayOrder: p.displayOrder || 0,
        };
      })
    );
    const selected = planId ? plans.find((p) => p.id === planId) : null;
    if (selected) transactionCurrency = selected.localizedCurrency;
  } catch {}

  const eligibility = await getEligibleGatewaysForCountry(cfg.countryCode, transactionCurrency);

  return NextResponse.json({
    success: true,
    countryCode: cfg.countryCode,
    countryName: cfg.country,
    currency: transactionCurrency,
    currencySymbol: cfg.currencySymbol,
    dialingCode: cfg.dialingCode,
    gateways: eligibility.gateways,
    defaultProvider: eligibility.defaultProvider,
    unavailableReason: eligibility.unavailableReason || null,
    plans,
  });
}
