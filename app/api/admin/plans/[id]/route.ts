import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { planUpdateSchema } from "@/lib/validation";

function requireAdmin(session: any) {
  if (!session || session.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const parsed = planUpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  const data: any = {};
  if (parsed.data.price != null) data.price = parsed.data.price;
  if (parsed.data.durationHours != null) data.durationHours = parsed.data.durationHours;
  if (parsed.data.isActive != null) data.isActive = parsed.data.isActive;
  if (parsed.data.description !== undefined) data.description = parsed.data.description;
  const plan = await prisma.subscriptionPlan.update({ where: { id: params.id }, data });
  console.info("[audit] plan_update admin=%s plan=%s", session!.userId, params.id);
  return NextResponse.json({ plan: { ...plan, price: (plan as any).price.toString() } });
}
