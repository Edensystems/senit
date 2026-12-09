import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { testimonialSchema } from "@/lib/validation";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

export async function GET(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const items = await prisma.testimonial.findMany({ orderBy: { displayOrder: "asc" } });
  return NextResponse.json({ testimonials: items });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => null);
  const parsed = testimonialSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  const t = await prisma.testimonial.create({ data: parsed.data });
  return NextResponse.json({ testimonial: t }, { status: 201 });
}
