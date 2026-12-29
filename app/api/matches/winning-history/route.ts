import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { canViewPaidPrediction } from "@/lib/subscription";

export async function GET(req: NextRequest) {
  let hasVip = false;
  try {
    const session = await getSession();
    hasVip = await canViewPaidPrediction(session?.userId || null, (session as any)?.role || null);
  } catch {}

  try {
    const items = await prisma.match.findMany({
      where: {
        isPublished: true,
        resultStatus: "WON",
        isArchived: false,
        homeTeamScore: { not: null },
        awayTeamScore: { not: null },
      },
      orderBy: [{ matchDate: "desc" }, { kickoffTime: "desc" }],
      take: 50,
      select: {
        id: true,
        homeTeam: true,
        awayTeam: true,
        matchDate: true,
        kickoffTime: true,
        prediction: true,
        odds: true,
        homeTeamScore: true,
        awayTeamScore: true,
        actualResult: true,
        matchType: true,
        resultStatus: true,
      },
    });
    const sanitized = items.map((m: any) => {
      const locked = m.matchType === "PAID" && !hasVip;
      return {
        ...m,
        odds: m.odds.toString(),
        // For historical WON, keep prediction visible as social proof for all?
        // Strict M7 would hide PAID prediction when locked; we hide to avoid leak
        prediction: locked ? null : m.prediction,
        isLocked: locked,
      };
    }).filter((m: any) => Number.isInteger(m.homeTeamScore) && m.homeTeamScore >= 0 && Number.isInteger(m.awayTeamScore) && m.awayTeamScore >= 0);
    return NextResponse.json({ hasVip, matches: sanitized });
  } catch (e: any) {
    console.warn("[winning-history] DB error:", e?.message?.slice(0, 300));
    return NextResponse.json({ hasVip, matches: [], warning: "DB_UNAVAILABLE" });
  }
}
