"use client";
import { useEffect, useState } from "react";
import { useRegional } from "@/lib/geo/regional-context";

type Payment = any;

export default function AdminPayments() {
  const { formatCurrency } = useRegional();
  const [items, setItems] = useState<Payment[]>([]);
  const [status, setStatus] = useState("");
  const [provider, setProvider] = useState("");
  const [country, setCountry] = useState("");
  const [currency, setCurrency] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<Payment | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revoking, setRevoking] = useState(false);

  async function load() {
    setLoading(true);
    setErr(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (provider) params.set("provider", provider);
      if (country) params.set("country", country);
      if (currency) params.set("currency", currency);
      if (q) params.set("q", q);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const r = await fetch(`/api/admin/payments?${params.toString()}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed");
      setItems(j.payments || []);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function revoke(subId: string) {
    if (!confirm(`Revoke subscription ${subId.slice(0, 8)}? This will set status to REVOKED.`)) return;
    const reason = revokeReason.trim() || prompt("Reason for revocation (audit trail):") || "";
    if (!reason) {
      alert("Reason required for audit trail");
      return;
    }
    setRevoking(true);
    try {
      const r = await fetch(`/api/admin/subscriptions/${subId}/revoke`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Revoke failed");
      alert(`Revoked: ${subId}`);
      setSelected(null);
      load();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setRevoking(false);
    }
  }

  const failedCount = items.filter((p) => p.status === "FAILED").length;

  return (
    <div>
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h1 className="text-xl font-black">Payments</h1>
          <p className="text-sm text-sd-muted">All transactions — search, filter, view webhook and subscription. {failedCount > 0 && <span className="text-red-400 font-bold">{failedCount} failed</span>}</p>
        </div>
        <button onClick={load} className="bg-white text-sd-bg font-bold px-4 py-2 rounded-full text-sm">Refresh</button>
      </div>

      <div className="mt-4 bg-sd-card border border-sd-border rounded-2xl p-4 grid md:grid-cols-6 gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search user email/phone or reference" className="md:col-span-2 rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <select value={provider} onChange={(e) => setProvider(e.target.value)} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm">
          <option value="">All providers</option>
          <option value="KORA">Kora</option>
          <option value="PAYSTACK">Paystack</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm">
          <option value="">All statuses</option>
          <option value="INITIATED">INITIATED</option>
          <option value="PENDING">PENDING</option>
          <option value="PROCESSING">PROCESSING</option>
          <option value="SUCCESSFUL">SUCCESSFUL</option>
          <option value="FAILED">FAILED</option>
          <option value="ABANDONED">ABANDONED</option>
          <option value="CANCELLED">CANCELLED</option>
          <option value="REVERSED">REVERSED</option>
          <option value="EXPIRED">EXPIRED</option>
          <option value="REFUNDED">REFUNDED</option>
        </select>
        <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} placeholder="Country (KE, NG…)" maxLength={2} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} placeholder="Currency (KES, NGN…)" maxLength={3} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="md:col-span-2 rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="md:col-span-2 rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <button onClick={load} className="md:col-span-2 bg-sd-green text-white font-bold py-2 rounded-full text-sm">Filter</button>
      </div>

      {err && <div className="mt-3 bg-red-500/15 text-red-300 border border-red-500/20 rounded-xl px-4 py-3 text-sm">{err}</div>}

      {loading ? (
        <div className="mt-6 text-sm text-sd-muted">Loading payments…</div>
      ) : items.length === 0 ? (
        <div className="mt-6 text-sm text-sd-muted">No payments match filters.</div>
      ) : (
        <div className="mt-6 space-y-3">
          {items.map((p) => {
            const isFailed = p.status === "FAILED";
            const webhook = p.webhookEvents?.[0];
            return (
              <div key={p.id} className={`bg-sd-card border rounded-xl p-4 ${isFailed ? "border-red-500/30 bg-red-500/5" : "border-sd-border"}`}>
                <div className="flex flex-wrap gap-2 justify-between items-start">
                  <div className="min-w-0">
                    <div className="font-mono text-xs truncate">
                      {p.reference}
                      <span className="ml-2 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">{p.provider || "KORA"}</span>
                      <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${p.status === "SUCCESSFUL" ? "bg-emerald-500 text-white" : p.status === "FAILED" || p.status === "REVERSED" ? "bg-red-500 text-white" : p.status === "PENDING" || p.status === "PROCESSING" ? "bg-amber-500 text-white" : "bg-zinc-700 text-white"}`}>{p.status}</span>
                      {p.paymentChannel && <span className="ml-2 text-xs text-sd-muted">({p.paymentChannel})</span>}
                    </div>
                    <div className="text-xs text-sd-muted mt-1 truncate">
                      {p.user?.email} {p.user?.phoneNumber ? `• ${p.user.phoneNumber}` : ""} • {p.plan?.name || p.planId.slice(0, 6)} ({p.plan?.code || ""}) • {p.phoneNumber || ""} • {new Date(p.createdAt).toLocaleString()}
                    </div>
                    <div className="text-sm font-bold mt-1">{formatCurrency(p.amount, p.currency)} {p.currency} {p.countryCode ? `• ${p.countryCode}` : ""} {p.providerReference ? `• ${p.providerReference}` : ""}</div>
                    {p.subscription && (
                      <div className="text-xs mt-1">
                        Subscription: <span className="font-mono">{p.subscription.id.slice(0, 8)}</span> <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${p.subscription.status === "ACTIVE" ? "bg-emerald-500 text-white" : "bg-zinc-600 text-white"}`}>{p.subscription.status}</span>
                        {p.subscription.status === "ACTIVE" && (
                          <button onClick={() => revoke(p.subscription.id)} disabled={revoking} className="ml-3 text-xs px-3 py-1 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
                            Revoke
                          </button>
                        )}
                      </div>
                    )}
                    {webhook && (
                      <div className="text-xs mt-1">
                        Webhook: <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${webhook.processingStatus === "PROCESSED" ? "bg-emerald-500/20 text-emerald-300" : webhook.processingStatus === "FAILED" ? "bg-red-500/20 text-red-300" : "bg-amber-500/20 text-amber-300"}`}>{webhook.processingStatus}</span> {webhook.eventType} • {new Date(webhook.receivedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                  <button onClick={() => setSelected(p)} className="text-xs px-3 py-1.5 rounded-full bg-white text-sd-bg font-bold shrink-0">Details</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-sd-card border border-sd-border rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-auto p-6">
            <div className="flex justify-between items-start gap-3">
              <h2 className="font-black">Transaction Details</h2>
              <button onClick={() => setSelected(null)} className="text-sd-muted hover:text-white">✕</button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div><span className="text-sd-muted">Reference:</span> <span className="font-mono">{selected.reference}</span></div>
              <div><span className="text-sd-muted">Provider:</span> <span className="font-bold text-emerald-400">{selected.provider || "KORA"}</span> • <span className="text-sd-muted">Verification:</span> <span className="font-mono text-xs">{selected.verificationStatus || "—"}</span></div>
              <div><span className="text-sd-muted">Provider Ref:</span> <span className="font-mono">{selected.providerReference || "—"}</span></div>
              <div><span className="text-sd-muted">User:</span> {selected.user?.email} {selected.user?.firstName ? `(${selected.user.firstName} ${selected.user?.lastName || ""})` : ""} • {selected.user?.phoneNumber}</div>
              <div><span className="text-sd-muted">Plan:</span> {selected.plan?.name} ({selected.plan?.code}) • {selected.planId}</div>
              <div><span className="text-sd-muted">Amount:</span> <span className="font-bold">{formatCurrency(selected.amount, selected.currency)} {selected.currency}</span> {selected.amountInSubunits != null ? `(${selected.amountInSubunits} subunits)` : ""} • Channel: {selected.paymentChannel || selected.paymentMethod || "MOBILE_MONEY"} • {selected.status}</div>
              <div><span className="text-sd-muted">Phone:</span> {selected.phoneNumber || "—"}</div>
              <div><span className="text-sd-muted">Checkout URL:</span> {selected.checkoutUrl ? <a href={selected.checkoutUrl} target="_blank" className="text-sd-green underline break-all">{selected.checkoutUrl}</a> : "—"}</div>
              <div><span className="text-sd-muted">Dates:</span> Created {new Date(selected.createdAt).toLocaleString()} • Paid {selected.paidAt ? new Date(selected.paidAt).toLocaleString() : "—"} • Verified {selected.verifiedAt ? new Date(selected.verifiedAt).toLocaleString() : "—"}</div>
              {selected.subscription && (
                <div className="rounded-xl bg-sd-bg border border-sd-border p-3">
                  <div className="font-bold text-xs tracking-widest">Associated Subscription</div>
                  <div className="text-xs mt-1">
                    {selected.subscription.id} • {selected.subscription.status} • {new Date(selected.subscription.startsAt).toLocaleString()} → {new Date(selected.subscription.expiresAt).toLocaleString()}
                  </div>
                  {selected.subscription.status === "ACTIVE" && (
                    <div className="mt-2">
                      <input value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} placeholder="Reason for revoke (audit)" className="w-full rounded-xl bg-sd-card border border-sd-border px-3 py-2 text-sm" />
                      <button onClick={() => revoke(selected.subscription.id)} disabled={revoking} className="mt-2 w-full bg-red-500 text-white font-bold py-2 rounded-full text-sm disabled:opacity-60">
                        {revoking ? "Revoking…" : "Revoke Subscription"}
                      </button>
                    </div>
                  )}
                </div>
              )}
              {selected.webhookEvents && selected.webhookEvents.length > 0 && (
                <div>
                  <div className="font-bold text-xs tracking-widest">Webhook Events ({selected.webhookEvents.length})</div>
                  <div className="mt-2 space-y-2 max-h-40 overflow-auto">
                    {selected.webhookEvents.map((w: any) => (
                      <div key={w.id} className="rounded-xl bg-sd-bg border border-sd-border p-3 text-xs">
                        <div>{w.eventType} • {w.processingStatus} • {new Date(w.receivedAt).toLocaleString()}</div>
                        <div className="font-mono truncate">EventRef {w.eventReference}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {selected.providerResponse && (
                <details className="rounded-xl bg-sd-bg border border-sd-border p-3">
                  <summary className="cursor-pointer text-xs font-bold">Provider Response (raw)</summary>
                  <pre className="mt-2 text-xs whitespace-pre-wrap break-all max-h-60 overflow-auto">{JSON.stringify(selected.providerResponse, null, 2).slice(0, 4000)}</pre>
                </details>
              )}
              <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">Admins cannot mark unverified payments as SUCCESSFUL here — only webhook/verification can. Use Revoke for manual intervention with audit reason.</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
