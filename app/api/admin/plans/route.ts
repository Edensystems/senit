import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { planCreateSchema } from "@/lib/validation";
import { durationHoursFromUnit } from "@/lib/subscription";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

export async function GET() {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  try {
    const plans = await prisma.subscriptionPlan.findMany({ orderBy: { displayOrder: "asc" } });
    return NextResponse.json({
      plans: plans.map((p: any) => ({
        ...p,
        price: p.price.toString(),
        benefits: p.benefits as any,
      })),
    });
  } catch (e: any) {
    console.error("[admin/plans GET]", e?.message);
    return NextResponse.json({ error: "Failed to load plans", code: "DB_ERROR" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const parsed = planCreateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message, code: "VALIDATION_ERROR" }, { status: 400 });

  const d = parsed.data;
  const durationHours = durationHoursFromUnit(d.durationValue, d.durationUnit);

  // Check name/code unique
  const existing = await prisma.subscriptionPlan.findFirst({ where: { OR: [{ name: d.name }, { code: d.code }] } });
  if (existing) {
    const field = existing.name === d.name ? "name" : "code";
    return NextResponse.json({ error: `Plan with this ${field} already exists`, code: "DUPLICATE" }, { status: 409 });
  }

  try {
    const plan = await prisma.subscriptionPlan.create({
      data: {
        name: d.name,
        code: d.code,
        description: d.description || null,
        price: d.price as any,
        currency: d.currency,
        durationHours,
        durationValue: d.durationValue,
        durationUnit: d.durationUnit,
        benefits: (d.benefits || []) as any,
        badge: d.badge || null,
        isPopular: d.isPopular,
        displayOrder: d.displayOrder,
        isActive: d.isActive,
      },
    });
    console.info("[audit] plan_create admin=%s plan=%s code=%s", session!.userId, plan.id, plan.code);
    return NextResponse.json({ plan: { ...plan, price: (plan as any).price.toString() } }, { status: 201 });
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ error: "Plan with this name or code already exists", code: "DUPLICATE" }, { status: 409 });
    console.error("[admin/plans POST]", e?.message);
    return NextResponse.json({ error: "Failed to create plan", code: "DB_ERROR" }, { status: 500 });
  }
}
