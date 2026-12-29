import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { matchSchema } from "@/lib/validation";

function requireAdmin(session: any) {
  if (!session || session.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const date = req.nextUrl.searchParams.get("date");
  const where: any = {};
  if (date) where.matchDate = new Date(date);
  const matches = await prisma.match.findMany({ where, orderBy: { matchDate: "desc" }, take: 100 });
  return NextResponse.json({ matches: matches.map((m) => ({ ...m, odds: m.odds.toString() })) });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const parsed = matchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  const d = parsed.data;
  if ((d.resultStatus === "WON" || d.resultStatus === "LOST") && (d.homeTeamScore == null || d.awayTeamScore == null)) {
    return NextResponse.json({ error: "Both final scores are required for WON or LOST results" }, { status: 400 });
  }
  const m = await prisma.match.create({
    data: {
      homeTeam: d.homeTeam,
      awayTeam: d.awayTeam,
      leagueName: d.leagueName || null,
      matchDate: new Date(d.matchDate),
      kickoffTime: d.kickoffTime || null,
      prediction: d.prediction,
      odds: d.odds as any,
      matchType: d.matchType,
      resultStatus: d.resultStatus,
      homeTeamScore: d.homeTeamScore ?? null,
      awayTeamScore: d.awayTeamScore ?? null,
      actualResult: d.actualResult || null,
      isPublished: d.isPublished,
      createdById: session!.userId,
    },
  });
  console.info("[audit] match_create admin=%s match=%s", session!.userId, m.id);
  return NextResponse.json({ match: { ...m, odds: m.odds.toString() } }, { status: 201 });
}
