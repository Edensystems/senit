"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

const CURRENCY_OPTIONS = ["KES", "NGN", "GHS", "ZAR", "TZS", "EGP", "XAF", "XOF", "USD", "EUR", "GBP", "UGX", "RWF"];

function sourceBadge(src: string) {
  if (src === "manual_regional") return { label: "Manual regional price", cls: "bg-sky-500/20 text-sky-300 border-sky-500/30" };
  if (src === "manual_rate" || src === "MANUAL") return { label: "Manual exchange rate", cls: "bg-amber-500/20 text-amber-300 border-amber-500/30" };
  if (src === "auto_rate" || src === "AUTOMATIC") return { label: "Automatic exchange rate", cls: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" };
  return { label: "Fallback base price", cls: "bg-zinc-700/50 text-zinc-300 border-zinc-600" };
}

function validateRateClient(base: string, target: string, rateStr: string, effectiveAt: string): string | null {
  if (!base || !target) return "Base and target currencies are required";
  if (base === target) return "Base and target currencies must differ";
  if (!/^-?\d+(\.\d+)?$/.test(rateStr.trim())) return "Enter a valid decimal exchange rate";
  const n = Number(rateStr);
  if (!Number.isFinite(n) || n <= 0) return "Exchange rate must be greater than zero";
  if (!effectiveAt || isNaN(new Date(effectiveAt).getTime())) return "Enter a valid effective date";
  return null;
}

function ExchangeRateForm({ onSaved }: { onSaved: () => void }) {
  const [base, setBase] = useState("KES");
  const [target, setTarget] = useState("NGN");
  const [rate, setRate] = useState("11.63");
  const [effectiveAt, setEffectiveAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("Updated regional conversion rate.");
  const [isActive, setIsActive] = useState(true);
  const [preview, setPreview] = useState<any>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function fetchImpactPreview() {
    setErr(null);
    const vErr = validateRateClient(base, target, rate, effectiveAt);
    if (vErr) {
      setErr(vErr);
      return null;
    }
    const r = await fetch(`/api/admin/exchange-rates/preview?base=${encodeURIComponent(base)}&target=${encodeURIComponent(target)}&rate=${encodeURIComponent(rate)}&source=MANUAL`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.plans) {
      setErr(j.error || "Preview failed");
      return null;
    }
    setPreview(j);
    return j;
  }

  async function openConfirm() {
    setMsg(null);
    const p = await fetchImpactPreview();
    if (p) setConfirmOpen(true);
  }

  async function confirmSave() {
    setErr(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/exchange-rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseCurrency: base,
          targetCurrency: target,
          rate: rate.trim(),
          effectiveAt,
          description,
          isActive,
          source: "MANUAL",
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Save failed");
      setConfirmOpen(false);
      setMsg(`Saved 1 ${base} = ${rate.trim()} ${target}. Automatic regional prices refreshed.`);
      onSaved();
    } catch (e: any) {
      setErr(e?.message || "Save failed");
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  }

  function resetForm() {
    setPreview(null);
    setConfirmOpen(false);
    setErr(null);
    setMsg(null);
  }

  return (
    <div id="update" className="mt-3 bg-sd-card border border-sd-border rounded-2xl p-5">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h3 className="font-bold text-base">Update Exchange Rate</h3>
          <p className="text-xs text-sd-muted">Direction is explicit: 1 {base} = {rate || "?"} {target}.</p>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
          Manual Rate
        </span>
      </div>

      <div className="grid md:grid-cols-3 gap-3 mt-4">
        <label className="text-sm">
          Base currency
          <select value={base} onChange={(e) => setBase(e.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2">
            {CURRENCY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-sm">
          Target currency
          <select value={target} onChange={(e) => setTarget(e.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2">
            {CURRENCY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-sm">
          Exchange rate (1 {base} = ? {target})
          <input value={rate} onChange={(e) => setRate(e.target.value)} placeholder="11.63" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 font-mono" />
        </label>
      </div>

      <div className="grid md:grid-cols-3 gap-3 mt-3">
        <label className="text-sm">
          Effective date
          <input type="date" value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2" />
        </label>
        <label className="text-sm md:col-span-1">
          Reason / description
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Reason for update" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2" />
        </label>
        <label className="text-sm flex items-center gap-2 mt-6">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active rate
        </label>
      </div>

      {err && <div className="mt-3 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{err}</div>}
      {msg && <div className="mt-3 text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">{msg}</div>}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={fetchImpactPreview} className="px-4 py-2 rounded-full bg-white/10 border border-white/10 text-sm hover:bg-white/15">
          Preview Conversion
        </button>
        <button type="button" onClick={openConfirm} disabled={saving} className="px-6 py-2 rounded-full bg-sd-green hover:bg-sd-greenHover text-sd-bg font-bold text-sm disabled:opacity-60">
          Save Exchange Rate
        </button>
        <button type="button" onClick={resetForm} className="px-4 py-2 rounded-full bg-transparent text-sm text-sd-muted hover:text-white">
          Cancel
        </button>
      </div>

      {preview?.plans && (
        <div className="mt-4 overflow-auto rounded-xl border border-sd-border">
          <table className="w-full text-sm">
            <thead className="bg-sd-bg/50 text-xs text-sd-muted">
              <tr>
                <th className="text-left px-3 py-2">Plan</th>
                <th className="text-right px-3 py-2">Base Price</th>
                <th className="text-right px-3 py-2">Localized Price ({target})</th>
                <th className="text-left px-3 py-2">Pricing Source</th>
              </tr>
            </thead>
            <tbody>
              {preview.plans.map((p: any) => {
                const badge = sourceBadge(p.source);
                return (
                  <tr key={p.id || p.name} className="border-t border-sd-border">
                    <td className="px-3 py-2 font-bold">{p.name}</td>
                    <td className="text-right px-3 py-2 font-mono">{p.basePrice} {p.baseCurrency}</td>
                    <td className="text-right px-3 py-2 font-mono font-bold text-white">{p.localizedPrice} {p.targetCurrency}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full border ${badge.cls}`}>{badge.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className={`p-3 text-xs border-t ${preview.materialWarning ? "text-amber-200 bg-amber-500/15 border-amber-500/30" : "text-sd-muted bg-sd-bg/40 border-sd-border"}`}>
            {preview.materialWarning
              ? `Warning: Updating ${base}→${target} to ${rate} will materially change displayed subscription prices where no manual regional override exists.`
              : `Manually overridden regional prices remain unchanged; only automatically converted plans update.`}
          </div>
        </div>
      )}

      {confirmOpen && preview && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-sd-card border border-sd-border rounded-2xl max-w-lg w-full p-6">
            <h4 className="text-lg font-black">Confirm Exchange Rate Update</h4>
            <p className="text-xs text-sd-muted mt-1">Review conversion direction and plan impact before saving.</p>
            <div className="mt-4 rounded-xl bg-sd-bg border border-sd-border p-4 text-sm space-y-1.5">
              <div className="flex justify-between"><span className="text-sd-muted">Pair:</span> <span className="font-bold">{base} → {target}</span></div>
              <div className="flex justify-between"><span className="text-sd-muted">Entered rate:</span> <span className="font-mono font-bold text-sd-green">1 {base} = {rate} {target}</span></div>
              <div className="flex justify-between"><span className="text-sd-muted">Effective date:</span> <span>{effectiveAt}</span></div>
              <div className="flex justify-between"><span className="text-sd-muted">Status:</span> <span>{isActive ? "Active" : "Inactive"}</span></div>
            </div>
            <div className="mt-3 space-y-1 text-xs">
              <div className="font-bold text-sd-muted">Estimated Subscription Impact</div>
              {preview.plans.map((p: any) => (
                <div key={p.name} className="flex justify-between py-1 border-b border-sd-border/60">
                  <span>{p.name} ({p.basePrice} {p.baseCurrency})</span>
                  <span className="font-mono font-bold">
                    {p.localizedPrice} {p.targetCurrency} {p.isManualOverride ? "(manual override preserved)" : ""}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmOpen(false)} className="px-4 py-2 rounded-full border border-sd-border text-sm">
                Cancel
              </button>
              <button type="button" onClick={confirmSave} disabled={saving} className="px-5 py-2 rounded-full bg-sd-green text-sd-bg font-bold text-sm disabled:opacity-60">
                {saving ? "Saving…" : "Confirm & Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type BulkRow = { baseCurrency: string; targetCurrency: string; rate: string; effectiveAt: string; description: string; isActive: boolean };

function BulkExchangeRates({ onSaved }: { onSaved: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [rows, setRows] = useState<BulkRow[]>([
    { baseCurrency: "KES", targetCurrency: "NGN", rate: "", effectiveAt: today, description: "Bulk rate update", isActive: true },
    { baseCurrency: "KES", targetCurrency: "GHS", rate: "", effectiveAt: today, description: "Bulk rate update", isActive: true },
  ]);
  const [previews, setPreviews] = useState<Record<string, any[]>>({});
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function updateRow(idx: number, patch: Partial<BulkRow>) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setRows((prev) => [
      ...prev,
      { baseCurrency: "KES", targetCurrency: "ZAR", rate: "", effectiveAt: today, description: "Bulk rate update", isActive: true },
    ]);
  }

  function removeRow(idx: number) {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  }

  function validateAll(): string | null {
    if (rows.length === 0) return "Add at least one currency row";
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const v = validateRateClient(r.baseCurrency, r.targetCurrency, r.rate, r.effectiveAt);
      if (v) return `Row ${i + 1} (${r.baseCurrency}→${r.targetCurrency}): ${v}`;
      const key = `${r.baseCurrency}->${r.targetCurrency}`;
      if (seen.has(key)) return `Duplicate currency pair in bulk table: ${key}`;
      seen.add(key);
    }
    return null;
  }

  async function previewAll() {
    setErr(null);
    const vErr = validateAll();
    if (vErr) { setErr(vErr); return; }
    const out: Record<string, any[]> = {};
    for (const r of rows) {
      const res = await fetch(`/api/admin/exchange-rates/preview?base=${r.baseCurrency}&target=${r.targetCurrency}&rate=${encodeURIComponent(r.rate)}`);
      const j = await res.json().catch(() => ({}));
      if (j.plans) out[`${r.baseCurrency}->${r.targetCurrency}`] = j.plans;
    }
    setPreviews(out);
  }

  async function saveAll() {
    setErr(null);
    setMsg(null);
    const vErr = validateAll();
    if (vErr) { setErr(vErr); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/exchange-rates/bulk-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rates: rows }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Bulk update failed");
      setMsg(`Saved ${j.updated} exchange rates atomically.`);
      setPreviews({});
      onSaved();
    } catch (e: any) {
      setErr(e?.message || "Bulk update failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div id="bulk" className="mt-3 bg-sd-card border border-sd-border rounded-2xl p-5">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h3 className="font-bold">Manage Multiple Currencies</h3>
          <p className="text-xs text-sd-muted">All rows are validated and saved inside a single atomic database transaction.</p>
        </div>
        <button type="button" onClick={addRow} className="px-3 py-1.5 rounded-full bg-white/10 border border-white/10 text-xs font-bold hover:bg-white/15">
          + Add Row
        </button>
      </div>

      <div className="mt-4 overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-sd-muted">
            <tr>
              <th className="text-left py-2 pr-2">Base</th>
              <th className="text-left py-2 pr-2">Target</th>
              <th className="text-left py-2 pr-2">Exchange Rate</th>
              <th className="text-left py-2 pr-2">Effective Date</th>
              <th className="text-left py-2 pr-2">Reason</th>
              <th className="text-left py-2 pr-2">Active</th>
              <th className="text-right py-2">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-sd-border">
                <td className="py-2 pr-2">
                  <select value={r.baseCurrency} onChange={(e) => updateRow(i, { baseCurrency: e.target.value })} className="rounded-lg bg-sd-bg border border-sd-border px-2 py-1.5 text-xs">
                    {CURRENCY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </td>
                <td className="py-2 pr-2">
                  <select value={r.targetCurrency} onChange={(e) => updateRow(i, { targetCurrency: e.target.value })} className="rounded-lg bg-sd-bg border border-sd-border px-2 py-1.5 text-xs">
                    {CURRENCY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </td>
                <td className="py-2 pr-2">
                  <input value={r.rate} onChange={(e) => updateRow(i, { rate: e.target.value })} placeholder="e.g. 11.63" className="w-28 rounded-lg bg-sd-bg border border-sd-border px-2 py-1.5 text-xs font-mono" />
                </td>
                <td className="py-2 pr-2">
                  <input type="date" value={r.effectiveAt} onChange={(e) => updateRow(i, { effectiveAt: e.target.value })} className="rounded-lg bg-sd-bg border border-sd-border px-2 py-1.5 text-xs" />
                </td>
                <td className="py-2 pr-2">
                  <input value={r.description} onChange={(e) => updateRow(i, { description: e.target.value })} className="w-40 rounded-lg bg-sd-bg border border-sd-border px-2 py-1.5 text-xs" />
                </td>
                <td className="py-2 pr-2">
                  <input type="checkbox" checked={r.isActive} onChange={(e) => updateRow(i, { isActive: e.target.checked })} />
                </td>
                <td className="py-2 text-right">
                  <button type="button" onClick={() => removeRow(i)} disabled={rows.length <= 1} className="text-xs text-red-400 hover:underline disabled:opacity-40">
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {err && <div className="mt-3 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{err}</div>}
      {msg && <div className="mt-3 text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">{msg}</div>}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={previewAll} className="px-4 py-2 rounded-full bg-white/10 border border-white/10 text-sm hover:bg-white/15">
          Preview All Conversions
        </button>
        <button type="button" onClick={saveAll} disabled={saving} className="px-6 py-2 rounded-full bg-sd-green hover:bg-sd-greenHover text-sd-bg font-bold text-sm disabled:opacity-60">
          {saving ? "Saving Bulk…" : "Save Bulk Updates"}
        </button>
      </div>

      {Object.keys(previews).length > 0 && (
        <div className="mt-4 grid md:grid-cols-2 gap-3">
          {Object.entries(previews).map(([pair, plans]) => (
            <div key={pair} className="rounded-xl bg-sd-bg border border-sd-border p-3 text-xs">
              <div className="font-bold mb-2">{pair} Impact</div>
              {plans.map((p: any) => (
                <div key={p.name} className="flex justify-between py-1 border-t border-sd-border/50">
                  <span>{p.name} ({p.basePrice} {p.baseCurrency})</span>
                  <span className="font-mono font-bold">{p.localizedPrice} {p.targetCurrency}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ExchangeRatesDashboard() {
  const [overview, setOverview] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [historyFilter, setHistoryFilter] = useState("");
  const [previewTarget, setPreviewTarget] = useState("NGN");
  const [preview, setPreview] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadPreview = useCallback(async (tgt: string) => {
    const p = await fetch(`/api/admin/exchange-rates/preview?base=KES&target=${encodeURIComponent(tgt)}`).then((r) => r.json()).catch(() => ({}));
    if (p.plans) setPreview(p);
  }, []);

  const load = useCallback(async () => {
    const histQs = historyFilter ? `?target=${encodeURIComponent(historyFilter)}` : "";
    const [o, h] = await Promise.all([
      fetch("/api/admin/exchange-rates").then((r) => r.json()).catch(() => ({})),
      fetch(`/api/admin/exchange-rates/history${histQs}`).then((r) => r.json()).catch(() => ({})),
    ]);
    if (o.baseCurrency) setOverview(o);
    if (h.history) setHistory(h.history);
    await loadPreview(previewTarget);
  }, [historyFilter, loadPreview, previewTarget]);

  useEffect(() => { load(); }, [load]);

  async function toggleAutoSync() {
    if (!overview) return;
    setSyncing(true);
    setStatusMsg(null);
    try {
      const next = !overview.autoSync;
      const r = await fetch("/api/admin/exchange-rates/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoSync: next, runSync: false }),
      });
      const j = await r.json();
      if (r.ok) {
        setStatusMsg(`Automatic conversion ${j.autoSync ? "enabled" : "set to manual-only"}.`);
        await load();
      }
    } finally {
      setSyncing(false);
    }
  }

  async function syncNow() {
    setSyncing(true);
    setStatusMsg(null);
    try {
      const r = await fetch("/api/admin/exchange-rates/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runSync: true }),
      });
      const j = await r.json();
      if (r.ok) {
        const synced = (j.synced || []).filter((x: any) => x.status === "synced").length;
        const skipped = (j.synced || []).filter((x: any) => x.status === "skipped_manual").length;
        setStatusMsg(`Sync complete: ${synced} updated, ${skipped} manual rates preserved.`);
        await load();
      }
    } finally {
      setSyncing(false);
    }
  }

  async function patchRate(id: string, patch: { isActive?: boolean; source?: string }) {
    await fetch(`/api/admin/exchange-rates/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    await load();
  }

  return (
    <div>
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div>
          <h1 className="text-xl font-black">Exchange Rates</h1>
          <p className="text-sm text-sd-muted">Manage KES-based currency conversion, automatic/manual rate controls, and impact previews.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={toggleAutoSync} disabled={syncing} className="px-4 py-2 rounded-full border border-sd-border bg-sd-card text-xs font-bold hover:bg-sd-bg">
            {overview?.autoSync ? "Disable Auto-Sync" : "Enable Auto-Sync"}
          </button>
          <button type="button" onClick={syncNow} disabled={syncing} className="px-4 py-2 rounded-full bg-sd-green text-sd-bg text-xs font-bold disabled:opacity-60">
            {syncing ? "Syncing…" : "Sync Automatic Rates"}
          </button>
        </div>
      </div>

      {statusMsg && <div className="mt-3 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">{statusMsg}</div>}

      {/* 1. Overview (M2) */}
      <section className="mt-6">
        <h2 className="font-bold">1. Exchange Rate Overview</h2>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-sd-card border border-sd-border rounded-xl p-4">
            <div className="text-xs text-sd-muted">Base Currency</div>
            <div className="text-lg font-black">{overview?.baseCurrency || "KES"}</div>
          </div>
          <div className="bg-sd-card border border-sd-border rounded-xl p-4">
            <div className="text-xs text-sd-muted">Supported Currencies</div>
            <div className="text-2xl font-black">{overview?.supportedCurrencies ?? 13}</div>
          </div>
          <div className="bg-sd-card border border-sd-border rounded-xl p-4">
            <div className="text-xs text-sd-muted">Configured Rates</div>
            <div className="text-2xl font-black">{overview?.configuredRates ?? 0}</div>
          </div>
          <div className="bg-sd-card border border-sd-border rounded-xl p-4">
            <div className="text-xs text-sd-muted">Last Update</div>
            <div className="text-xs font-mono mt-1">{overview?.lastUpdate ? new Date(overview.lastUpdate).toLocaleString() : "—"}</div>
          </div>
          <div className={`border rounded-xl p-4 ${overview?.autoSync ? "bg-emerald-500/10 border-emerald-500/20" : "bg-amber-500/10 border-amber-500/20"}`}>
            <div className="text-xs text-sd-muted">Automatic Conversion</div>
            <div className="text-sm font-black mt-1">{overview?.autoSync ? "Enabled" : "Manual Only"}</div>
          </div>
        </div>

        <div className="mt-3 overflow-auto rounded-xl border border-sd-border">
          <table className="w-full text-sm">
            <thead className="bg-sd-bg/50 text-xs text-sd-muted">
              <tr>
                <th className="text-left px-3 py-2">Country</th>
                <th className="text-left px-3 py-2">Currency</th>
                <th className="text-left px-3 py-2">Current Rate</th>
                <th className="text-left px-3 py-2">Source</th>
                <th className="text-left px-3 py-2">Last Updated</th>
                <th className="text-left px-3 py-2">Status</th>
                <th className="text-right px-3 py-2">Controls</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.rates || []).map((r: any) => (
                <tr key={r.id || r.targetCurrency} className="border-t border-sd-border">
                  <td className="px-3 py-2">{r.country || r.targetCurrency}</td>
                  <td className="px-3 py-2 font-mono">{r.targetCurrency} ({r.currencySymbol || r.targetCurrency})</td>
                  <td className="px-3 py-2 font-mono font-bold">1 {r.baseCurrency} = {Number(r.rate).toFixed(4)} {r.targetCurrency}</td>
                  <td className="px-3 py-2 text-xs">
                    <span className={`px-2 py-0.5 rounded-full border ${r.source === "MANUAL" ? "bg-amber-500/15 text-amber-300 border-amber-500/30" : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"}`}>
                      {r.source}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs">{r.retrievedAt ? new Date(r.retrievedAt).toLocaleString() : "—"}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${r.isActive ? "bg-emerald-500 text-white" : "bg-zinc-700 text-white"}`}>
                      {r.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right space-x-2 text-xs">
                    <button
                      type="button"
                      onClick={() => patchRate(r.id, { source: r.source === "MANUAL" ? "AUTOMATIC" : "MANUAL" })}
                      className="text-sd-muted hover:text-white underline"
                    >
                      Set {r.source === "MANUAL" ? "Auto" : "Manual"}
                    </button>
                    <button
                      type="button"
                      onClick={() => patchRate(r.id, { isActive: !r.isActive })}
                      className="text-sd-green hover:underline"
                    >
                      {r.isActive ? "Disable" : "Enable"}
                    </button>
                  </td>
                </tr>
              ))}
              {(!overview?.rates || overview.rates.length === 0) && (
                <tr><td colSpan={7} className="px-3 py-6 text-center text-sd-muted">No rates configured yet. Use Update Exchange Rate below.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Manual Update (M3) */}
      <section className="mt-8">
        <h2 className="font-bold">2. Update Exchange Rates</h2>
        <ExchangeRateForm onSaved={load} />
      </section>

      {/* 2b. Bulk Update (M4) */}
      <section className="mt-8">
        <h2 className="font-bold">Manage Multiple Currencies</h2>
        <BulkExchangeRates onSaved={load} />
      </section>

      {/* 3. Subscription Price Impact Preview (M6) */}
      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold">3. Currency Conversion Preview</h2>
            <p className="text-xs text-sd-muted">Live database subscription plans and active pricing sources.</p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-xs text-sd-muted">Target:</span>
            <select
              value={previewTarget}
              onChange={(e) => {
                setPreviewTarget(e.target.value);
                loadPreview(e.target.value);
              }}
              className="rounded-xl bg-sd-card border border-sd-border px-3 py-1.5 text-sm"
            >
              {CURRENCY_OPTIONS.filter((c) => c !== "KES").map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <Link href="/admin/regional-pricing" className="text-xs text-sd-green underline ml-2">Manage Regional Overrides</Link>
          </div>
        </div>

        <div className="mt-3 bg-sd-card border border-sd-border rounded-xl p-4 overflow-auto">
          {preview?.plans ? (
            <table className="w-full text-sm">
              <thead className="text-xs text-sd-muted">
                <tr>
                  <th className="text-left py-2">Plan</th>
                  <th className="text-right py-2">Base Price</th>
                  <th className="text-right py-2">Localized Price ({preview.target})</th>
                  <th className="text-left py-2 pl-4">Source</th>
                </tr>
              </thead>
              <tbody>
                {preview.plans.map((p: any) => {
                  const badge = sourceBadge(p.source);
                  return (
                    <tr key={p.id || p.name} className="border-t border-sd-border">
                      <td className="py-2 font-bold">{p.name}</td>
                      <td className="text-right py-2 font-mono">{p.basePrice} {p.baseCurrency}</td>
                      <td className="text-right py-2 font-mono font-bold">{p.localizedPrice} {p.targetCurrency}</td>
                      <td className="py-2 pl-4">
                        <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full border ${badge.cls}`}>{badge.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="text-sm text-sd-muted">Select a target currency to preview subscription pricing.</div>
          )}
        </div>
      </section>

      {/* 4. Immutable Exchange Rate History (M7) */}
      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold">4. Exchange Rate History</h2>
            <p className="text-xs text-sd-muted">Immutable audit log of all manual and automatic rate changes.</p>
          </div>
          <select value={historyFilter} onChange={(e) => setHistoryFilter(e.target.value)} className="rounded-xl bg-sd-card border border-sd-border px-3 py-1.5 text-xs">
            <option value="">All currencies</option>
            {CURRENCY_OPTIONS.filter((c) => c !== "KES").map((c) => <option key={c} value={c}>KES → {c}</option>)}
          </select>
        </div>

        <div className="mt-3 overflow-auto rounded-xl border border-sd-border max-h-80">
          <table className="w-full text-xs">
            <thead className="bg-sd-bg/50 text-sd-muted sticky top-0">
              <tr>
                <th className="text-left px-3 py-2">Pair</th>
                <th className="text-left px-3 py-2">Previous → New</th>
                <th className="text-left px-3 py-2">Source</th>
                <th className="text-left px-3 py-2">Admin / System</th>
                <th className="text-left px-3 py-2">Reason</th>
                <th className="text-left px-3 py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h: any) => (
                <tr key={h.id} className="border-t border-sd-border">
                  <td className="px-3 py-2 font-bold">{h.baseCurrency} → {h.targetCurrency}</td>
                  <td className="px-3 py-2 font-mono">
                    {h.previousRate ? `${Number(h.previousRate).toFixed(4)} → ` : "— → "}
                    <span className="text-sd-green font-bold">{Number(h.newRate || h.rate).toFixed(4)}</span>
                  </td>
                  <td className="px-3 py-2">{h.source} ({h.provider || "—"})</td>
                  <td className="px-3 py-2">{h.updatedBy || "system"}</td>
                  <td className="px-3 py-2 text-sd-muted">{h.description || "—"}</td>
                  <td className="px-3 py-2 font-mono">{new Date(h.createdAt).toLocaleString()}</td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-sd-muted">History will appear after the first manual or automatic update.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
