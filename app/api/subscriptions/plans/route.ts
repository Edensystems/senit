import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getLocalizedPlanPrice, detectCountry } from "@/lib/currency.service";
import { getCountryConfig, DEFAULT_COUNTRY } from "@/lib/country";

// Alias for GET /api/subscription-plans (spec: GET /api/subscriptions/plans)
export async function GET(req?: NextRequest) {
  try {
    const plans = await prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { displayOrder: "asc" } });
    const country = req ? (req.nextUrl.searchParams.get("country") || (await detectCountry({ headers: req.headers, cookies: (req as any).cookies } as any))) : DEFAULT_COUNTRY.code;
    const cfg = getCountryConfig(country) || DEFAULT_COUNTRY;
    const localized = await Promise.all(
      plans.map(async (p: any) => {
        const loc = await getLocalizedPlanPrice({ id: p.id, price: p.price.toString(), currency: p.currency || "KES" }, cfg.code);
        return {
          ...p,
          price: p.price.toString(),
          basePrice: p.price.toString(),
          baseCurrency: p.currency || "KES",
          localizedPrice: loc.amount.toString(),
          localizedCurrency: loc.currency,
          localizedSymbol: cfg.symbol,
          pricingSource: loc.source,
          benefits: p.benefits as any,
        };
      })
    );
    return NextResponse.json({ success: true, country: cfg.code, currency: cfg.currency, plans: localized });
  } catch (e: any) {
    console.warn("[subscriptions/plans] DB error:", e?.message?.slice(0, 300));
    return NextResponse.json({ success: true, plans: [] });
  }
}
