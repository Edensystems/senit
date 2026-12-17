"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type ProviderInfo = {
  provider: "KORA" | "PAYSTACK";
  configured: boolean;
  environment: string;
  publicKeyMasked: string;
  secretKeyMasked: string;
  webhookConfigured: boolean;
  webhookUrl: string;
  callbackUrl?: string;
  supportedCurrencies: string[];
  availableChannels: string[];
  enabledCountries: string[];
};

type CountryConfig = {
  countryCode: string;
  countryName: string;
  currency: string;
  currencySymbol: string;
  koraEnabled: boolean;
  paystackEnabled: boolean;
  defaultProvider: "KORA" | "PAYSTACK" | null;
  koraChannels: string[];
  paystackChannels: string[];
  supportedCurrencies: string[];
  isAvailable: boolean;
  warnings: string[];
  updatedBy: string | null;
  updatedAt: string | null;
};

const ALL_KORA_CHANNELS = ["mobile_money", "bank"];
const ALL_PAYSTACK_CHANNELS = ["card", "bank", "bank_transfer", "ussd", "mobile_money", "qr", "eft", "apple_pay"];

function channelLabel(ch: string) {
  const labels: Record<string, string> = {
    card: "Card",
    bank: "Bank",
    bank_transfer: "Bank Transfer",
    ussd: "USSD",
    mobile_money: "Mobile Money",
    qr: "QR",
    eft: "EFT",
    apple_pay: "Apple Pay",
  };
  return labels[ch] || ch;
}

export default function AdminPaymentSettingsPage() {
  const [providers, setProviders] = useState<{ KORA?: ProviderInfo; PAYSTACK?: ProviderInfo }>({});
  const [countries, setCountries] = useState<CountryConfig[]>([]);
  const [recentPayments, setRecentPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CountryConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [testing, setTesting] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/admin/payment-settings", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed to load payment settings");
      setProviders(j.providers || {});
      setCountries(j.countries || []);
      setRecentPayments(j.recentPayments || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function testConnection(provider: "KORA" | "PAYSTACK") {
    setTesting(provider);
    try {
      const r = await fetch("/api/admin/payment-settings/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const j = await r.json();
      setTestResult((prev) => ({
        ...prev,
        [provider]: { ok: Boolean(j.ok), message: j.message || (j.ok ? "Connected" : "Failed") },
      }));
    } catch (e: any) {
      setTestResult((prev) => ({ ...prev, [provider]: { ok: false, message: e.message } }));
    } finally {
      setTesting(null);
    }
  }

  async function saveCountry(confirmDisableAll = false) {
    if (!editing) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      const r = await fetch(`/api/admin/payment-settings/countries/${editing.countryCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          koraEnabled: editing.koraEnabled,
          paystackEnabled: editing.paystackEnabled,
          defaultProvider: editing.defaultProvider,
          koraChannels: editing.koraChannels,
          paystackChannels: editing.paystackChannels,
          supportedCurrencies: editing.supportedCurrencies,
          confirmDisableAll,
        }),
      });
      const j = await r.json();
      if (r.status === 409 && j.code === "CONFIRM_DISABLE_LAST_GATEWAY") {
        const ok = confirm(
          `${j.error}\n\nSubscription checkout will be unavailable in ${editing.countryName}. Proceed?`
        );
        if (ok) {
          setSaving(false);
          return saveCountry(true);
        }
        return;
      }
      if (!r.ok) throw new Error(j.error || "Failed to save configuration");
      setSaveMsg(`Saved payment settings for ${editing.countryName}.`);
      setEditing(j.config);
      await load();
    } catch (e: any) {
      setSaveMsg(`Error: ${e.message}`);
    } finally {
      setSaving(false);
    }
  }

  function toggleChannel(listKey: "koraChannels" | "paystackChannels", ch: string) {
    if (!editing) return;
    const current = editing[listKey];
    const next = current.includes(ch) ? current.filter((x) => x !== ch) : [...current, ch];
    setEditing({ ...editing, [listKey]: next });
  }

  const filteredCountries = countries.filter(
    (c) =>
      !search.trim() ||
      c.countryName.toLowerCase().includes(search.toLowerCase()) ||
      c.countryCode.toLowerCase().includes(search.toLowerCase()) ||
      c.currency.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black">Payment Settings</h1>
          <p className="text-sm text-sd-muted">
            Manage Kora and Paystack gateways, country-specific availability, payment channels, and recent payment activity.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/payments" className="px-4 py-2 rounded-full bg-sd-card border border-sd-border text-sm font-bold hover:border-emerald-500/40">
            Payment Activity →
          </Link>
          <button onClick={load} className="bg-white text-sd-bg font-bold px-4 py-2 rounded-full text-sm">
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="bg-red-500/15 text-red-300 border border-red-500/20 rounded-xl px-4 py-3 text-sm">{error}</div>}

      {/* Section A & B: Gateway Overview & Provider Configuration */}
      <div className="grid md:grid-cols-2 gap-4">
        {(["KORA", "PAYSTACK"] as const).map((key) => {
          const p = providers[key];
          const tr = testResult[key];
          return (
            <div key={key} className="bg-sd-card border border-sd-border rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold tracking-widest text-sd-muted">PAYMENT GATEWAY</div>
                  <h2 className="text-lg font-black">{key === "KORA" ? "Kora" : "Paystack"}</h2>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    p?.configured ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" : "bg-red-500/20 text-red-300 border border-red-500/30"
                  }`}
                >
                  {p ? `${p.configured ? "Connected" : "Unconfigured"} • ${p.environment.toUpperCase()}` : "Loading…"}
                </span>
              </div>

              {p && (
                <div className="text-xs space-y-1.5 text-sd-muted">
                  <div className="flex justify-between">
                    <span>Public Key:</span>
                    <span className="font-mono text-white">{p.publicKeyMasked}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Secret Key:</span>
                    <span className="font-mono text-white">{p.secretKeyMasked}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Webhook Secret:</span>
                    <span className={p.webhookConfigured ? "text-emerald-400 font-semibold" : "text-amber-300"}>
                      {p.webhookConfigured ? "Configured" : "Not configured / mock"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Webhook URL:</span>
                    <span className="font-mono text-[11px] text-white truncate">{p.webhookUrl}</span>
                  </div>
                  {p.callbackUrl && (
                    <div className="flex justify-between gap-2">
                      <span>Callback URL:</span>
                      <span className="font-mono text-[11px] text-white truncate">{p.callbackUrl}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span>Supported Currencies:</span>
                    <span className="font-mono text-white text-right">{p.supportedCurrencies.join(", ")}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Enabled Countries ({p.enabledCountries.length}):</span>
                    <span className="font-mono text-white text-right">{p.enabledCountries.join(", ") || "None"}</span>
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-sd-border">
                <span className="text-[11px] text-sd-muted">Secrets are stored only in server environment variables.</span>
                <button
                  onClick={() => testConnection(key)}
                  disabled={testing === key}
                  className="px-3 py-1.5 rounded-full bg-sd-green text-sd-bg font-bold text-xs disabled:opacity-60"
                >
                  {testing === key ? "Testing…" : "Test Connection"}
                </button>
              </div>
              {tr && (
                <div className={`text-xs rounded-xl px-3 py-2 ${tr.ok ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}>
                  {tr.message}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Section C: Country Payment Methods */}
      <div className="bg-sd-card border border-sd-border rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black">Country Payment Methods</h2>
            <p className="text-xs text-sd-muted">
              Configure Kora and Paystack availability, default gateway, and payment channels independently per country.
            </p>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search country, ISO code, or currency…"
            className="w-full md:w-72 rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm"
          />
        </div>

        {loading ? (
          <div className="text-sm text-sd-muted">Loading countries…</div>
        ) : (
          <div className="overflow-auto rounded-xl border border-sd-border">
            <table className="w-full text-sm">
              <thead className="bg-sd-bg/60 text-xs text-sd-muted">
                <tr>
                  <th className="text-left px-3 py-2">Country</th>
                  <th className="text-left px-3 py-2">Kora</th>
                  <th className="text-left px-3 py-2">Paystack</th>
                  <th className="text-left px-3 py-2">Default</th>
                  <th className="text-left px-3 py-2">Channels</th>
                  <th className="text-left px-3 py-2">Currencies</th>
                  <th className="text-left px-3 py-2">Updated</th>
                  <th className="text-right px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCountries.map((c) => (
                  <tr key={c.countryCode} className="border-t border-sd-border">
                    <td className="px-3 py-2.5">
                      <div className="font-bold">
                        {c.countryName} <span className="text-xs text-sd-muted font-mono">({c.countryCode})</span>
                      </div>
                      {c.warnings.length > 0 && (
                        <div className="text-[11px] text-amber-300 mt-0.5">{c.warnings[0]}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${c.koraEnabled ? "bg-emerald-500/20 text-emerald-300" : "bg-zinc-700 text-zinc-300"}`}>
                        {c.koraEnabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${c.paystackEnabled ? "bg-emerald-500/20 text-emerald-300" : "bg-zinc-700 text-zinc-300"}`}>
                        {c.paystackEnabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">{c.defaultProvider || "—"}</td>
                    <td className="px-3 py-2.5 text-xs">
                      {c.koraEnabled && <div>Kora: {c.koraChannels.map(channelLabel).join(", ") || "None"}</div>}
                      {c.paystackEnabled && <div>Paystack: {c.paystackChannels.map(channelLabel).join(", ") || "None"}</div>}
                      {!c.koraEnabled && !c.paystackEnabled && <span className="text-sd-muted">Checkout unavailable</span>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">{c.supportedCurrencies.join(", ")}</td>
                    <td className="px-3 py-2.5 text-xs text-sd-muted">
                      {c.updatedAt ? new Date(c.updatedAt).toLocaleDateString() : "Default"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        onClick={() => {
                          setEditing({ ...c });
                          setSaveMsg(null);
                        }}
                        className="px-3 py-1 rounded-full bg-white text-sd-bg font-bold text-xs"
                      >
                        Configure
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section D: Recent Payment Activity */}
      <div className="bg-sd-card border border-sd-border rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black">Recent Payment Activity</h2>
          <Link href="/admin/payments" className="text-xs text-emerald-400 hover:underline font-bold">
            View all & filter →
          </Link>
        </div>
        {recentPayments.length === 0 ? (
          <div className="text-xs text-sd-muted">No recent payments recorded yet.</div>
        ) : (
          <div className="space-y-2">
            {recentPayments.slice(0, 5).map((p) => (
              <div key={p.id} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono font-bold">{p.reference}</span> •{" "}
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">{p.provider || "KORA"}</span> •{" "}
                  {p.user?.email} • {p.plan?.name}
                </div>
                <div className="font-mono">
                  {p.amount} {p.currency} ({p.countryCode || "—"}) • <span className="font-bold">{p.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Per-Country Editor & Customer Preview Modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-sd-card border border-sd-border rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-auto p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <div className="text-xs font-bold tracking-widest text-emerald-400">COUNTRY PAYMENT CONFIGURATION</div>
                <h3 className="text-lg font-black">
                  {editing.countryName} ({editing.countryCode}) — {editing.currency}
                </h3>
              </div>
              <button onClick={() => setEditing(null)} className="text-sd-muted hover:text-white">
                ✕
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between rounded-xl bg-sd-bg border border-sd-border p-3 cursor-pointer">
                <div>
                  <div className="font-bold text-sm">Kora</div>
                  <div className="text-xs text-sd-muted">Enable Kora in {editing.countryName}</div>
                </div>
                <input
                  type="checkbox"
                  checked={editing.koraEnabled}
                  onChange={(e) => setEditing({ ...editing, koraEnabled: e.target.checked })}
                />
              </label>

              <label className="flex items-center justify-between rounded-xl bg-sd-bg border border-sd-border p-3 cursor-pointer">
                <div>
                  <div className="font-bold text-sm">Paystack</div>
                  <div className="text-xs text-sd-muted">Enable Paystack in {editing.countryName}</div>
                </div>
                <input
                  type="checkbox"
                  checked={editing.paystackEnabled}
                  onChange={(e) => setEditing({ ...editing, paystackEnabled: e.target.checked })}
                />
              </label>
            </div>

            <div>
              <label className="text-xs font-bold text-sd-muted">Default Payment Gateway</label>
              <select
                value={editing.defaultProvider || ""}
                onChange={(e) => setEditing({ ...editing, defaultProvider: (e.target.value || null) as any })}
                className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm"
              >
                <option value="">Auto</option>
                {editing.koraEnabled && <option value="KORA">Kora</option>}
                {editing.paystackEnabled && <option value="PAYSTACK">Paystack</option>}
              </select>
            </div>

            {editing.koraEnabled && (
              <div>
                <div className="text-xs font-bold text-sd-muted mb-1.5">Kora Channels</div>
                <div className="flex flex-wrap gap-2">
                  {ALL_KORA_CHANNELS.map((ch) => (
                    <label key={ch} className="flex items-center gap-1.5 text-xs bg-sd-bg border border-sd-border px-3 py-1.5 rounded-full cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editing.koraChannels.includes(ch)}
                        onChange={() => toggleChannel("koraChannels", ch)}
                      />
                      {channelLabel(ch)}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {editing.paystackEnabled && (
              <div>
                <div className="text-xs font-bold text-sd-muted mb-1.5">Paystack Channels</div>
                <div className="flex flex-wrap gap-2">
                  {ALL_PAYSTACK_CHANNELS.map((ch) => (
                    <label key={ch} className="flex items-center gap-1.5 text-xs bg-sd-bg border border-sd-border px-3 py-1.5 rounded-full cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editing.paystackChannels.includes(ch)}
                        onChange={() => toggleChannel("paystackChannels", ch)}
                      />
                      {channelLabel(ch)}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {!editing.koraEnabled && !editing.paystackEnabled && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 p-3 text-xs">
                Warning: All payment gateways are disabled. Subscription checkout will be unavailable for customers in {editing.countryName}.
              </div>
            )}

            {/* Customer Checkout Preview */}
            <div className="rounded-xl bg-sd-bg border border-sd-border p-4 space-y-2">
              <div className="text-xs font-bold tracking-widest text-emerald-400">CUSTOMER CHECKOUT PREVIEW ({editing.countryCode})</div>
              {!editing.koraEnabled && !editing.paystackEnabled ? (
                <div className="text-xs text-amber-300">Payments are currently unavailable in {editing.countryName}.</div>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {editing.paystackEnabled && (
                    <div className="flex justify-between items-center rounded-lg bg-sd-card border border-sd-border px-3 py-2">
                      <div>
                        <span className="font-bold">Paystack</span>
                        {editing.defaultProvider === "PAYSTACK" && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Default</span>}
                        <div className="text-sd-muted">{editing.paystackChannels.map(channelLabel).join(" • ") || "No channels selected"}</div>
                      </div>
                      <span className="text-sd-muted">Hosted Checkout</span>
                    </div>
                  )}
                  {editing.koraEnabled && (
                    <div className="flex justify-between items-center rounded-lg bg-sd-card border border-sd-border px-3 py-2">
                      <div>
                        <span className="font-bold">Kora</span>
                        {editing.defaultProvider === "KORA" && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Default</span>}
                        <div className="text-sd-muted">{editing.koraChannels.map(channelLabel).join(" • ") || "No channels selected"}</div>
                      </div>
                      <span className="text-sd-muted">Kora Checkout</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {saveMsg && (
              <div className={`text-xs rounded-xl px-3 py-2 ${saveMsg.startsWith("Error") ? "bg-red-500/15 text-red-300" : "bg-emerald-500/15 text-emerald-300"}`}>
                {saveMsg}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditing(null)} className="px-4 py-2 rounded-full border border-sd-border text-sm">
                Close
              </button>
              <button
                onClick={() => saveCountry(false)}
                disabled={saving}
                className="px-5 py-2 rounded-full bg-sd-green hover:bg-sd-greenHover text-white font-bold text-sm disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save & Publish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
