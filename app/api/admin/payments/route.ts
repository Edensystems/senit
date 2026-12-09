import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

export async function GET(req: NextRequest) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }
  const status = req.nextUrl.searchParams.get("status");
  const q = req.nextUrl.searchParams.get("q");
  const where: any = {};
  if (status) where.status = status;
  if (q) where.reference = { contains: q, mode: "insensitive" };
  const payments = await prisma.payment.findMany({ where, orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { email: true, phoneNumber: true } }, plan: { select: { name: true } } } });
  return NextResponse.json({ payments: payments.map((p) => ({ ...p, amount: p.amount.toString() })) });
}
