import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchExternalExchangeRate, invalidateRateCache } from "@/lib/currency.service";
import { requireExchangeAdmin } from "@/lib/exchange-rate-helpers";

export async function POST(req: NextRequest) {
  const auth = await requireExchangeAdmin();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => ({}));
  const targets: string[] = body.targets || ["NGN", "GHS", "ZAR", "TZS", "EGP", "XAF", "XOF"];
  const results: any[] = [];
  for (const rawCur of targets) {
    const cur = String(rawCur).toUpperCase();
    try {
      // M5: Never overwrite active MANUAL rates
      const existingManual = await prisma.exchangeRate.findFirst({
        where: { baseCurrency: "KES", targetCurrency: cur, isActive: true, source: "MANUAL" },
        orderBy: { retrievedAt: "desc" },
      });
      if (existingManual) {
        results.push({ target: cur, rate: existingManual.rate.toString(), provider: existingManual.provider, skippedManual: true });
        continue;
      }

      const fx = await fetchExternalExchangeRate("KES", cur);
      if (fx) {
        const prevAuto = await prisma.exchangeRate.findFirst({
          where: { baseCurrency: "KES", targetCurrency: cur, isActive: true, source: "AUTOMATIC" },
          orderBy: { retrievedAt: "desc" },
        });
        await prisma.$transaction(async (tx) => {
          if (prevAuto) {
            await tx.exchangeRate.updateMany({
              where: { baseCurrency: "KES", targetCurrency: cur, isActive: true, source: "AUTOMATIC" },
              data: { isActive: false, expiresAt: new Date() },
            });
          }
          const created = await tx.exchangeRate.create({
            data: {
              baseCurrency: "KES",
              targetCurrency: cur,
              rate: fx.rate.toString() as any,
              source: "AUTOMATIC",
              provider: fx.provider,
              effectiveAt: fx.retrievedAt,
              retrievedAt: fx.retrievedAt,
              expiresAt: new Date(Date.now() + 6 * 3600 * 1000),
              isActive: true,
              updatedBy: auth.session.userId,
              description: "Manual trigger of automatic refresh",
            },
          });
          await tx.exchangeRateHistory.create({
            data: {
              exchangeRateId: created.id,
              baseCurrency: "KES",
              targetCurrency: cur,
              previousRate: prevAuto?.rate ?? null,
              newRate: fx.rate.toString() as any,
              source: "AUTOMATIC",
              provider: fx.provider,
              updatedBy: auth.session.userId,
              description: "Manual trigger of automatic refresh",
            },
          });
        });
        invalidateRateCache("KES", cur);
        results.push({ target: cur, rate: fx.rate.toString(), provider: fx.provider });
      }
    } catch (e: any) {
      results.push({ target: cur, error: e.message });
    }
  }
  console.info("[audit] exchange_rates_refresh admin=%s", auth.session.userId);
  return NextResponse.json({ success: true, refreshed: results });
}
