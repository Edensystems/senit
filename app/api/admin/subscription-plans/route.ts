import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { planCreateSchema } from "@/lib/validation";
import { durationHoursFromUnit } from "@/lib/subscription";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

// Spec: GET /api/admin/subscription-plans (alias for /api/admin/plans)
export async function GET() {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: e.status || 403 }); }
  try {
    const plans = await prisma.subscriptionPlan.findMany({ orderBy: { displayOrder: "asc" } });
    return NextResponse.json({ success: true, plans: plans.map((p: any) => ({ ...p, price: p.price.toString(), benefits: p.benefits as any })) });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: "Failed to load plans", code: "DB_ERROR" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: e.status || 403 }); }
  const ip = getClientIp(req);
  const rl = rateLimit(`admin_plan_create:${session!.userId}:${ip}`, 20, 60_000);
  if (!rl.allowed) return NextResponse.json({ success: false, error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });
  const body = await req.json().catch(() => null);
  const parsed = planCreateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.errors[0]?.message, code: "VALIDATION_ERROR" }, { status: 400 });
  const d = parsed.data;
  const durationHours = durationHoursFromUnit(d.durationValue, d.durationUnit);
  const existing = await prisma.subscriptionPlan.findFirst({ where: { OR: [{ name: d.name }, { code: d.code }] } });
  if (existing) return NextResponse.json({ success: false, error: `Plan with this ${existing.name === d.name ? "name" : "code"} already exists`, code: "DUPLICATE" }, { status: 409 });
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
    console.info("[audit] subscription_plan_create admin=%s plan=%s code=%s price=%s", session!.userId, plan.id, plan.code, String(plan.price));
    return NextResponse.json({ success: true, plan: { ...plan, price: (plan as any).price.toString() } }, { status: 201 });
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ success: false, error: "Plan with this name or code already exists", code: "DUPLICATE" }, { status: 409 });
    console.error("[audit] subscription_plan_create failed admin=%s error=%s", session!.userId, e?.message?.slice(0, 300));
    return NextResponse.json({ success: false, error: "Failed to create plan", code: "DB_ERROR" }, { status: 500 });
  }
}
