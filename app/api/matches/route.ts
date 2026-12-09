import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { isVipActive } from "@/lib/subscription";

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Valid date YYYY-MM-DD required" }, { status: 400 });

  const session = await getSession();
  let hasVip = false;
  if (session) {
    const vip = await isVipActive(session.userId);
    hasVip = vip.active;
  }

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
      prediction: locked ? null : m.prediction,
      isLocked: locked,
    };
  });

  return NextResponse.json({ date, hasVip, matches: sanitized });
}
