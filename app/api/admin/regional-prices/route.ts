import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

export async function GET() {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: e.status || 403 }); }
  try {
    const [regional, countries, rates, customerCountries, customerCurrencies, paymentStats] = await Promise.all([
      prisma.regionalPlanPrice.findMany({ include: { plan: true }, orderBy: { countryCode: "asc" } }).catch(() => []),
      prisma.countryCurrency.findMany({ orderBy: { countryCode: "asc" } }).catch(() => []),
      prisma.exchangeRate.findMany({ orderBy: { retrievedAt: "desc" }, take: 20 }).catch(() => []),
      prisma.user.groupBy({ by: ["countryCode"], _count: { _all: true } }).catch(() => []),
      prisma.user.groupBy({ by: ["currency"], _count: { _all: true } }).catch(() => []),
      prisma.payment.groupBy({
        by: ["currency", "countryCode"],
        where: { status: "SUCCESSFUL" },
        _count: { _all: true },
        _sum: { amount: true },
      }).catch(() => []),
    ]);
    return NextResponse.json({
      success: true,
      regional: (regional as any).map((r: any) => ({ ...r, localizedPrice: r.localizedPrice.toString() })),
      countries,
      rates: (rates as any).map((r: any) => ({ ...r, rate: r.rate.toString() })),
      customerCountries: (customerCountries as any[]).map((c) => ({ countryCode: c.countryCode || "UNSET", count: c._count?._all ?? 0 })),
      customerCurrencies: (customerCurrencies as any[]).map((c) => ({ currency: c.currency || "UNSET", count: c._count?._all ?? 0 })),
      paymentStats: (paymentStats as any[]).map((p) => ({
        currency: p.currency,
        countryCode: p.countryCode || "—",
        count: p._count?._all ?? 0,
        totalAmount: p._sum?.amount ? p._sum.amount.toString() : "0",
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: "Failed to load", code: "DB_ERROR" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const { planId, countryCode, currencyCode, localizedPrice, isActive } = body || {};
  if (!planId || !countryCode || !localizedPrice) return NextResponse.json({ success: false, error: "planId, countryCode, localizedPrice required", code: "VALIDATION_ERROR" }, { status: 400 });
  const cc = String(countryCode).toUpperCase();
  const cur = String(currencyCode || "KES").toUpperCase();
  const price = String(localizedPrice);
  if (!/^\d+(\.\d{1,2})?$/.test(price)) return NextResponse.json({ success: false, error: "Invalid price", code: "VALIDATION_ERROR" }, { status: 400 });
  try {
    const existing = await prisma.regionalPlanPrice.findUnique({ where: { planId_countryCode: { planId, countryCode: cc } } as any });
    let row: any;
    if (existing) {
      row = await prisma.regionalPlanPrice.update({ where: { id: existing.id }, data: { currencyCode: cur, localizedPrice: price as any, isActive: isActive ?? true, pricingSource: "manual" } });
    } else {
      row = await prisma.regionalPlanPrice.create({ data: { planId, countryCode: cc, currencyCode: cur, localizedPrice: price as any, pricingSource: "manual", isActive: isActive ?? true } });
    }
    console.info("[audit] regional_price_set admin=%s plan=%s country=%s price=%s", session!.userId, planId, cc, price);
    return NextResponse.json({ success: true, regional: { ...row, localizedPrice: row.localizedPrice.toString() } });
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ success: false, error: "Already exists", code: "DUPLICATE" }, { status: 409 });
    return NextResponse.json({ success: false, error: "Failed to set price", code: "DB_ERROR" }, { status: 500 });
  }
}
