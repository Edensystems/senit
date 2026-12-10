import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { planUpdateSchema } from "@/lib/validation";
import { durationHoursFromUnit } from "@/lib/subscription";

function requireAdmin(session: any) {
  if (!session || session.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: params.id } });
  if (!plan) return NextResponse.json({ error: "Plan not found", code: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ plan: { ...plan, price: (plan as any).price.toString() } });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const parsed = planUpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message, code: "VALIDATION_ERROR" }, { status: 400 });

  const existing = await prisma.subscriptionPlan.findUnique({ where: { id: params.id } });
  if (!existing) return NextResponse.json({ error: "Plan not found", code: "NOT_FOUND" }, { status: 404 });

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

  // Handle duration: if value+unit provided, recalc hours; if only hours provided (legacy), use it
  if (d.durationValue != null && d.durationUnit != null) {
    data.durationValue = d.durationValue;
    data.durationUnit = d.durationUnit;
    data.durationHours = durationHoursFromUnit(d.durationValue, d.durationUnit);
  } else if (d.durationValue != null || d.durationUnit != null) {
    // Should not happen due to refine, but handle partial -> use existing
    const val = d.durationValue ?? (existing as any).durationValue ?? existing.durationHours;
    const unit = d.durationUnit ?? (existing as any).durationUnit ?? "HOURS";
    data.durationValue = val;
    data.durationUnit = unit;
    data.durationHours = durationHoursFromUnit(val, unit);
  } else if (d.durationHours != null) {
    data.durationHours = d.durationHours;
    // Keep existing value/unit or set to hours fallback
    if (!(existing as any).durationValue) {
      data.durationValue = d.durationHours;
      data.durationUnit = "HOURS";
    }
  }

  // Check duplicate name/code if changing
  if (data.name || data.code) {
    const dup = await prisma.subscriptionPlan.findFirst({
      where: {
        OR: [
          ...(data.name ? [{ name: data.name, NOT: { id: params.id } }] : []),
          ...(data.code ? [{ code: data.code, NOT: { id: params.id } }] : []),
        ],
      },
    });
    if (dup) return NextResponse.json({ error: "Another plan with this name or code already exists", code: "DUPLICATE" }, { status: 409 });
  }

  try {
    const plan = await prisma.subscriptionPlan.update({ where: { id: params.id }, data });
    console.info("[audit] plan_update admin=%s plan=%s", session!.userId, params.id);
    return NextResponse.json({ plan: { ...plan, price: (plan as any).price.toString() } });
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ error: "Plan with this name or code already exists", code: "DUPLICATE" }, { status: 409 });
    if (e?.code === "P2025") return NextResponse.json({ error: "Plan not found", code: "NOT_FOUND" }, { status: 404 });
    console.error("[admin/plans PATCH]", e?.message);
    return NextResponse.json({ error: "Failed to update plan", code: "DB_ERROR" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }

  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: params.id } });
  if (!plan) return NextResponse.json({ error: "Plan not found", code: "NOT_FOUND" }, { status: 404 });

  // Safe delete: block if referenced by subscriptions or payments (historical)
  const subCount = await prisma.subscription.count({ where: { planId: params.id } });
  const payCount = await prisma.payment.count({ where: { planId: params.id } });
  if (subCount > 0 || payCount > 0) {
    return NextResponse.json(
      {
        error: `Cannot delete plan referenced by ${subCount} subscriptions and ${payCount} payments. Deactivate instead.`,
        code: "REFERENCED",
        details: { subscriptions: subCount, payments: payCount },
      },
      { status: 409 }
    );
  }

  try {
    await prisma.subscriptionPlan.delete({ where: { id: params.id } });
    console.info("[audit] plan_delete admin=%s plan=%s", session!.userId, params.id);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("[admin/plans DELETE]", e?.message);
    return NextResponse.json({ error: "Failed to delete plan", code: "DB_ERROR" }, { status: 500 });
  }
}
