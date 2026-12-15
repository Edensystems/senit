"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

function ExchangeRateForm({ onSaved }: { onSaved: () => void }) {
  const [base, setBase] = useState("KES");
  const [target, setTarget] = useState("NGN");
  const [rate, setRate] = useState("11.63");
  const [effectiveAt, setEffectiveAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("Updated regional conversion rate.");
  const [isActive, setIsActive] = useState(true);
  const [preview, setPreview] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function doPreview() {
    const r = await fetch(`/api/admin/exchange-rates/preview?base=${base}&target=${target}&rate=${rate}`).then((x) => x.json()).catch(() => ({}));
    if (r.plans) setPreview(r);
    else setErr(r.error || "Preview failed");
  }
  async function save() {
    setErr(null);
    const r = Number(rate);
    if (!base || !target || base === target) { setErr("Base and target must differ"); return; }
    if (!isFinite(r) || r <= 0) { setErr("Rate must be positive decimal"); return; }
    if (!confirm(`Save ${base}→${target} = ${r} effective ${effectiveAt}? Silver KES200 → ${ (200 * r).toFixed(2)} ${target}, Gold 700 → ${(700 * r).toFixed(2)}, Platinum 2000 → ${(2000 * r).toFixed(2)}`)) return;
    setSaving(true);
    const res = await fetch("/api/admin/exchange-rates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ baseCurrency: base, targetCurrency: target, rate: String(r), effectiveAt, description, isActive }) });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) { setErr(j.error || "Save failed"); return; }
    setPreview(null);
    onSaved();
  }

  return (
    <div id="update" className="mt-3 bg-sd-card border border-sd-border rounded-2xl p-4">
      <div className="grid md:grid-cols-3 gap-3">
        <label className="text-sm">Base currency<select value={base} onChange={(e) => setBase(e.target.value.toUpperCase())} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2"><option>KES</option><option>USD</option><option>EUR</option></select></label>
        <label className="text-sm">Target currency<select value={target} onChange={(e) => setTarget(e.target.value.toUpperCase())} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2"><option>NGN</option><option>GHS</option><option>ZAR</option><option>TZS</option><option>USD</option><option>XAF</option><option>XOF</option><option>UGX</option></select></label>
        <label className="text-sm">Exchange rate<input value={rate} onChange={(e) => setRate(e.target.value)} placeholder="11.63" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2" /></label>
      </div>
      <div className="grid md:grid-cols-3 gap-3 mt-3">
        <label className="text-sm">Effective date<input type="date" value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2" /></label>
        <label className="text-sm flex items-center gap-2 mt-6"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active</label>
        <label className="text-sm">Description<input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Reason" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2" /></label>
      </div>
      {err && <div className="mt-3 text-sm text-red-400">{err}</div>}
      <div className="mt-4 flex gap-2">
        <button onClick={doPreview} className="px-4 py-2 rounded-full bg-white/10 border border-white/10 text-sm">Preview Conversion</button>
        <button onClick={save} disabled={saving} className="px-6 py-2 rounded-full bg-sd-green text-white font-bold text-sm disabled:opacity-60">Save Exchange Rate</button>
        <button onClick={() => setPreview(null)} className="px-4 py-2 rounded-full bg-transparent text-sm text-sd-muted">Cancel</button>
      </div>
      {preview?.plans && (
        <div className="mt-4 overflow-auto rounded-xl border border-sd-border">
          <table className="w-full text-sm"><thead className="text-xs text-sd-muted"><tr><th className="text-left px-3 py-2">Plan</th><th className="text-right px-3 py-2">Base</th><th className="text-right px-3 py-2">Localized</th></tr></thead><tbody>
            {preview.plans.map((p: any) => <tr key={p.name} className="border-t border-sd-border"><td className="px-3 py-2">{p.name}</td><td className="text-right px-3 py-2">{p.basePrice} KES</td><td className="text-right px-3 py-2 font-mono">{p.localizedPrice} {target}</td></tr>)}
          </tbody></table>
          <div className="p-3 text-xs text-amber-300 bg-amber-500/10 border-t border-amber-500/20">Warning: This will change displayed subscription prices for {target} where no manual override exists.</div>
        </div>
      )}
    </div>
  );
}

function BulkExchangeRates({ onSaved }: { onSaved: () => void }) {
  return <div id="bulk" className="mt-3 text-sm text-sd-muted">Bulk: POST /api/admin/exchange-rates/bulk-update with [{`{base:"KES",target:"NGN",rate:"11.63"}`} ] — full table pending. Use single Update form above.</div>;
}

function BulkExchangeRates({ onSaved }: { onSaved: () => void }) {
  return <div id="bulk" className="mt-3 text-sm text-sd-muted">Bulk: POST /api/admin/exchange-rates/bulk-update — full table next iteration.</div>;
}

export default function ExchangeRatesDashboard() {
  const [overview, setOverview] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [preview, setPreview] = useState<any>(null);

  async function load() {
    const [o, h] = await Promise.all([
      fetch("/api/admin/exchange-rates").then((r) => r.json()).catch(() => ({})),
      fetch("/api/admin/exchange-rates/history").then((r) => r.json()).catch(() => ({})),
    ]);
    if (o.baseCurrency) setOverview(o);
    if (h.history) setHistory(h.history);
    // preview for NGN
    const p = await fetch("/api/admin/exchange-rates/preview?target=NGN").then((r) => r.json()).catch(() => ({}));
    if (p.plans) setPreview(p);
  }
  useEffect(() => { load(); }, []);

  return (
    <div>
      <h1 className="text-xl font-black">Exchange Rates</h1>
      <p className="text-sm text-sd-muted">Manage KES-based conversion for regional pricing.</p>

      {/* 1. Overview */}
      <section className="mt-6">
        <h2 className="font-bold">1. Exchange Rate Overview</h2>
        <div className="mt-3 grid md:grid-cols-5 gap-3">
          <div className="bg-sd-card border border-sd-border rounded-xl p-4"><div className="text-xs text-sd-muted">Base Currency</div><div className="text-lg font-black">{overview?.baseCurrency || "KES"}</div></div>
          <div className="bg-sd-card border border-sd-border rounded-xl p-4"><div className="text-xs text-sd-muted">Supported Currencies</div><div className="text-2xl font-black">{overview?.supportedCurrencies ?? 8}</div></div>
          <div className="bg-sd-card border border-sd-border rounded-xl p-4"><div className="text-xs text-sd-muted">Configured Rates</div><div className="text-2xl font-black">{overview?.configuredRates ?? overview?.rates?.length ?? 0}</div></div>
          <div className="bg-sd-card border border-sd-border rounded-xl p-4"><div className="text-xs text-sd-muted">Last Update</div><div className="text-xs font-mono">{overview?.lastUpdate ? new Date(overview.lastUpdate).toLocaleString() : "—"}</div></div>
          <div className={`border rounded-xl p-4 ${overview?.autoSync ? "bg-emerald-500/10 border-emerald-500/20" : "bg-amber-500/10 border-amber-500/20"}`}><div className="text-xs text-sd-muted">Automatic Conversion</div><div className="text-sm font-black">{overview?.autoSync ? "Enabled" : "Manual"}</div></div>
        </div>
        <div className="mt-3 overflow-auto rounded-xl border border-sd-border">
          <table className="w-full text-sm">
            <thead className="bg-sd-bg/50 text-xs text-sd-muted"><tr><th className="text-left px-3 py-2">Currency</th><th className="text-left px-3 py-2">Rate (KES→)</th><th className="text-left px-3 py-2">Source</th><th className="text-left px-3 py-2">Updated</th><th className="text-left px-3 py-2">Status</th></tr></thead>
            <tbody>
              {(overview?.rates || []).map((r: any) => (
                <tr key={r.targetCurrency} className="border-t border-sd-border">
                  <td className="px-3 py-2 font-mono">{r.targetCurrency} {r.currencySymbol || ""}</td>
                  <td className="px-3 py-2">{Number(r.rate).toFixed(4)}</td>
                  <td className="px-3 py-2 text-xs">{r.source || r.provider}</td>
                  <td className="px-3 py-2 text-xs">{r.retrievedAt ? new Date(r.retrievedAt).toLocaleString() : "—"}</td>
                  <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-xs font-bold ${r.isActive === false ? "bg-zinc-700 text-white" : "bg-emerald-500 text-white"}`}>{r.isActive === false ? "Inactive" : "Active"}</span></td>
                </tr>
              ))}
              {(!overview?.rates || overview.rates.length === 0) && <tr><td colSpan={5} className="px-3 py-6 text-center text-sd-muted">No rates configured. Use Update form below.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Update */}
      <section id="update" className="mt-8">
        <h2 className="font-bold">2. Update Exchange Rates</h2>
        <ExchangeRateForm onSaved={load} />
        <p className="text-xs text-sd-muted mt-3">Or <a href="#bulk" className="text-sd-green underline">Manage Multiple Currencies</a> (M4) for bulk.</p>
      </section>

      {/* 2b. Bulk */}
      <section id="bulk" className="mt-8">
        <h2 className="font-bold">Manage Multiple Currencies</h2>
        <BulkExchangeRates onSaved={load} />
      </section>

      {/* 3. Preview */}
      <section className="mt-8">
        <h2 className="font-bold">3. Currency Conversion Preview</h2>
        <div className="mt-3 bg-sd-card border border-sd-border rounded-xl p-4">
          {preview?.plans ? (
            <table className="w-full text-sm">
              <thead className="text-xs text-sd-muted"><tr><th className="text-left py-1">Plan</th><th className="text-right py-1">Base (KES)</th><th className="text-right py-1">Localized ({preview.target || "NGN"})</th></tr></thead>
              <tbody>
                {preview.plans.map((p: any) => <tr key={p.name} className="border-t border-sd-border"><td className="py-2 font-bold">{p.name}</td><td className="text-right py-2">{p.basePrice}</td><td className="text-right py-2 font-mono">{p.localizedPrice} {p.source === "manual" ? "(manual)" : p.source === "converted" ? "(auto)" : ""}</td></tr>)}
              </tbody>
            </table>
          ) : <div className="text-sm text-sd-muted">Preview will appear after you select a target currency.</div>}
        </div>
      </section>

      {/* 4. History */}
      <section className="mt-8">
        <h2 className="font-bold">4. Exchange Rate History</h2>
        <div className="mt-3 space-y-2 max-h-64 overflow-auto">
          {history.length === 0 ? <div className="text-sm text-sd-muted">History will appear after first manual/automatic update.</div> : history.slice(0, 10).map((h: any) => (
            <div key={h.id} className="rounded-xl bg-sd-card border border-sd-border px-4 py-3 text-xs flex justify-between gap-2">
              <span>{h.baseCurrency}→{h.targetCurrency} {h.rate} ({h.source})</span>
              <span className="text-sd-muted">{new Date(h.createdAt || h.retrievedAt).toLocaleString()} by {h.updatedBy || "system"}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
