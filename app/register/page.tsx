"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { parseApiResponse } from "@/lib/api-client";
import { useRegional } from "@/lib/geo/regional-context";
import { getAllRegionalConfigs, getRegionalConfig } from "@/lib/geo/country-config";
import { SITE_NAME } from "@/lib/site-config";
import { LEGAL_CONFIG } from "@/lib/legal-config";

export default function RegisterPage() {
  const router = useRouter();
  const { regional, countryCode, updateCountry, isInitialized } = useRegional();
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phoneNumber: "", password: "" });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState(countryCode);
  const [touchedCountry, setTouchedCountry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!touchedCountry && countryCode) {
      setSelectedCountry(countryCode);
    }
  }, [countryCode, touchedCountry]);

  const selectedConfig = getRegionalConfig(selectedCountry) || regional;
  const allCountries = getAllRegionalConfigs(true);

  function upd(k: string, v: string) { setForm((s) => ({ ...s, [k]: v })); }

  function handleCountryChange(code: string) {
    setTouchedCountry(true);
    setSelectedCountry(code);
    updateCountry(code);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (!acceptedTerms) {
      setError("You must read and agree to the Terms and Conditions before creating an account.");
      return;
    }
    setLoading(true);
    try {
      const payload = {
        ...form,
        countryCode: selectedConfig.countryCode,
        currency: selectedConfig.currency,
        timezone: selectedConfig.timezone,
        acceptTerms: true,
        termsVersion: LEGAL_CONFIG.termsVersion,
      };
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const { ok, error: msg } = await parseApiResponse(res);
      if (!ok) throw new Error(msg || "Registration failed");
      router.push("/login?registered=1");
    } catch (err: any) {
      const m = err?.message || "Registration failed. Please try again.";
      if (m.includes("<!DOCTYPE") || m.includes("<html")) setError("Server error. Please try again in a moment.");
      else setError(m);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-10">
      <h1 className="text-2xl font-black">Create account</h1>
      <p className="text-sm text-sd-muted mt-1">
        Join {SITE_NAME} for VIP predictions.{" "}
        {isInitialized && (
          <span className="text-white/60">
            Region: {selectedConfig.country} ({selectedConfig.dialingCode} · {selectedConfig.currency})
          </span>
        )}
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4 bg-sd-card border border-sd-border rounded-2xl p-6">
        {error && <div className="bg-red-500/15 text-red-400 text-sm p-3 rounded-xl border border-red-500/20">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-semibold">First name</label>
            <input value={form.firstName} onChange={(e) => upd("firstName", e.target.value)} required disabled={loading} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm outline-none focus:border-sd-green disabled:opacity-60" />
          </div>
          <div>
            <label className="text-sm font-semibold">Last name</label>
            <input value={form.lastName} onChange={(e) => upd("lastName", e.target.value)} required disabled={loading} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm outline-none focus:border-sd-green disabled:opacity-60" />
          </div>
        </div>
        <div>
          <label className="text-sm font-semibold">Email</label>
          <input type="email" value={form.email} onChange={(e) => upd("email", e.target.value)} required disabled={loading} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm outline-none focus:border-sd-green disabled:opacity-60" />
        </div>
        <div>
          <label className="text-sm font-semibold">Country</label>
          <select value={selectedCountry} onChange={(e) => handleCountryChange(e.target.value)} disabled={loading} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm">
            {allCountries.map((c) => (
              <option key={c.countryCode} value={c.countryCode}>
                {c.country} ({c.countryCode}) — {c.currency} ({c.dialingCode})
              </option>
            ))}
          </select>
          <p className="text-xs text-sd-muted mt-1">
            Currency: {selectedConfig.currency} · Timezone: {selectedConfig.timezone}
          </p>
        </div>
        <div>
          <label className="text-sm font-semibold">Phone ({selectedConfig.dialingCode})</label>
          <div className="mt-1 flex gap-2">
            <span className="inline-flex items-center rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm text-sd-muted">{selectedConfig.dialingCode}</span>
            <input
              value={form.phoneNumber}
              onChange={(e) => upd("phoneNumber", e.target.value)}
              required
              placeholder={selectedConfig.countryCode === "KE" ? "712345678" : "Phone number or +..."}
              disabled={loading}
              className="flex-1 rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm outline-none focus:border-sd-green disabled:opacity-60"
            />
          </div>
          <p className="text-xs text-sd-muted mt-1">You can enter a local number or any international number starting with +.</p>
        </div>
        <div>
          <label className="text-sm font-semibold">Password (min 8)</label>
          <input type="password" value={form.password} onChange={(e) => upd("password", e.target.value)} required disabled={loading} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm outline-none focus:border-sd-green disabled:opacity-60" />
        </div>
        <label className="flex items-start gap-2 text-xs text-sd-muted">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => {
              setAcceptedTerms(e.target.checked);
              if (e.target.checked) setError(null);
            }}
            disabled={loading}
            className="mt-0.5"
          />
          <span>
            I have read and agree to the{" "}
            <Link href="/terms-and-conditions" target="_blank" className="text-sd-green font-semibold underline">Terms and Conditions</Link>
            {" "}and acknowledge the{" "}
            <Link href="/privacy-policy" target="_blank" className="text-sd-green font-semibold underline">Privacy Policy</Link>.
          </span>
        </label>
        <button disabled={loading} aria-busy={loading} className="w-full bg-sd-green hover:bg-sd-greenHover text-sd-bg font-bold py-3 rounded-full disabled:opacity-60">
          {loading ? "Creating…" : "Create account"}
        </button>
        <div className="text-sm text-center text-sd-muted">Have an account? <Link href="/login" className="text-sd-green font-semibold">Login</Link></div>
      </form>
    </div>
  );
}
