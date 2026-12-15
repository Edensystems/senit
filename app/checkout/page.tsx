"use client";
import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useRegional } from "@/lib/geo/regional-context";

type Plan = { id: string; name: string; price: string; localizedPrice?: string; localizedCurrency?: string; durationHours: number; description?: string | null };

export default function CheckoutPage() {
  const sp = useSearchParams();
  const router = useRouter();
  const { countryCode, regional, formatCurrency } = useRegional();
  const planId = sp.get("plan");
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selected, setSelected] = useState<string | null>(planId);
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/subscriptions/plans?country=${countryCode}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setPlans(j.plans || []));
  }, [countryCode]);
  useEffect(() => { if (planId) setSelected(planId); }, [planId]);

  const plan = plans.find((p) => p.id === selected);
  const planPrice = (p: Plan) => formatCurrency(p.localizedPrice || p.price, p.localizedCurrency || regional.currency);

  async function pay() {
    setError(null);
    setStatusMsg(null);
    if (!selected) { setError("Select a package"); return; }
    if (!phone.trim()) { setError(`Enter your phone number (${regional.dialingCode})`); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/payments/kora/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: selected, phoneNumber: phone, countryCode, paymentMethod: regional.paymentMethods[0] }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Payment failed to start");
      setStatusMsg("Payment initiated — complete on your phone, then you will be redirected.");
      // If Kora mock, success is delayed via webhook simulation; poll status
      const ref = j.reference;
      if (ref) router.push(`/payment/result?ref=${encodeURIComponent(ref)}`);
      else if (j.checkout_url) window.location.href = j.checkout_url;
    } catch (e: any) {
      // If not logged in
      if (e.message?.includes("Unauthorized")) router.push(`/login?next=/checkout?plan=${selected}`);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <Link href="/" className="text-sm text-sd-muted hover:text-white">← Back to predictions</Link>
      <h1 className="text-2xl font-black mt-3">Select Subscription Package</h1>
      <p className="text-sm text-sd-muted">Pay via Kora ({regional.paymentMethods.join(", ") || "Unavailable"}). Prices in {regional.currency} ({regional.country}).</p>

      <div className="mt-6 grid md:grid-cols-3 gap-3">
        {plans.map((p) => (
          <button
            key={p.id}
            onClick={() => setSelected(p.id)}
            className={`rounded-2xl border p-4 text-left ${selected === p.id ? "bg-sd-green text-sd-bg border-sd-green" : "bg-sd-card border-sd-border hover:bg-sd-cardHover text-white"}`}
          >
            <div className="font-black">{p.name.toUpperCase()}</div>
            <div className={`text-lg font-black ${selected === p.id ? "" : "text-sd-gold"}`}>{planPrice(p)}</div>
            <div className={`text-xs ${selected === p.id ? "text-sd-bg/80" : "text-sd-muted"}`}>{p.durationHours === 24 ? "24 hours" : p.durationHours === 168 ? "7 days" : "30 days"}</div>
          </button>
        ))}
      </div>

      <div className="mt-6 bg-sd-card border border-sd-border rounded-2xl p-6">
        {plan && <div className="text-sm">Selected: <span className="font-bold">{plan.name}</span> — <span className="font-black text-sd-gold">{planPrice(plan)}</span></div>}

        <div className="mt-4">
          <label className="text-sm font-semibold">Mobile number ({regional.dialingCode})</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={`${regional.dialingCode}...`} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm outline-none focus:border-sd-green" />
          <p className="text-xs text-sd-muted mt-1">We will send a payment prompt or redirect to checkout.</p>
        </div>

        {error && <div className="mt-4 bg-red-500/15 text-red-400 text-sm p-3 rounded-xl border border-red-500/20">{error}</div>}
        {statusMsg && <div className="mt-4 bg-emerald-500/15 text-emerald-400 text-sm p-3 rounded-xl border border-emerald-500/20">{statusMsg}</div>}

        <button onClick={pay} disabled={loading || !regional.isPaymentSupported} className="mt-5 w-full bg-sd-green hover:bg-sd-greenHover text-sd-bg font-black py-3.5 rounded-full disabled:opacity-60 text-base">
          {loading ? "Initializing…" : plan ? `Pay ${planPrice(plan)}` : "Pay now"}
        </button>

        <p className="text-xs text-sd-muted mt-3">By paying you agree to our terms. VIP is activated only after confirmed payment. Do not close this page until confirmation.</p>
      </div>
    </div>
  );
}
