import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Alias for GET /api/subscription-plans (spec: GET /api/subscriptions/plans)
export async function GET() {
  try {
    const plans = await prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { displayOrder: "asc" } });
    return NextResponse.json({ success: true, plans: plans.map((p: any) => ({ ...p, price: p.price.toString(), benefits: p.benefits as any })) });
  } catch (e: any) {
    console.warn("[subscriptions/plans] DB error:", e?.message?.slice(0, 300));
    return NextResponse.json({ success: true, plans: [] });
  }
}
