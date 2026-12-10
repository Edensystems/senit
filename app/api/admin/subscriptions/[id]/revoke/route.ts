import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function requireAdmin(s: any) { if (!s || s.role !== "ADMIN") throw Object.assign(new Error("Forbidden"), { status: 403 }); }

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  try { requireAdmin(session); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: e.status || 403 }); }

  const body = await req.json().catch(() => ({}));
  const reason: string = (body?.reason || "").toString().trim().slice(0, 500);

  const sub = await prisma.subscription.findUnique({ where: { id: params.id }, include: { user: { select: { email: true } }, plan: { select: { name: true } } } });
  if (!sub) return NextResponse.json({ error: "Subscription not found", code: "NOT_FOUND" }, { status: 404 });
  if (sub.status === "REVOKED") return NextResponse.json({ error: "Already revoked", code: "ALREADY_REVOKED" }, { status: 400 });

  try {
    const updated = await prisma.subscription.update({ where: { id: params.id }, data: { status: "REVOKED" } });
    console.info("[audit] subscription_revoke admin=%s sub=%s user=%s plan=%s reason=%s", session!.userId, params.id, (sub as any).user.email, (sub as any).plan.name, reason || "(no reason)");
    // Optionally also log to an audit table if exists — for now console + return
    return NextResponse.json({ success: true, subscription: updated });
  } catch (e: any) {
    console.error("[admin/subscriptions revoke]", e?.message);
    return NextResponse.json({ error: "Failed to revoke", code: "DB_ERROR" }, { status: 500 });
  }
}
