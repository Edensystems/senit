import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isVipActive } from "@/lib/subscription";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ user: null }, { status: 200 });
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true, role: true, countryCode: true, currency: true, timezone: true, countrySource: true },
  });
  if (!user) return NextResponse.json({ user: null });
  const vip = await isVipActive(session.userId);
  return NextResponse.json({ user, vip });
}
