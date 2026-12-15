import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Decimal from "decimal.js";

function requireAdmin(s: any) {
  if (!s) throw Object.assign(new Error("Unauthorized"), { status: 401 });
  if (s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const rows: any[] = body?.rates || body?.bulk || body;
  if (!Array.isArray(rows) || rows.length === 0) return NextResponse.json({ success: false, error: "rates array required", code: "VALIDATION_ERROR" }, { status: 400 });
  if (rows.length > 20) return NextResponse.json({ success: false, error: "Max 20 rows per bulk", code: "VALIDATION_ERROR" }, { status: 400 });

  // Validate all rows first
  const parsed: { base: string; target: string; rate: string; effectiveAt?: string; description?: string; isActive: boolean }[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const base = String(r.baseCurrency || r.base || "KES").toUpperCase();
    const target = String(r.targetCurrency || r.target || r.currency || "").toUpperCase();
    const rateStr = String(r.rate ?? r.exchangeRate ?? "");
    if (!target || target.length !== 3) return NextResponse.json({ success: false, error: `Invalid target currency ${target}`, code: "VALIDATION_ERROR" }, { status: 400 });
    if (base === target) return NextResponse.json({ success: false, error: `Base and target must differ: ${target}`, code: "VALIDATION_ERROR" }, { status: 400 });
    const key = `${base}->${target}`;
    if (seen.has(key)) return NextResponse.json({ success: false, error: `Duplicate pair ${key} in bulk`, code: "DUPLICATE" }, { status: 400 });
    seen.add(key);
    let rate: Decimal;
    try { rate = new Decimal(rateStr); } catch { return NextResponse.json({ success: false, error: `Invalid rate ${rateStr} for ${key}`, code: "VALIDATION_ERROR" }, { status: 400 }); }
    if (!rate.isFinite() || rate.lte(0)) return NextResponse.json({ success: false, error: `Rate must be positive for ${key}`, code: "VALIDATION_ERROR" }, { status: 400 });
    parsed.push({ base, target, rate: rate.toString(), effectiveAt: r.effectiveAt || r.effectiveDate, description: r.description, isActive: r.isActive ?? true });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const out: any[] = [];
      for (const p of parsed) {
        const existing = await tx.exchangeRate.findFirst({ where: { baseCurrency: p.base, targetCurrency: p.target, expiresAt: { gt: new Date() } }, orderBy: { retrievedAt: "desc" } });
        // Preserve history: create new row, expire old
        if (existing) {
          await tx.exchangeRate.update({ where: { id: existing.id }, data: { expiresAt: new Date() } });
        }
        const row = await tx.exchangeRate.create({
          data: {
            baseCurrency: p.base,
            targetCurrency: p.target,
            rate: p.rate as any,
            provider: "manual",
            retrievedAt: p.effectiveAt ? new Date(p.effectiveAt) : new Date(),
            expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30), // 30d
            // description/isActive stored via provider field? use isActive via expiresAt, keep description in providerResponse if needed
          },
        });
        // Also create history entry if table exists
        try {
          await (tx as any).exchangeRateHistory?.create?.({ data: { exchangeRateId: row.id, baseCurrency: p.base, targetCurrency: p.target, previousRate: existing?.rate?.toString() || null, newRate: p.rate, provider: "manual", updatedBy: session!.userId, description: p.description || null } });
        } catch {}
        out.push(row);
      }
      return out;
    });
    console.info("[audit] exchange_rates_bulk admin=%s count=%s", session!.userId, result.length);
    return NextResponse.json({ success: true, updated: result.length, rates: result.map((r: any) => ({ ...r, rate: r.rate.toString() })) });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e.message?.slice(0, 300) || "Bulk failed", code: "DB_ERROR" }, { status: 500 });
  }
}
