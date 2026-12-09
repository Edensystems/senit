import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { testimonialSchema } from "@/lib/validation";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const parsed = testimonialSchema.partial().safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  const t = await prisma.testimonial.update({ where: { id: params.id }, data: parsed.data as any });
  return NextResponse.json({ testimonial: t });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  await prisma.testimonial.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
