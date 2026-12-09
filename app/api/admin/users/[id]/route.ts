import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

// PATCH /api/admin/users/[id]
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: (e as any).message }, { status: (e as any).status || 403 }); }
  const body = await req.json().catch(() => null);
  const isActive = body?.isActive;
  if (typeof isActive !== "boolean") return NextResponse.json({ error: "isActive boolean required" }, { status: 400 });
  const u = await prisma.user.update({ where: { id: params.id }, data: { isActive } });
  return NextResponse.json({ user: { id: u.id, isActive: u.isActive } });
}
