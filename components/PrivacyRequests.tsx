"use client";
import { useState } from "react";
import { LEGAL_CONFIG } from "@/lib/legal-config";

const TYPES = [
  { value: "ACCESS", label: "Request access to my personal information" },
  { value: "CORRECTION", label: "Request correction of inaccurate information" },
  { value: "DELETION", label: "Request deletion where legally permitted" },
  { value: "WITHDRAW_MARKETING", label: "Withdraw optional marketing consent" },
  { value: "OBJECTION", label: "Object to certain processing" },
  { value: "PORTABILITY", label: "Request data portability" },
];

export default function PrivacyRequests() {
  const [type, setType] = useState("ACCESS");
  const [details, setDetails] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch("/api/privacy/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, details }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Request failed");
      setStatus(j.message || "Privacy request received.");
      setDetails("");
    } catch (e: any) {
      setStatus(`Error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-8 bg-sd-card border border-sd-border rounded-2xl p-5">
      <h2 className="font-bold">Privacy requests</h2>
      <p className="text-xs text-sd-muted mt-1">
        Submit a request regarding your personal information. Financial and transaction records may need to be retained for legal or operational reasons.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <select value={type} onChange={(e) => setType(e.target.value)} className="w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm">
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Optional details" rows={3} className="w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <button disabled={loading} className="rounded-full bg-sd-green text-sd-bg font-bold text-sm px-5 py-2 disabled:opacity-60">
          {loading ? "Submitting…" : "Submit request"}
        </button>
      </form>
      {status && <p className="mt-3 text-xs text-emerald-300">{status}</p>}
      <p className="mt-3 text-xs text-sd-muted">
        You can also contact our privacy team at <span className="text-white">{LEGAL_CONFIG.privacyEmail}</span>.
      </p>
    </div>
  );
}
