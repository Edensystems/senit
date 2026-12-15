import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireExchangeAdmin } from "@/lib/exchange-rate-helpers";

export async function GET(req: NextRequest) {
  const auth = await requireExchangeAdmin();
  if (!auth.ok) return auth.response;

  const base = req.nextUrl.searchParams.get("base")?.toUpperCase();
  const target = req.nextUrl.searchParams.get("target")?.toUpperCase();
  const source = req.nextUrl.searchParams.get("source")?.toUpperCase();

  try {
    const where: any = {};
    if (base) where.baseCurrency = base;
    if (target) where.targetCurrency = target;
    if (source === "MANUAL" || source === "AUTOMATIC") where.source = source;

    const history = await prisma.exchangeRateHistory.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const userIds = Array.from(new Set(history.map((h) => h.updatedBy).filter(Boolean) as string[]));
    const admins = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, email: true, firstName: true, lastName: true },
        })
      : [];
    const adminMap = new Map(admins.map((a) => [a.id, `${a.firstName} ${a.lastName} (${a.email})`]));

    return NextResponse.json({
      success: true,
      history: history.map((h) => ({
        id: h.id,
        exchangeRateId: h.exchangeRateId,
        baseCurrency: h.baseCurrency,
        targetCurrency: h.targetCurrency,
        previousRate: h.previousRate ? h.previousRate.toString() : null,
        newRate: h.newRate.toString(),
        rate: h.newRate.toString(),
        source: h.source,
        provider: h.provider,
        updatedBy: h.updatedBy ? adminMap.get(h.updatedBy) || h.updatedBy : "system",
        description: h.description,
        createdAt: h.createdAt,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message?.slice(0, 300) || "Failed to load history", code: "DB_ERROR" }, { status: 500 });
  }
}
