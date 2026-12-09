import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function requireAdmin(session: any) {
  if (!session || session.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function GET() {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  const [totalUsers, activeSubs, expiredSubs, successfulPays, pendingPays, revenueAgg, todayMatches, freeCount, paidCount] = await Promise.all([
    prisma.user.count({ where: { role: "USER" } }),
    prisma.subscription.count({ where: { status: "ACTIVE", expiresAt: { gt: now } } }),
    prisma.subscription.count({ where: { status: "EXPIRED" } }),
    prisma.payment.count({ where: { status: "SUCCESSFUL" } }),
    prisma.payment.count({ where: { status: { in: ["PENDING", "INITIATED"] } } }),
    prisma.payment.aggregate({ where: { status: "SUCCESSFUL" }, _sum: { amount: true } }),
    prisma.match.count({ where: { matchDate: new Date(todayStr), isPublished: true } }),
    prisma.match.count({ where: { matchType: "FREE", isPublished: true } }),
    prisma.match.count({ where: { matchType: "PAID", isPublished: true } }),
  ]);

  return NextResponse.json({
    totalUsers,
    activeSubs,
    expiredSubs,
    successfulPays,
    pendingPays,
    revenue: revenueAgg._sum.amount?.toString() || "0",
    todayPublished: todayMatches,
    freeCount,
    paidCount,
  });
}
