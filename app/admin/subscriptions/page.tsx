"use client";
import { useEffect, useState } from "react";
import { formatKes } from "@/lib/utils";

export default function AdminSubscriptionsDashboard() {
  const [stats, setStats] = useState<any>(null);
  const [subs, setSubs] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setErr(null);
    try {
      const [plansRes, subsRes, paysRes, dashRes] = await Promise.all([
        fetch("/api/admin/plans"),
        fetch(`/api/admin/subscriptions${status ? `?status=${status}` : ""}`),
        fetch("/api/admin/payments"),
        fetch("/api/admin/dashboard"),
      ]);
      const plansJ = await plansRes.json().catch(() => ({}));
      const subsJ = await subsRes.json().catch(() => ({}));
      const paysJ = await paysRes.json().catch(() => ({}));
      const dashJ = await dashRes.json().catch(() => ({}));

      const plans = plansJ.plans || [];
      const activePlans = plans.filter((p: any) => p.isActive).length;
      const inactivePlans = plans.length - activePlans;

      const allSubs = subsJ.subscriptions || [];
      const activeSubs = allSubs.filter((s: any) => s.status === "ACTIVE").length;

      // Revenue from dash or from payments
      let revenue = dashJ.revenue || "0";
      if (!revenue || revenue === "0") {
        const successful = (paysJ.payments || []).filter((p: any) => p.status === "SUCCESSFUL");
        const sum = successful.reduce((a: number, p: any) => a + Number(p.amount), 0);
        revenue = String(sum);
      }

      setStats({
        totalPlans: plans.length,
        activePlans,
        inactivePlans,
        activeSubscribers: dashJ.activeSubs ?? activeSubs,
        revenue,
        pendingPays: dashJ.pendingPays ?? 0,
      });
      setSubs(allSubs.slice(0, 20));
      setPayments((paysJ.payments || []).slice(0, 10));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, [status]);

  return (
    <div>
      <h1 className="text-xl font-black">Subscriptions Management</h1>
      <p className="text-sm text-sd-muted">Plans overview, active subscribers, revenue and recent payments.</p>

      {err && <div className="mt-3 bg-red-500/15 text-red-300 border border-red-500/20 rounded-xl px-4 py-3 text-sm">{err}</div>}

      {loading ? (
        <div className="mt-6 text-sm text-sd-muted">Loading…</div>
      ) : (
        <>
          <div className="mt-6 grid md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-sd-card border border-sd-border rounded-2xl p-4">
              <div className="text-xs text-sd-muted">Total Plans</div>
              <div className="text-2xl font-black mt-1">{stats?.totalPlans ?? 0}</div>
            </div>
            <div className="bg-sd-card border border-emerald-500/20 rounded-2xl p-4">
              <div className="text-xs text-sd-muted">Active Plans</div>
              <div className="text-2xl font-black mt-1 text-emerald-400">{stats?.activePlans ?? 0}</div>
            </div>
            <div className="bg-sd-card border border-sd-border rounded-2xl p-4">
              <div className="text-xs text-sd-muted">Inactive Plans</div>
              <div className="text-2xl font-black mt-1">{stats?.inactivePlans ?? 0}</div>
            </div>
            <div className="bg-sd-card border border-sd-border rounded-2xl p-4">
              <div className="text-xs text-sd-muted">Active Subscribers</div>
              <div className="text-2xl font-black mt-1">{stats?.activeSubscribers ?? 0}</div>
            </div>
            <div className="bg-sd-card border border-sd-border rounded-2xl p-4">
              <div className="text-xs text-sd-muted">Revenue (KES)</div>
              <div className="text-xl font-black mt-1">{formatKes(stats?.revenue || "0")}</div>
            </div>
            <div className="bg-sd-card border border-amber-500/20 rounded-2xl p-4">
              <div className="text-xs text-sd-muted">Pending Payments</div>
              <div className="text-2xl font-black mt-1 text-amber-400">{stats?.pendingPays ?? 0}</div>
            </div>
          </div>

          <div className="mt-8">
            <div className="flex gap-2 items-center justify-between">
              <h2 className="font-bold">Recent Subscriptions</h2>
              <div className="flex gap-2">
                <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl bg-sd-card border border-sd-border px-3 py-2 text-sm">
                  <option value="">All</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="EXPIRED">EXPIRED</option>
                  <option value="PENDING">PENDING</option>
                  <option value="CANCELLED">CANCELLED</option>
                  <option value="REVOKED">REVOKED</option>
                </select>
                <button onClick={load} className="bg-white text-sd-bg font-bold px-4 py-2 rounded-full text-sm">Filter</button>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {subs.length === 0 ? (
                <div className="text-sm text-sd-muted">No subscriptions.</div>
              ) : (
                subs.map((s) => (
                  <div key={s.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 text-sm flex justify-between gap-2">
                    <div>
                      <span className="font-bold">{s.plan?.name}</span> · {s.user?.email}
                      <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${s.status === "ACTIVE" ? "bg-emerald-500 text-white" : s.status === "EXPIRED" ? "bg-zinc-600 text-white" : "bg-amber-500 text-white"}`}>{s.status}</span>
                    </div>
                    <div className="text-xs text-sd-muted">
                      {new Date(s.startsAt).toLocaleDateString()} → {new Date(s.expiresAt).toLocaleDateString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-8">
            <h2 className="font-bold">Recent Payments</h2>
            <div className="mt-3 overflow-auto rounded-xl border border-sd-border">
              <table className="w-full text-sm">
                <thead className="bg-sd-bg/50 text-xs text-sd-muted">
                  <tr>
                    <th className="text-left px-3 py-2">Ref</th>
                    <th className="text-left px-3 py-2">User</th>
                    <th className="text-left px-3 py-2">Plan</th>
                    <th className="text-left px-3 py-2">Amount</th>
                    <th className="text-left px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-t border-sd-border">
                      <td className="px-3 py-2 font-mono text-xs">{p.reference}</td>
                      <td className="px-3 py-2">{p.user?.email}</td>
                      <td className="px-3 py-2">{p.plan?.name}</td>
                      <td className="px-3 py-2">{formatKes(p.amount)}</td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${p.status === "SUCCESSFUL" ? "bg-emerald-500 text-white" : p.status === "PENDING" ? "bg-amber-500 text-white" : "bg-zinc-700 text-white"}`}>{p.status}</span>
                      </td>
                    </tr>
                  ))}
                  {payments.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-sd-muted">
                        No payments yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
