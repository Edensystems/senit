"use client";
import { useEffect, useState } from "react";
import { COUNTRY_CURRENCIES } from "@/lib/country";

export default function RegionalPricingPage() {
  const [regional, setRegional] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [rates, setRates] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);
  const [form, setForm] = useState({ planId: "", countryCode: "NG", currencyCode: "NGN", localizedPrice: "2326", isActive: true });
  const [msg, setMsg] = useState<string | null>(null);
  const [q, setQ] = useState("");

  async function load() {
    const [r1, r2] = await Promise.all([fetch("/api/admin/regional-prices").then((r) => r.json()).catch(() => ({})), fetch("/api/admin/plans").then((r) => r.json()).catch(() => ({}))]);
    if (r1.regional) setRegional(r1.regional);
    if (r1.countries) setCountries(r1.countries);
    if (r1.rates) setRates(r1.rates);
    if (r2.plans) setPlans(r2.plans);
  }
  useEffect(() => { load(); }, []);

  async function save() {
    const r = await fetch("/api/admin/regional-prices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const j = await r.json();
    setMsg(r.ok ? `Saved ${j.regional.countryCode} ${j.regional.localizedPrice}` : j.error);
    if (r.ok) load();
  }
  async function remove(id: string) {
    if (!confirm("Remove override? Will fall back to converted price.")) return;
    const r = await fetch(`/api/admin/regional-prices/${id}`, { method: "DELETE" });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Removed" : j.error);
    if (r.ok) load();
  }
  async function refreshRates() {
    const r = await fetch("/api/admin/exchange-rates/refresh", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Rates refreshed" : j.error);
    load();
  }

  const filtered = regional.filter((r) => !q || r.countryCode.toLowerCase().includes(q.toLowerCase()) || r.currencyCode.toLowerCase().includes(q.toLowerCase()));

  // Build matrix: country -> { Silver, Gold, Platinum }
  const byCountry: Record<string, any> = {};
  for (const r of filtered) {
    const c = r.countryCode;
    if (!byCountry[c]) byCountry[c] = { countryCode: c, currencyCode: r.currencyCode, rates: rates.find((x: any) => x.targetCurrency === r.currencyCode) };
    byCountry[c][r.plan?.name || r.planId] = r;
  }

  return (
    <div>
      <h1 className="text-xl font-black">Regional Pricing</h1>
      <p className="text-sm text-sd-muted">Manual overrides take precedence over converted prices. Leave empty to use exchange-rate conversion.</p>

      <div className="mt-4 bg-sd-card border border-sd-border rounded-2xl p-4 grid md:grid-cols-5 gap-3">
        <select value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm">
          <option value="">Select plan</option>
          {plans.map((p: any) => <option key={p.id} value={p.id}>{p.name} — {p.price} {p.currency}</option>)}
        </select>
        <select value={form.countryCode} onChange={(e) => { const cc = e.target.value; const cfg: any = (COUNTRY_CURRENCIES as any)[cc]; setForm({ ...form, countryCode: cc, currencyCode: cfg?.currency || "KES" }); }} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm">
          {Object.values(COUNTRY_CURRENCIES).map((c: any) => <option key={c.code} value={c.code}>{c.code} — {c.name} ({c.currency})</option>)}
        </select>
        <input value={form.currencyCode} onChange={(e) => setForm({ ...form, currencyCode: e.target.value.toUpperCase() })} placeholder="Currency" className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input value={form.localizedPrice} onChange={(e) => setForm({ ...form, localizedPrice: e.target.value })} placeholder="2326" className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <button onClick={save} className="bg-sd-green text-white font-bold rounded-full py-2 text-sm">Set Price</button>
      </div>

      <div className="mt-4 flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search country/currency" className="flex-1 rounded-xl bg-sd-card border border-sd-border px-3 py-2 text-sm" />
        <button onClick={refreshRates} className="px-4 py-2 rounded-full bg-white/10 border border-white/10 text-sm">Refresh Rates</button>
      </div>

      {msg && <div className="mt-3 text-sm text-emerald-400">{msg}</div>}

      <div className="mt-6 overflow-auto rounded-xl border border-sd-border">
        <table className="w-full text-sm">
          <thead className="bg-sd-bg/50 text-xs text-sd-muted">
            <tr><th className="text-left px-3 py-2">Country</th><th className="text-left px-3 py-2">Currency</th><th className="text-left px-3 py-2">Silver</th><th className="text-left px-3 py-2">Gold</th><th className="text-left px-3 py-2">Platinum</th><th className="text-left px-3 py-2">Source</th><th className="text-left px-3 py-2">Updated</th><th className="text-left px-3 py-2">Active</th><th /></tr>
          </thead>
          <tbody>
            {Object.values(byCountry).map((row: any) => (
              <tr key={row.countryCode} className="border-t border-sd-border">
                <td className="px-3 py-2 font-bold">{row.countryCode}</td>
                <td className="px-3 py-2">{row.currencyCode}</td>
                <td className="px-3 py-2">{row.Silver ? `${row.Silver.localizedPrice} ${row.Silver.currencyCode}` : <span className="text-sd-muted">converted</span>}</td>
                <td className="px-3 py-2">{row.Gold ? `${row.Gold.localizedPrice} ${row.Gold.currencyCode}` : <span className="text-sd-muted">converted</span>}</td>
                <td className="px-3 py-2">{row.Platinum ? `${row.Platinum.localizedPrice} ${row.Platinum.currencyCode}` : <span className="text-sd-muted">converted</span>}</td>
                <td className="px-3 py-2 text-xs">{row.Silver?.pricingSource || row.Gold?.pricingSource || "converted"}</td>
                <td className="px-3 py-2 text-xs text-sd-muted">{row.Silver ? new Date(row.Silver.updatedAt).toLocaleDateString() : "—"}</td>
                <td className="px-3 py-2">{row.Silver ? (row.Silver.isActive ? "✓" : "—") : ""}</td>
                <td className="px-3 py-2 text-right">
                  {row.Silver && <button onClick={() => remove(row.Silver.id)} className="text-xs text-red-400">Remove</button>}
                </td>
              </tr>
            ))}
            {Object.keys(byCountry).length === 0 && <tr><td colSpan={9} className="px-3 py-6 text-center text-sd-muted">No overrides — all countries use converted prices. Set Nigeria Silver 2326 to see manual.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="mt-4 bg-sd-card border border-sd-border rounded-xl p-4 text-xs text-sd-muted">
        <div className="font-bold text-white">Exchange Rates</div>
        <div className="mt-2 space-y-1">
          {rates.slice(0, 5).map((r: any) => <div key={r.id}>{r.baseCurrency}→{r.targetCurrency} {Number(r.rate).toFixed(4)} via {r.provider} • {new Date(r.retrievedAt).toLocaleString()} expires {new Date(r.expiresAt).toLocaleString()}</div>)}
          {rates.length === 0 && <div>No rates cached — will fetch on next pricing request.</div>}
        </div>
      </div>
    </div>
  );
}
