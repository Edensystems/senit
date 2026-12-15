"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { COUNTRY_CURRENCIES, DEFAULT_COUNTRY } from "@/lib/country";

export type Plan = {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  price: any;
  currency?: string | null;
  localizedPrice?: string | null;
  localizedCurrency?: string | null;
  localizedSymbol?: string | null;
  pricingSource?: string | null;
  durationHours: number;
  durationValue?: number | null;
  durationUnit?: string | null;
  benefits?: string[] | null;
  badge?: string | null;
  isPopular?: boolean;
  displayOrder?: number;
  isActive?: boolean;
};

function formatPrice(price: any, currency?: string | null) {
  const cur = currency || "KES";
  const n = typeof price === "string" ? Number(price) : Number(price);
  const formatted = n.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  if (cur === "KES") return `KSH ${formatted}`;
  return `${cur} ${formatted}`;
}

function durationLabel(p: Plan): string {
  if (p.durationValue && p.durationUnit) {
    const v = p.durationValue;
    const u = p.durationUnit.toLowerCase();
    // singular/plural
    const unit = v === 1 ? u.slice(0, -1) : u;
    return `${v} ${unit}`;
  }
  // fallback to durationHours
  if (p.durationHours === 24) return "1 day";
  if (p.durationHours === 168) return "7 days";
  if (p.durationHours === 720) return "1 month";
  return `${p.durationHours} hours`;
}

function durationShort(p: Plan): string {
  // for price subtitle e.g. "/ Day"
  if (p.durationValue && p.durationUnit) {
    const u = p.durationUnit.toLowerCase();
    if (u === "days" || u === "day") return p.durationValue === 1 ? "Day" : `${p.durationValue} Days`;
    if (u === "months" || u === "month") return p.durationValue === 1 ? "Month" : `${p.durationValue} Months`;
    if (u === "weeks") return p.durationValue === 1 ? "Week" : `${p.durationValue} Weeks`;
    if (u === "years") return p.durationValue === 1 ? "Year" : `${p.durationValue} Years`;
    if (u === "hours") return `${p.durationValue} Hours`;
  }
  if (p.durationHours === 24) return "Day";
  if (p.durationHours === 168) return "Week";
  if (p.durationHours === 720) return "Month";
  return `${p.durationHours}h`;
}

function cardStyle(name: string, isPopular?: boolean) {
  const n = name.toLowerCase();
  if (n === "platinum" || (isPopular && n === "platinum")) {
    return {
      wrap: "bg-gradient-to-br from-emerald-900 via-green-800 to-teal-900 border-emerald-700/50 shadow-[0_0_40px_rgba(16,185,129,0.15)]",
      accent: "text-emerald-300",
      button: "bg-emerald-500 hover:bg-emerald-400 text-white shadow-lg shadow-emerald-500/20",
      badge: "bg-emerald-400 text-emerald-950",
    };
  }
  if (n === "gold" || isPopular) {
    return {
      wrap: "bg-gradient-to-br from-slate-800 via-blue-900 to-slate-900 border-amber-500/30 shadow-[0_0_40px_rgba(245,158,11,0.12)] ring-1 ring-amber-500/10",
      accent: "text-amber-400",
      button: "bg-amber-500 hover:bg-amber-400 text-slate-900 shadow-lg shadow-amber-500/20",
      badge: "bg-amber-400 text-slate-900",
    };
  }
  // Silver
  return {
    wrap: "bg-gradient-to-br from-zinc-800 via-zinc-800 to-neutral-900 border-zinc-700/50",
    accent: "text-zinc-300",
    button: "bg-white hover:bg-zinc-100 text-zinc-900",
    badge: "bg-zinc-200 text-zinc-800",
  };
}

const FLAG: Record<string, string> = { KE: "🇰🇪", NG: "🇳🇬", GH: "🇬🇭", ZA: "🇿🇦", TZ: "🇹🇿", EG: "🇪🇬", CM: "🇨🇲", CI: "🇨🇮" };

export default function SubscriptionPackages({ plans: initialPlans }: { plans: Plan[] }) {
  const [country, setCountry] = useState<string>(() => {
    if (typeof document !== "undefined") {
      const m = document.cookie.match(/sd_country=([^;]+)/);
      if (m) return m[1].toUpperCase();
    }
    return DEFAULT_COUNTRY.code;
  });
  const [plans, setPlans] = useState<Plan[]>(initialPlans);
  const [loading, setLoading] = useState(false);
  const [showSelector, setShowSelector] = useState(false);

  async function fetchLocalized(cc: string) {
    setLoading(true);
    try {
      const r = await fetch(`/api/subscriptions/plans?country=${cc}`, { cache: "no-store" });
      const j = await r.json();
      if (j.plans) setPlans(j.plans);
      if (j.country) {
        setCountry(j.country);
        document.cookie = `sd_country=${j.country}; path=/; max-age=${60 * 60 * 24 * 365}`;
      }
    } catch {}
    setLoading(false);
  }

  useEffect(() => {
    // initial detect via API if not already localized
    const hasLocalized = initialPlans[0] && (initialPlans[0] as any).localizedPrice;
    if (!hasLocalized) {
      // try to detect from browser
      fetch(`/api/subscriptions/plans`, { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => {
          if (j.country) {
            setCountry(j.country);
            if (j.plans) setPlans(j.plans);
            document.cookie = `sd_country=${j.country}; path=/; max-age=${60 * 60 * 24 * 365}`;
          }
        })
        .catch(() => {});
    }
  }, []);

  function changeCountry(cc: string) {
    setCountry(cc);
    document.cookie = `sd_country=${cc}; path=/; max-age=${60 * 60 * 24 * 365}`;
    fetchLocalized(cc);
    setShowSelector(false);
  }

  const cfg = (COUNTRY_CURRENCIES as any)[country] || DEFAULT_COUNTRY;
  const sorted = [...plans].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || Number(a.price) - Number(b.price));
  const hasPlans = sorted.length > 0;

  return (
    <section id="packages" className="mt-14 relative overflow-hidden rounded-[2rem] border border-white/[0.06] bg-[#0B1220]">
      {/* Stadium-inspired background */}
      <div className="absolute inset-0 bg-gradient-to-b from-emerald-950/40 via-[#0B1220] to-[#0B1220]" />
      <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: `repeating-linear-gradient(90deg, transparent, transparent 80px, rgba(16,185,129,0.3) 80px, rgba(16,185,129,0.3) 82px)` }} />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[400px] bg-emerald-600/10 blur-[120px] rounded-full pointer-events-none" />

      <div className="relative px-5 md:px-8 py-10 md:py-14">
        {/* Hero */}
        <div className="text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-[11px] font-black tracking-[0.2em] text-emerald-400">PRICING</div>
          <h2 className="mt-4 text-3xl md:text-4xl font-black tracking-tight text-white">
            Get VIP Membership
          </h2>
          <p className="mt-3 text-sm md:text-[15px] leading-relaxed text-white/60">
            Unlock all premium football predictions, expert analysis and daily winning tips. Choose the plan that fits your game — cancel anytime.
          </p>
          <button
            onClick={() => setShowSelector((v) => !v)}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15"
          >
            <span>{FLAG[cfg.code] || "🌍"} {cfg.name}</span>
            <span className="opacity-60">|</span>
            <span>{cfg.currency}</span>
            <span className="opacity-60">▼</span>
          </button>
          {showSelector && (
            <div className="mt-3 mx-auto max-w-sm rounded-2xl bg-sd-card border border-sd-border p-3 grid grid-cols-2 gap-2 text-left">
              {Object.values(COUNTRY_CURRENCIES).map((c: any) => (
                <button
                  key={c.code}
                  onClick={() => changeCountry(c.code)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm border ${country === c.code ? "bg-emerald-500/20 border-emerald-500/30 text-white" : "bg-sd-bg border-sd-border text-sd-muted hover:text-white"}`}
                >
                  <span>{FLAG[c.code] || "🌍"}</span>
                  <span className="font-bold">{c.code}</span>
                  <span className="text-xs opacity-60">{c.currency}</span>
                </button>
              ))}
            </div>
          )}
          {loading && <div className="mt-2 text-xs text-white/50">Updating prices…</div>}
        </div>

        {/* Cards */}
        {!hasPlans ? (
          <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-white/60">No active plans. Check back soon — administrators are updating pricing.</div>
        ) : (
          <div className="mt-10 grid md:grid-cols-3 gap-5 lg:gap-6 items-stretch">
            {sorted.map((p) => {
              const style = cardStyle(p.name, !!p.isPopular);
              const popular = !!p.isPopular;
              const badgeText = p.badge || (popular ? "Most Popular" : null);
              const benefits = p.benefits && p.benefits.length > 0 ? p.benefits : p.description ? [p.description] : [];
              // Use localized price if available, else base
              const displayPrice = (p as any).localizedPrice || p.price;
              const displayCurrency = (p as any).localizedCurrency || p.currency || "KES";
              const isConverted = (p as any).pricingSource === "converted";
              const isManual = (p as any).pricingSource === "manual";
              return (
                <div
                  key={p.id}
                  className={`relative flex flex-col rounded-[1.7rem] border p-6 md:p-7 ${style.wrap} ${popular ? "md:-mt-2 md:mb-2 scale-[1.02]" : ""}`}
                >
                  {badgeText && (
                    <div className={`absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-[10px] font-black tracking-widest ${style.badge}`}>
                      {badgeText.toUpperCase()}
                    </div>
                  )}
                  <div className="text-center">
                    <div className={`text-[11px] font-black tracking-[0.18em] ${style.accent}`}>{p.name.toUpperCase()}</div>
                    {p.code && <div className="text-[10px] font-mono text-white/30 tracking-widest mt-0.5">{p.code}</div>}
                    <div className="mt-4 flex items-baseline justify-center gap-1">
                      <span className="text-3xl md:text-[2rem] font-black text-white">{formatPrice(displayPrice, displayCurrency)}</span>
                    </div>
                    <div className="text-xs font-semibold tracking-wide text-white/50">/ {durationShort(p)}</div>
                    <div className="text-xs text-white/40 mt-1">{durationLabel(p)} access • {displayCurrency} {isConverted ? "• converted" : isManual ? "• manual" : ""}</div>
                    {p.description && <div className="text-xs leading-relaxed text-white/60 mt-3 line-clamp-3">{p.description}</div>}
                  </div>

                  {benefits.length > 0 && (
                    <ul className="mt-6 space-y-3 flex-1">
                      {benefits.map((b, i) => (
                        <li key={i} className="flex gap-3 text-sm leading-relaxed text-white/80">
                          <span className={`mt-1 h-1.5 w-1.5 rounded-full flex-shrink-0 ${popular ? "bg-amber-400" : p.name.toLowerCase() === "platinum" ? "bg-emerald-400" : "bg-white/60"}`} />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <Link
                    href={`/checkout/${p.id}?country=${country}`}
                    className={`mt-7 block text-center rounded-full py-3.5 text-sm font-black tracking-wide transition ${style.button}`}
                  >
                    Subscribe Now
                  </Link>
                  <div className="mt-3 text-center text-[10px] tracking-wide text-white/30">Secure via Kora • {cfg.koraChannels?.join("/") || "mobile_money"}</div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-6 text-center text-xs text-white/35">Prices from database • {loading ? "Updating…" : `${FLAG[cfg.code] || ""} ${cfg.name} • ${cfg.currency}`} • Plans updated by administrators in real time</div>
      </div>
    </section>
  );
}
