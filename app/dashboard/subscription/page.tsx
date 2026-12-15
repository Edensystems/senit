import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isVipActive } from "@/lib/subscription";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { resolveRegionalContext, formatDateTime, formatDate } from "@/lib/geo/geo.service";
import { formatCurrency } from "@/lib/currency.service";
import SubscriptionCountdown from "./Countdown";

export const dynamic = "force-dynamic";

function statusPill(status: string) {
  const m: Record<string, string> = {
    ACTIVE: "bg-emerald-500 text-white",
    EXPIRED: "bg-zinc-600 text-white",
    PENDING: "bg-amber-500 text-white",
    CANCELLED: "bg-red-500 text-white",
    REVOKED: "bg-red-800 text-white",
  };
  return m[status] || "bg-zinc-700 text-white";
}

export default async function SubscriptionDashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard/subscription");

  let user: any = null;
  let vip: any = { active: false, subscription: null };
  let subs: any[] = [];
  let pays: any[] = [];
  try {
    [user, vip] = await Promise.all([
      prisma.user.findUnique({ where: { id: session.userId } }),
      isVipActive(session.userId),
    ]);
    [subs, pays] = await Promise.all([
      prisma.subscription.findMany({ where: { userId: session.userId }, orderBy: { createdAt: "desc" }, take: 20, include: { plan: true } }),
      prisma.payment.findMany({ where: { userId: session.userId }, orderBy: { createdAt: "desc" }, take: 20 }),
    ]);
  } catch (e: any) {
    console.warn("[dashboard/subscription] DB error:", e?.message?.slice(0, 300));
  }

  const current = vip?.active ? vip.subscription : null;
  const hasActive = !!current;

  const h = headers();
  const c = cookies();
  const { regional } = await resolveRegionalContext({
    headers: h as any,
    cookies: c as any,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null,
    userCountry: user?.countryCode || null,
    userCountrySource: user?.countrySource || null,
  });

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h1 className="text-2xl font-black">My Subscription</h1>
          <p className="text-sm text-sd-muted">Manage your VIP access, payments and history.</p>
        </div>
        <Link href="/#packages" className="bg-sd-green hover:bg-sd-greenHover text-white font-bold px-5 py-2.5 rounded-full text-sm">
          {hasActive ? "Change Plan" : "Subscribe Now"}
        </Link>
      </div>

      {/* Current subscription */}
      <div className="mt-6 grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-sd-card border border-sd-border rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">Current Subscription</h2>
            <span className={`px-3 py-1 rounded-full text-xs font-black ${hasActive ? "bg-emerald-500 text-white" : subs[0] ? statusPill(subs[0].status) : "bg-zinc-700 text-white"}`}>
              {hasActive ? "ACTIVE" : subs[0]?.status || "NONE"}
            </span>
          </div>

          {hasActive && current ? (
            <div className="mt-4 space-y-3">
              <div className="rounded-xl bg-gradient-to-br from-emerald-900/30 to-sd-bg border border-emerald-500/20 p-4">
                <div className="text-sm font-black tracking-widest">{(current as any).plan?.name?.toUpperCase()} • {(current as any).plan?.code || ""}</div>
                <div className="text-xs text-sd-muted mt-1">{(current as any).plan?.description || ""}</div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-xs text-sd-muted">Started</div>
                    <div className="font-semibold">{formatDateTime(current.startsAt, regional)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-sd-muted">Expires</div>
                    <div className="font-semibold">{formatDateTime(current.expiresAt, regional)}</div>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-xs text-sd-muted">Remaining</div>
                  <SubscriptionCountdown expiresAt={new Date(current.expiresAt).toISOString()} />
                </div>
              </div>
              <div className="text-xs text-sd-muted">Active until <span className="text-white font-semibold">{formatDate(current.expiresAt, regional)}</span> ({regional.timezone}) — paid predictions unlocked. No automatic recurring billing; renew manually when expired.</div>
            </div>
          ) : subs[0] ? (
            <div className="mt-4 rounded-xl bg-amber-500/10 border border-amber-500/20 p-4">
              <div className="text-sm font-bold">No active VIP</div>
              <div className="text-sm text-sd-muted mt-1">
                Your last plan <span className="font-bold text-white">{subs[0].plan?.name}</span> expired on {formatDate(subs[0].expiresAt, regional)} ({subs[0].status}).
              </div>
              <Link href="/#packages" className="inline-block mt-3 bg-sd-green text-white font-bold px-4 py-2 rounded-full text-sm">Renew or Choose Another Plan</Link>
            </div>
          ) : (
            <div className="mt-4 rounded-xl bg-sd-bg border border-sd-border p-4 text-sm text-sd-muted">You haven’t subscribed yet. Choose a plan to unlock all paid predictions.</div>
          )}
        </div>

        <div className="bg-sd-card border border-sd-border rounded-2xl p-6">
          <h3 className="font-bold">Account</h3>
          <div className="mt-3 text-sm space-y-1">
            <div><span className="text-sd-muted">Name:</span> <span className="font-semibold">{user?.firstName} {user?.lastName}</span></div>
            <div><span className="text-sd-muted">Email:</span> <span className="font-mono text-xs">{user?.email}</span></div>
            <div><span className="text-sd-muted">Phone:</span> <span className="font-mono text-xs">{user?.phoneNumber}</span></div>
          </div>
          <div className="mt-4 text-xs text-sd-muted">Need help? Contact support. VIP is manual — no auto-renewal.</div>
          <Link href="/account" className="inline-block mt-3 text-xs text-sd-green font-bold">View full account →</Link>
        </div>
      </div>

      {/* Previous subscriptions */}
      <div className="mt-8">
        <h2 className="font-bold">Previous Subscriptions</h2>
        <div className="mt-3 space-y-2">
          {subs.length === 0 ? (
            <div className="text-sm text-sd-muted">No subscriptions yet.</div>
          ) : (
            subs.map((s: any) => (
              <div key={s.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 flex flex-wrap gap-3 justify-between items-center text-sm">
                <div className="flex flex-wrap gap-2 items-center">
                  <span className="font-bold">{s.plan?.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${statusPill(s.status)}`}>{s.status}</span>
                  <span className="text-xs text-sd-muted">
                    {new Date(s.startsAt).toLocaleDateString()} → {new Date(s.expiresAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="text-xs text-sd-muted font-mono">Plan {s.plan?.code || s.planId.slice(0, 6)} • Payment {s.paymentId.slice(0, 6)}</div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Payment history */}
      <div className="mt-8">
        <h2 className="font-bold">Payment History</h2>
        <div className="mt-3 overflow-auto rounded-xl border border-sd-border">
          <table className="w-full text-sm">
            <thead className="bg-sd-bg/50 text-xs text-sd-muted">
              <tr>
                <th className="text-left px-3 py-2">Reference</th>
                <th className="text-left px-3 py-2">Plan</th>
                <th className="text-left px-3 py-2">Amount</th>
                <th className="text-left px-3 py-2">Status</th>
                <th className="text-left px-3 py-2">Date</th>
              </tr>
            </thead>
            <tbody>
              {pays.map((p: any) => (
                <tr key={p.id} className="border-t border-sd-border">
                  <td className="px-3 py-2 font-mono text-xs">{p.reference}</td>
                  <td className="px-3 py-2">{p.planId.slice(0, 6)}…</td>
                  <td className="px-3 py-2">{formatCurrency(p.amount.toString(), p.currency)} {p.currency}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${p.status === "SUCCESSFUL" ? "bg-emerald-500 text-white" : p.status === "PENDING" ? "bg-amber-500 text-white" : "bg-zinc-700 text-white"}`}>{p.status}</span>
                  </td>
                  <td className="px-3 py-2 text-xs text-sd-muted">{formatDate(p.createdAt, regional)}</td>
                </tr>
              ))}
              {pays.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-sd-muted">
                    No payments yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-2 text-xs text-sd-muted">Transaction references and amounts are preserved. No automatic recurring billing.</div>
      </div>
    </div>
  );
}
