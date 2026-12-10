import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { planUpdateSchema } from "@/lib/validation";
import { durationHoursFromUnit } from "@/lib/subscription";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: e.status || 403 }); }
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: params.id } });
  if (!plan) return NextResponse.json({ success: false, error: "Plan not found", code: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ success: true, plan: { ...plan, price: (plan as any).price.toString() } });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: e.status || 403 }); }
  const ip = getClientIp(req);
  const rl = rateLimit(`admin_plan_update:${session!.userId}:${ip}`, 30, 60_000);
  if (!rl.allowed) return NextResponse.json({ success: false, error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });
  const body = await req.json().catch(() => null);
  const parsed = planUpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.errors[0]?.message, code: "VALIDATION_ERROR" }, { status: 400 });
  const existing = await prisma.subscriptionPlan.findUnique({ where: { id: params.id } });
  if (!existing) return NextResponse.json({ success: false, error: "Plan not found", code: "NOT_FOUND" }, { status: 404 });
  const d: any = parsed.data;
  const data: any = {};
  if (d.name != null) data.name = d.name;
  if (d.code != null) data.code = d.code;
  if (d.price != null) data.price = d.price;
  if (d.currency != null) data.currency = d.currency;
  if (d.description !== undefined) data.description = d.description;
  if (d.benefits !== undefined) data.benefits = d.benefits as any;
  if (d.badge !== undefined) data.badge = d.badge;
  if (d.isPopular != null) data.isPopular = d.isPopular;
  if (d.displayOrder != null) data.displayOrder = d.displayOrder;
  if (d.isActive != null) data.isActive = d.isActive;
  if (d.durationValue != null && d.durationUnit != null) {
    data.durationValue = d.durationValue;
    data.durationUnit = d.durationUnit;
    data.durationHours = durationHoursFromUnit(d.durationValue, d.durationUnit);
  } else if (d.durationHours != null) {
    data.durationHours = d.durationHours;
  }
  if (data.name || data.code) {
    const dup = await prisma.subscriptionPlan.findFirst({ where: { OR: [...(data.name ? [{ name: data.name, NOT: { id: params.id } }] : []), ...(data.code ? [{ code: data.code, NOT: { id: params.id } }] : [])] } as any });
    if (dup) return NextResponse.json({ success: false, error: "Another plan with this name or code already exists", code: "DUPLICATE" }, { status: 409 });
  }
  try {
    const plan = await prisma.subscriptionPlan.update({ where: { id: params.id }, data });
    console.info("[audit] subscription_plan_update admin=%s plan=%s fields=%s", session!.userId, params.id, Object.keys(data).join(","));
    return NextResponse.json({ success: true, plan: { ...plan, price: (plan as any).price.toString() } });
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ success: false, error: "Duplicate name or code", code: "DUPLICATE" }, { status: 409 });
    console.error("[audit] subscription_plan_update failed admin=%s plan=%s error=%s", session!.userId, params.id, e?.message?.slice(0, 300));
    return NextResponse.json({ success: false, error: "Failed to update plan", code: "DB_ERROR" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: e.status || 403 }); }
  const ip = getClientIp(req);
  const rl = rateLimit(`admin_plan_delete:${session!.userId}:${ip}`, 10, 60_000);
  if (!rl.allowed) return NextResponse.json({ success: false, error: "Too many requests", code: "RATE_LIMITED" }, { status: 429 });
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: params.id } });
  if (!plan) return NextResponse.json({ success: false, error: "Plan not found", code: "NOT_FOUND" }, { status: 404 });
  const subCount = await prisma.subscription.count({ where: { planId: params.id } });
  const payCount = await prisma.payment.count({ where: { planId: params.id } });
  if (subCount > 0 || payCount > 0) return NextResponse.json({ success: false, error: `Cannot delete plan referenced by ${subCount} subscriptions and ${payCount} payments. Deactivate instead.`, code: "REFERENCED", details: { subscriptions: subCount, payments: payCount } }, { status: 409 });
  try {
    await prisma.subscriptionPlan.delete({ where: { id: params.id } });
    console.info("[audit] subscription_plan_delete admin=%s plan=%s code=%s", session!.userId, params.id, (plan as any).code);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("[audit] subscription_plan_delete failed admin=%s plan=%s error=%s", session!.userId, params.id, e?.message?.slice(0, 300));
    return NextResponse.json({ success: false, error: "Failed to delete plan", code: "DB_ERROR" }, { status: 500 });
  }
}
