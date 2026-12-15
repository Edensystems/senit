"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Plan = {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  price: string;
  currency: string;
  durationHours: number;
  durationValue?: number | null;
  durationUnit?: string | null;
  benefits?: string[] | null;
  badge?: string | null;
  isPopular?: boolean;
};

type User = { id: string; email: string; phoneNumber: string; firstName: string; lastName: string } | null;

function formatPrice(price: string, currency: string) {
  const n = Number(price);
  const f = n.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return currency === "KES" ? `KSH ${f}` : `${currency} ${f}`;
}
function durationLabel(p: Plan) {
  if (p.durationValue && p.durationUnit) {
    const v = p.durationValue;
    const u = p.durationUnit.toLowerCase();
    return `${v} ${v === 1 ? u.slice(0, -1) : u}`;
  }
  if (p.durationHours === 24) return "1 day";
  if (p.durationHours === 168) return "7 days";
  if (p.durationHours === 720) return "1 month";
  return `${p.durationHours} hours`;
}

export default function CheckoutClient({ plan, user }: { plan: Plan; user: User }) {
  const router = useRouter();
  const [phone, setPhone] = useState(user?.phoneNumber || "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Country from cookie or URL (pricing page sets sd_country)
  const countryCode = typeof document !== "undefined" ? (document.cookie.match(/sd_country=([^;]+)/)?.[1] || new URLSearchParams(window.location.search).get("country") || "KE") : "KE";

  async function confirmPay() {
    setError(null);
    setMsg(null);
    if (!phone.trim()) {
      setError("Enter your M-Pesa / Airtel number");
      return;
    }
    setLoading(true);
    try {
      // Prefer spec endpoint /api/payments/kora/initialize, fallback to /api/payments/initialize
      const endpoints = ["/api/payments/kora/initialize", "/api/payments/initialize"];
      let res: Response | null = null;
      let j: any = null;
      let lastErr: string | null = null;
      for (const ep of endpoints) {
        try {
          const r = await fetch(ep, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ planId: plan.id, phoneNumber: phone, countryCode }),
          });
          const txt = await r.text();
          try {
            j = txt ? JSON.parse(txt) : null;
          } catch {
            lastErr = txt.slice(0, 200);
            continue;
          }
          res = r;
          if (r.ok) break;
          // if 404 on kora/initialize, try fallback
          if (r.status === 404) continue;
          break;
        } catch (e: any) {
          lastErr = e.message;
        }
      }
      if (!res) throw new Error(lastErr || "Payment init failed");
      if (!res.ok) throw new Error(j?.error || j?.message || `Payment failed (${res.status})`);
      setMsg("Payment initiated — complete the prompt on your phone. Redirecting…");
      const ref = j.reference || j.data?.reference;
      if (ref) router.push(`/payment/result?ref=${encodeURIComponent(ref)}`);
      else if (j.checkout_url || j.checkoutUrl) window.location.href = j.checkout_url || j.checkoutUrl;
      else router.push(`/payment/result?ref=${encodeURIComponent(j.reference || "")}`);
    } catch (e: any) {
      if (String(e.message).includes("Unauthorized")) router.push(`/login?next=${encodeURIComponent(`/checkout/${plan.id}`)}`);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const benefits = plan.benefits && plan.benefits.length ? plan.benefits : plan.description ? [plan.description] : [];

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <Link href="/#packages" className="text-sm text-sd-muted hover:text-white">
        ← Back to plans
      </Link>
      <div className="mt-4 rounded-2xl bg-gradient-to-br from-emerald-950/30 to-sd-card border border-sd-border p-6">
        <div className="text-xs tracking-[0.2em] font-black text-emerald-400">CHECKOUT</div>
        <h1 className="text-2xl font-black mt-1">Confirm your plan</h1>
        <p className="text-sm text-sd-muted mt-1">You must be logged in — we’ll verify price from the database and start Kora M-Pesa.</p>
      </div>

      <div className="mt-6 grid md:grid-cols-5 gap-6">
        <div className="md:col-span-3 bg-sd-card border border-sd-border rounded-2xl p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-black tracking-widest">{plan.name.toUpperCase()} {plan.code ? `• ${plan.code}` : ""}</div>
              {plan.badge && <div className="inline-block mt-1 text-xs font-bold px-2 py-0.5 rounded-full bg-amber-400 text-slate-900">{plan.badge}</div>}
              {plan.isPopular && !plan.badge && <div className="inline-block mt-1 text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500 text-white">Most Popular</div>}
              <div className="mt-2 text-2xl font-black">{formatPrice(plan.price, plan.currency)} <span className="text-sm font-normal text-sd-muted">/ {durationLabel(plan)}</span></div>
              {plan.description && <div className="text-sm text-sd-muted mt-2">{plan.description}</div>}
            </div>
            <div className="text-right text-xs text-sd-muted">
              <div>{plan.currency} • {durationLabel(plan)}</div>
              <div className="font-mono text-[11px] opacity-60 mt-1">{plan.id.slice(0, 8)}…</div>
            </div>
          </div>

          {benefits.length > 0 && (
            <ul className="mt-5 space-y-2 text-sm text-white/80">
              {benefits.map((b, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-emerald-400 flex-shrink-0" /> {b}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 rounded-xl bg-sd-bg border border-sd-border p-4 text-sm">
            <div className="font-bold">What you get</div>
            <div className="text-xs text-sd-muted mt-1">Active subscription unlocks <span className="text-white font-semibold">all</span> paid predictions — not just after purchase. Access ends exactly at <span className="text-white font-semibold">expiresAt</span>.</div>
          </div>
        </div>

        <div className="md:col-span-2">
          <div className="bg-sd-card border border-sd-border rounded-2xl p-6">
            <h3 className="font-bold">Your details</h3>
            {user ? (
              <div className="mt-3 text-sm space-y-1">
                <div>
                  <span className="text-sd-muted">Name:</span> <span className="font-semibold">{user.firstName} {user.lastName}</span>
                </div>
                <div>
                  <span className="text-sd-muted">Email:</span> <span className="font-mono text-xs">{user.email}</span>
                </div>
                <div>
                  <span className="text-sd-muted">Phone on file:</span> <span className="font-mono text-xs">{user.phoneNumber}</span>
                </div>
              </div>
            ) : (
              <div className="text-sm text-amber-300 mt-3">Not logged in — you’ll be redirected to login.</div>
            )}

            <div className="mt-5">
              <label className="text-sm font-semibold">M-Pesa / Airtel number</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712345678 or 254712345678" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-3 text-sm outline-none focus:border-sd-green" />
              <p className="text-xs text-sd-muted mt-1">Kora will send an STK prompt to this number. Use a Kenyan number.</p>
            </div>

            <div className="mt-4 rounded-xl bg-sd-bg border border-sd-border p-3 text-sm flex justify-between">
              <span className="text-sd-muted">Final amount</span>
              <span className="font-black text-sd-gold">{formatPrice(plan.price, plan.currency)}</span>
            </div>

            {error && <div className="mt-3 bg-red-500/15 text-red-300 border border-red-500/20 rounded-xl px-3 py-2 text-sm">{error}</div>}
            {msg && <div className="mt-3 bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 rounded-xl px-3 py-2 text-sm">{msg}</div>}

            <button onClick={confirmPay} disabled={loading} className="mt-4 w-full bg-sd-green hover:bg-sd-greenHover text-white font-black py-3.5 rounded-full disabled:opacity-60">
              {loading ? "Starting payment…" : `Confirm and Pay ${formatPrice(plan.price, plan.currency)}`}
            </button>
            <div className="mt-2 text-center text-xs text-sd-muted">You’ll be redirected to confirmation. VIP activates only after Kora verifies.</div>
          </div>

          <div className="mt-3 text-xs text-sd-muted">Payment method: <span className="text-white font-semibold">M-Pesa / Airtel Money via Kora</span> • Never trust browser price — server re-checks DB.</div>
        </div>
      </div>
    </div>
  );
}
