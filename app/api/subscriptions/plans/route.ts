import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getLocalizedPlanPrice } from "@/lib/currency.service";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { getRegionalConfig } from "@/lib/geo/country-config";

// Alias for GET /api/subscription-plans (spec: GET /api/subscriptions/plans)
export async function GET(req: NextRequest) {
  try {
    const plans = await prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { displayOrder: "asc" } });
    const qCountry = req.nextUrl.searchParams.get("country");
    const geo = await resolveRegionalContext({
      headers: req.headers as any,
      cookies: req.cookies as any,
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null,
    });
    const cfg = (qCountry ? getRegionalConfig(qCountry) : null) || geo.regional;
    const localized = await Promise.all(
      plans.map(async (p: any) => {
        const loc = await getLocalizedPlanPrice({ id: p.id, price: p.price.toString(), currency: p.currency || "KES" }, cfg.countryCode);
        return {
          ...p,
          price: p.price.toString(),
          basePrice: p.price.toString(),
          baseCurrency: p.currency || "KES",
          localizedPrice: loc.amount.toString(),
          localizedCurrency: loc.currency,
          localizedSymbol: cfg.currencySymbol,
          pricingSource: loc.source,
          benefits: p.benefits as any,
        };
      })
    );
    return NextResponse.json({ success: true, country: cfg.countryCode, currency: cfg.currency, plans: localized });
  } catch (e: any) {
    console.warn("[subscriptions/plans] DB error:", e?.message?.slice(0, 300));
    return NextResponse.json({ success: true, plans: [] });
  }
}
