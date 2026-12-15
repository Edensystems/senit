import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getExchangeRate } from "@/lib/currency.service";
function requireAdmin(s: any) {
  if (!s) throw Object.assign(new Error("Unauthorized"), { status: 401 });
  if (s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}
export async function POST(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => ({}));
  const targets: string[] = body.targets || ["NGN", "GHS", "ZAR", "TZS", "EGP", "XAF", "XOF"];
  const results: any[] = [];
  for (const cur of targets) {
    try {
      const fx = await getExchangeRate("KES", cur);
      if (fx) {
        results.push({ target: cur, rate: fx.rate.toString(), provider: fx.provider });
        // persist via getExchangeRate already does; ensure expiresAt
        await prisma.exchangeRate.create({
          data: { baseCurrency: "KES", targetCurrency: cur, rate: fx.rate.toString() as any, provider: fx.provider, retrievedAt: fx.retrievedAt, expiresAt: new Date(Date.now() + 6 * 3600 * 1000) },
        }).catch(() => {});
      }
    } catch (e: any) { results.push({ target: cur, error: e.message }); }
  }
  console.info("[audit] exchange_rates_refresh admin=%s", session!.userId);
  return NextResponse.json({ success: true, refreshed: results });
}
