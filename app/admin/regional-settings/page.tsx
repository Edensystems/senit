"use client";
import { useEffect, useState } from "react";
import { COUNTRY_CURRENCIES } from "@/lib/country";

export default function RegionalSettingsPage() {
  const [countries, setCountries] = useState<any[]>([]);
  const [rates, setRates] = useState<any[]>([]);
  const [customerCountries, setCustomerCountries] = useState<any[]>([]);
  const [customerCurrencies, setCustomerCurrencies] = useState<any[]>([]);
  const [paymentStats, setPaymentStats] = useState<any[]>([]);
  const [refreshingRates, setRefreshingRates] = useState(false);
  const [q, setQ] = useState("");

  async function load() {
    const [c] = await Promise.all([
      fetch("/api/admin/regional-prices").then((r) => r.json()).catch(() => ({})),
    ]);
    if (c.countries) setCountries(c.countries);
    else {
      const r = await fetch("/api/admin/country-currencies").then((r) => r.json()).catch(() => ({}));
      if (r.countries) setCountries(r.countries);
    }
    if (c.rates) setRates(c.rates);
    if (c.customerCountries) setCustomerCountries(c.customerCountries);
    if (c.customerCurrencies) setCustomerCurrencies(c.customerCurrencies);
    if (c.paymentStats) setPaymentStats(c.paymentStats);
  }
  useEffect(() => { load(); }, []);

  async function refreshRates() {
    setRefreshingRates(true);
    try {
      await fetch("/api/admin/exchange-rates/refresh", { method: "POST" });
      await load();
    } finally {
      setRefreshingRates(false);
    }
  }

  async function toggle(code: string, enabled: boolean) {
    await fetch(`/api/admin/country-currencies/${code}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isEnabled: enabled }) });
    load();
  }

  const filtered = countries.filter((c) => !q || c.countryCode.toLowerCase().includes(q.toLowerCase()) || c.currencyCode.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <h1 className="text-xl font-black">Regional Settings</h1>
      <p className="text-sm text-sd-muted">Manage supported countries, currencies, Kora channels, fallback and stats — privacy-conscious (no raw IPs).</p>

      <div className="mt-4 grid md:grid-cols-4 gap-3">
        <div className="bg-sd-card border border-sd-border rounded-xl p-4"><div className="text-xs text-sd-muted">Supported Countries</div><div className="text-2xl font-black">{countries.filter((c: any) => c.isEnabled).length} / {countries.length}</div></div>
        <div className="bg-sd-card border border-sd-border rounded-xl p-4"><div className="text-xs text-sd-muted">Currencies</div><div className="text-sm font-mono">{[...new Set(countries.map((c: any) => c.currencyCode))].join(", ")}</div></div>
        <div className="bg-sd-card border border-sd-border rounded-xl p-4"><div className="text-xs text-sd-muted">Kora Channels</div><div className="text-xs">{Object.values(COUNTRY_CURRENCIES).map((c: any) => `${c.code}:${c.koraChannels?.join("/")}`).join(" • ")}</div></div>
        <div className="bg-sd-card border border-sd-border rounded-xl p-4"><div className="text-xs text-sd-muted">Fallback Currency</div><div className="text-lg font-black">KES</div><div className="text-xs text-sd-muted">Platform default</div></div>
      </div>

      <div className="mt-6 flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search country/currency" className="flex-1 rounded-xl bg-sd-card border border-sd-border px-3 py-2 text-sm" />
        <a href="/admin/regional-pricing" className="px-4 py-2 rounded-full bg-sd-green text-white text-sm font-bold">Regional Pricing</a>
      </div>

      <div className="mt-4 overflow-auto rounded-xl border border-sd-border">
        <table className="w-full text-sm">
          <thead className="bg-sd-bg/50 text-xs text-sd-muted"><tr><th className="text-left px-3 py-2">Country</th><th className="text-left px-3 py-2">Currency</th><th className="text-left px-3 py-2">Symbol</th><th className="text-left px-3 py-2">Kora</th><th className="text-left px-3 py-2">Enabled</th></tr></thead>
          <tbody>
            {filtered.map((c: any) => (
              <tr key={c.countryCode} className="border-t border-sd-border">
                <td className="px-3 py-2 font-bold">{c.countryCode} — {c.countryName}</td>
                <td className="px-3 py-2">{c.currencyCode}</td>
                <td className="px-3 py-2">{c.currencySymbol}</td>
                <td className="px-3 py-2 text-xs">{(COUNTRY_CURRENCIES as any)[c.countryCode]?.koraChannels?.join(", ") || "—"}</td>
                <td className="px-3 py-2"><label className="flex items-center gap-2"><input type="checkbox" checked={!!c.isEnabled} onChange={(e) => toggle(c.countryCode, e.target.checked)} /> {c.isEnabled ? "Active" : "Disabled"}</label></td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-sd-muted">No countries match.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="mt-6 grid md:grid-cols-3 gap-4">
        <div className="bg-sd-card border border-sd-border rounded-xl p-4">
          <div className="font-bold text-sm">Detected Customer Countries</div>
          <div className="mt-2 space-y-1 text-xs">
            {customerCountries.length === 0 ? <div className="text-sd-muted">No customer data yet.</div> : customerCountries.map((c: any, i: number) => (
              <div key={i} className="flex justify-between"><span>{c.countryCode}</span><span className="font-mono font-bold">{c.count}</span></div>
            ))}
          </div>
        </div>
        <div className="bg-sd-card border border-sd-border rounded-xl p-4">
          <div className="font-bold text-sm">Customer Currency Preferences</div>
          <div className="mt-2 space-y-1 text-xs">
            {customerCurrencies.length === 0 ? <div className="text-sd-muted">No currency data yet.</div> : customerCurrencies.map((c: any, i: number) => (
              <div key={i} className="flex justify-between"><span>{c.currency}</span><span className="font-mono font-bold">{c.count}</span></div>
            ))}
          </div>
        </div>
        <div className="bg-sd-card border border-sd-border rounded-xl p-4">
          <div className="flex justify-between items-center">
            <div className="font-bold text-sm">Exchange-Rate Status</div>
            <button onClick={refreshRates} disabled={refreshingRates} className="text-xs px-2.5 py-1 rounded-full bg-sd-green text-sd-bg font-bold disabled:opacity-60">
              {refreshingRates ? "Refreshing…" : "Refresh"}
            </button>
          </div>
          <div className="mt-2 space-y-1 text-xs max-h-32 overflow-auto">
            {rates.length === 0 ? <div className="text-sd-muted">No cached rates.</div> : rates.slice(0, 6).map((r: any) => (
              <div key={r.id} className="flex justify-between"><span>{r.baseCurrency}→{r.targetCurrency}</span><span className="font-mono">{Number(r.rate).toFixed(4)} ({r.provider})</span></div>
            ))}
          </div>
        </div>
      </div>

      {paymentStats.length > 0 && (
        <div className="mt-4 bg-sd-card border border-sd-border rounded-xl p-4">
          <div className="font-bold text-sm">Regional Payment Statistics (Successful)</div>
          <div className="mt-2 grid sm:grid-cols-3 gap-2 text-xs">
            {paymentStats.map((p: any, i: number) => (
              <div key={i} className="rounded-lg bg-sd-bg border border-sd-border px-3 py-2 flex justify-between">
                <span>{p.countryCode} ({p.currency})</span>
                <span className="font-mono font-bold">{p.count} tx · {p.totalAmount} {p.currency}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 bg-sd-card border border-sd-border rounded-xl p-4 text-xs text-sd-muted">
        <div className="font-bold text-white">Privacy</div>
        <div>Geolocation uses `x-vercel-ip-country`/`sd_country` cookie only — raw IPs never shown. Detection source (`preference|ip|profile|locale|default`) is logged, not IP.</div>
      </div>
    </div>
  );
}
