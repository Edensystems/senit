import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const subs = await prisma.subscription.findMany({ where: { userId: session.userId }, orderBy: { createdAt: "desc" }, include: { plan: true } });
  return NextResponse.json({ subscriptions: subs });
}
