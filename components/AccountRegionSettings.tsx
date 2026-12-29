"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useRegional } from "@/lib/geo/regional-context";
import { getAllRegionalConfigs, getRegionalConfig } from "@/lib/geo/country-config";

export default function AccountRegionSettings({
  savedCountry,
  savedCurrency,
  savedTimezone,
  savedSource,
}: {
  savedCountry?: string | null;
  savedCurrency?: string | null;
  savedTimezone?: string | null;
  savedSource?: string | null;
}) {
  const router = useRouter();
  const { countryCode, regional, updateCountry } = useRegional();
  const [selected, setSelected] = useState(savedCountry || countryCode);
  const [selectedTimezone, setSelectedTimezone] = useState(savedTimezone || regional.timezone);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const countries = getAllRegionalConfigs(true);
  const preview = getRegionalConfig(selected) || regional;
  const timezoneOptions = Array.from(new Set([
    preview.timezone,
    selectedTimezone,
    "Africa/Nairobi",
    "Africa/Lagos",
    "Africa/Kampala",
    "Africa/Dar_es_Salaam",
    "Africa/Johannesburg",
    "Europe/London",
    "America/New_York",
  ])).sort();

  async function save() {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/user/region", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode: preview.countryCode,
          currency: preview.currency,
          timezone: selectedTimezone,
        }),
      });
      if (!res.ok) throw new Error("Failed to save regional settings");
      updateCountry(preview.countryCode);
      setStatus("Regional preferences saved.");
      router.refresh();
    } catch (e: any) {
      setStatus(e?.message || "Failed to update");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-6 bg-sd-card border border-sd-border rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold">Regional Preferences</h2>
          <p className="text-xs text-sd-muted">
            Customize your country, currency display, and timezone. Source: {savedSource || "auto"}.
          </p>
        </div>
        <span className="text-xs bg-white/5 border border-sd-border px-2.5 py-1 rounded-full text-sd-muted">
          {preview.currency} · {preview.timezone}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[220px]">
          <label className="text-xs font-semibold text-sd-muted">Country</label>
          <select
            value={selected}
            onChange={(e) => {
              const code = e.target.value;
              setSelected(code);
              setSelectedTimezone(getRegionalConfig(code)?.timezone || regional.timezone);
            }}
            className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2.5 text-sm"
          >
            {countries.map((c) => (
              <option key={c.countryCode} value={c.countryCode}>
                {c.country} ({c.countryCode}) — {c.currency} ({c.dialingCode})
                {!c.isPaymentSupported ? " [Payments unavailable]" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[220px]">
          <label className="text-xs font-semibold text-sd-muted">Timezone</label>
          <select
            value={selectedTimezone}
            onChange={(e) => setSelectedTimezone(e.target.value)}
            className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2.5 text-sm"
          >
            {timezoneOptions.map((timezone) => <option key={timezone} value={timezone}>{timezone}</option>)}
          </select>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="bg-sd-green hover:bg-sd-greenHover text-sd-bg font-bold px-5 py-2.5 rounded-full text-sm disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save Region"}
        </button>
      </div>

      <div className="mt-3 text-xs text-sd-muted">
        Active currency: <span className="text-white font-semibold">{savedCurrency || preview.currency}</span> · Timezone:{" "}
        <span className="text-white font-semibold">{savedTimezone || preview.timezone}</span> · Payment methods:{" "}
        <span className="text-white font-semibold">{preview.paymentMethods.length ? preview.paymentMethods.join(", ") : "Not supported in this region"}</span>
      </div>
      {status && <div className="mt-2 text-xs text-emerald-400">{status}</div>}
    </div>
  );
}
