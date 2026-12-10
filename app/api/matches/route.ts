import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { canViewPaidPrediction } from "@/lib/subscription";

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Valid date YYYY-MM-DD required", code: "VALIDATION_ERROR" }, { status: 400 });

  let hasVip = false;
  try {
    const session = await getSession();
    hasVip = await canViewPaidPrediction(session?.userId || null, (session as any)?.role || null);
  } catch (e: any) {
    console.warn("[matches] canViewPaid error:", e?.message?.slice(0, 200));
    hasVip = false;
  }

  try {
    const matches = await prisma.match.findMany({
      where: { matchDate: new Date(date), isPublished: true, isArchived: false },
      orderBy: [{ matchType: "asc" }, { kickoffTime: "asc" }],
    });

    const sanitized = matches.map((m) => {
      const locked = m.matchType === "PAID" && !hasVip;
      return {
        id: m.id,
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        leagueName: m.leagueName,
        matchDate: m.matchDate,
        kickoffTime: m.kickoffTime,
        odds: m.odds.toString(),
        matchType: m.matchType,
        resultStatus: m.resultStatus,
        homeTeamScore: m.homeTeamScore,
        awayTeamScore: m.awayTeamScore,
        actualResult: m.actualResult,
        isPublished: m.isPublished,
        // Never leak paid prediction to non-VIP (server strips)
        prediction: locked ? null : m.prediction,
        isLocked: locked,
      };
    });

    return NextResponse.json({ date, hasVip, matches: sanitized });
  } catch (e: any) {
    console.warn("[matches] DB error:", e?.message?.slice(0, 300));
    return NextResponse.json({ date, hasVip, matches: [], warning: "DB_UNAVAILABLE" });
  }
}
