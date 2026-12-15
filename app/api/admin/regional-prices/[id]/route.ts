import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  try {
    await prisma.regionalPlanPrice.delete({ where: { id: params.id } });
    console.info("[audit] regional_price_delete admin=%s id=%s", session!.userId, params.id);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: "Not found", code: "NOT_FOUND" }, { status: 404 });
  }
}
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const body = await req.json().catch(() => ({}));
  const data: any = {};
  if (body.localizedPrice != null) data.localizedPrice = String(body.localizedPrice);
  if (body.currencyCode != null) data.currencyCode = String(body.currencyCode).toUpperCase();
  if (body.isActive != null) data.isActive = !!body.isActive;
  try {
    const row = await prisma.regionalPlanPrice.update({ where: { id: params.id }, data });
    return NextResponse.json({ success: true, regional: { ...row, localizedPrice: (row as any).localizedPrice.toString() } });
  } catch (e: any) {
    return NextResponse.json({ error: "Failed", code: "DB_ERROR" }, { status: 500 });
  }
}
