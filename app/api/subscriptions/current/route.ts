import { NextResponse } from "next/server";
import { getSession, requireUser } from "@/lib/auth";
import { getActiveSubscription } from "@/lib/subscription";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ subscription: null, active: false }, { status: 401 });
  const sub = await getActiveSubscription(session.userId);
  if (!sub) return NextResponse.json({ subscription: null, active: false });
  return NextResponse.json({ subscription: sub, active: true });
}
