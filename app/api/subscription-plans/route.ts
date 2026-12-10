import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const plans = await prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { displayOrder: "asc" } });
    return NextResponse.json({
      plans: plans.map((p: any) => ({
        ...p,
        price: p.price.toString(),
        benefits: p.benefits as any,
      })),
    });
  } catch (e: any) {
    console.warn("[subscription-plans] DB unavailable:", e?.message?.slice(0, 300));
    return NextResponse.json({ plans: [] });
  }
}
