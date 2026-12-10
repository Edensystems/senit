import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getActiveSubscription } from "@/lib/subscription";

// Alias for GET /api/subscriptions/current (spec: GET /api/subscriptions/me)
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized", code: "UNAUTHORIZED", subscription: null, active: false }, { status: 401 });
  try {
    const sub = await getActiveSubscription(session.userId);
    if (!sub) return NextResponse.json({ success: true, subscription: null, active: false });
    return NextResponse.json({ success: true, subscription: sub, active: true });
  } catch (e: any) {
    console.error("[subscriptions/me] error:", e?.message);
    return NextResponse.json({ success: false, error: "Failed to load subscription", code: "DB_ERROR" }, { status: 500 });
  }
}
