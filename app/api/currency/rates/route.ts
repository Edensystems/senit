import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CURRENCY_METADATA } from "@/lib/currency.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const now = new Date();
    const rows = await prisma.exchangeRate.findMany({
      where: {
        isActive: true,
        expiresAt: { gt: now },
        OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
      },
      orderBy: [{ retrievedAt: "desc" }],
      take: 100,
    });

    const seen = new Map<string, any>();
    for (const r of rows) {
      const key = `${r.baseCurrency}->${r.targetCurrency}`;
      const existing = seen.get(key);
      if (!existing || (existing.source !== "MANUAL" && r.source === "MANUAL")) {
        seen.set(key, r);
      }
    }

    const rates = Array.from(seen.values()).map((r) => ({
      base: r.baseCurrency,
      target: r.targetCurrency,
      rate: r.rate.toString(),
      symbol: CURRENCY_METADATA[r.targetCurrency]?.symbol || r.targetCurrency,
      retrievedAt: r.retrievedAt,
    }));

    return NextResponse.json({ success: true, baseCurrency: "KES", rates });
  } catch {
    return NextResponse.json({ success: true, baseCurrency: "KES", rates: [] });
  }
}
