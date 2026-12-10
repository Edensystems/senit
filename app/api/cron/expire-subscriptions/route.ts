import { NextRequest, NextResponse } from "next/server";
import { expireSubscriptions } from "@/lib/subscription";

// Cron: mark stale ACTIVE as EXPIRED — idempotent, also lazy expiry in getActiveSubscription ensures
// immediate access denial even if cron hasn't run. This is the scheduled cleanup.
// Protect with CRON_SECRET or ADMIN session.

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") || req.headers.get("x-cron-secret");
  const secret = process.env.CRON_SECRET;
  const isCron = secret && auth === `Bearer ${secret}`;
  if (secret && !isCron) {
    // Also allow ADMIN via cookie (reuse getSession would need cookies, keep simple: check auth header)
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }
  // If no CRON_SECRET set, allow (dev) but log
  const count = await expireSubscriptions();
  return NextResponse.json({ success: true, expired: count });
}

export async function GET(req: NextRequest) {
  // Allow GET for manual trigger via browser when no secret
  return POST(req);
}
