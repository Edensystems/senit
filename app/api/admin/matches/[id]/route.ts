import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { matchSchemaBase } from "@/lib/validation";

function requireAdmin(session: any) {
  if (!session || session.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const parsed = matchSchemaBase.partial().safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  const d: any = parsed.data;
  if (d.matchDate) d.matchDate = new Date(d.matchDate);
  if (d.resultStatus === "WON" || d.resultStatus === "LOST") {
    const existing = await prisma.match.findUnique({
      where: { id: params.id },
      select: { homeTeamScore: true, awayTeamScore: true },
    });
    const homeScore = d.homeTeamScore !== undefined ? d.homeTeamScore : existing?.homeTeamScore;
    const awayScore = d.awayTeamScore !== undefined ? d.awayTeamScore : existing?.awayTeamScore;
    if (homeScore == null || awayScore == null) {
      return NextResponse.json({ error: "Both final scores are required for WON or LOST results" }, { status: 400 });
    }
  }
  const m = await prisma.match.update({ where: { id: params.id }, data: { ...d, odds: d.odds } });
  console.info("[audit] match_update admin=%s match=%s", session!.userId, params.id);
  return NextResponse.json({ match: { ...m, odds: (m as any).odds.toString() } });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  await prisma.match.delete({ where: { id: params.id } });
  console.info("[audit] match_delete admin=%s match=%s", session!.userId, params.id);
  return NextResponse.json({ ok: true });
}
