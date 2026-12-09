import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, { params }: { params: { reference: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const payment = await prisma.payment.findUnique({ where: { reference: params.reference } });
  if (!payment) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (payment.userId !== session.userId && session.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const sub = await prisma.subscription.findUnique({ where: { paymentId: payment.id } });

  return NextResponse.json({ payment: { ...payment, amount: payment.amount.toString() }, subscription: sub });
}
