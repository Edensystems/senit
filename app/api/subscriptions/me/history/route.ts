import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Alias for GET /api/subscriptions/history (spec: GET /api/subscriptions/me/history)
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  try {
    const subs = await prisma.subscription.findMany({ where: { userId: session.userId }, orderBy: { createdAt: "desc" }, include: { plan: true } });
    return NextResponse.json({ success: true, subscriptions: subs.map((s: any) => ({ ...s, plan: { ...s.plan, price: s.plan.price.toString() } })) });
  } catch (e: any) {
    console.error("[subscriptions/me/history] error:", e?.message);
    return NextResponse.json({ success: false, error: "Failed to load history", code: "DB_ERROR" }, { status: 500 });
  }
}
