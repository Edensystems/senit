import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateRateCache } from "@/lib/currency.service";
import { requireExchangeAdmin, validateRateInput } from "@/lib/exchange-rate-helpers";

export async function POST(req: NextRequest) {
  const auth = await requireExchangeAdmin();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const rows: any[] = body?.rates || body?.bulk || body;
  if (!Array.isArray(rows) || rows.length === 0) return NextResponse.json({ success: false, error: "rates array required", code: "VALIDATION_ERROR" }, { status: 400 });
  if (rows.length > 20) return NextResponse.json({ success: false, error: "Max 20 rows per bulk", code: "VALIDATION_ERROR" }, { status: 400 });

  // Validate all rows first
  const parsed: { base: string; target: string; rate: string; effectiveAt: Date; source: "MANUAL" | "AUTOMATIC"; description?: string; isActive: boolean }[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const v = validateRateInput({
      baseCurrency: r.baseCurrency || r.base || "KES",
      targetCurrency: r.targetCurrency || r.target || r.currency,
      rate: r.rate ?? r.exchangeRate,
      effectiveAt: r.effectiveAt || r.effectiveDate,
      source: r.source || "MANUAL",
    });
    if (!v.ok) {
      return NextResponse.json({ success: false, error: v.error, code: "VALIDATION_ERROR" }, { status: 400 });
    }
    const key = `${v.base}->${v.target}`;
    if (seen.has(key)) return NextResponse.json({ success: false, error: `Duplicate pair ${key} in bulk`, code: "DUPLICATE" }, { status: 400 });
    seen.add(key);
    parsed.push({
      base: v.base,
      target: v.target,
      rate: v.rate.toString(),
      effectiveAt: v.effectiveAt,
      source: v.source,
      description: typeof r.description === "string" ? r.description.trim().slice(0, 500) : undefined,
      isActive: r.isActive ?? true,
    });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const out: any[] = [];
      for (const p of parsed) {
        const existing = await tx.exchangeRate.findFirst({
          where: { baseCurrency: p.base, targetCurrency: p.target, isActive: true },
          orderBy: { retrievedAt: "desc" },
        });
        if (existing && p.isActive) {
          await tx.exchangeRate.updateMany({
            where: { baseCurrency: p.base, targetCurrency: p.target, isActive: true },
            data: { isActive: false, expiresAt: new Date() },
          });
        }
        const row = await tx.exchangeRate.create({
          data: {
            baseCurrency: p.base,
            targetCurrency: p.target,
            rate: p.rate as any,
            source: p.source,
            provider: p.source === "MANUAL" ? "manual" : "exchangerate.host",
            effectiveAt: p.effectiveAt,
            retrievedAt: new Date(),
            expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
            isActive: p.isActive,
            description: p.description || "Bulk exchange rate update",
            updatedBy: auth.session.userId,
          },
        });
        await tx.exchangeRateHistory.create({
          data: {
            exchangeRateId: row.id,
            baseCurrency: p.base,
            targetCurrency: p.target,
            previousRate: existing?.rate ?? null,
            newRate: p.rate as any,
            source: p.source,
            provider: row.provider,
            updatedBy: auth.session.userId,
            description: p.description || "Bulk exchange rate update",
          },
        });
        out.push(row);
      }
      return out;
    });

    for (const p of parsed) invalidateRateCache(p.base, p.target);
    console.info("[audit] exchange_rates_bulk admin=%s count=%s", auth.session.userId, result.length);
    return NextResponse.json({ success: true, updated: result.length, rates: result.map((r: any) => ({ ...r, rate: r.rate.toString() })) });
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ success: false, error: "Duplicate active rate", code: "DUPLICATE_RATE" }, { status: 409 });
    return NextResponse.json({ success: false, error: e.message?.slice(0, 300) || "Bulk failed", code: "DB_ERROR" }, { status: 500 });
  }
}
