"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useRegional } from "@/lib/geo/regional-context";
import { getAllRegionalConfigs, getRegionalConfig } from "@/lib/geo/country-config";
import { validateInternationalPhone } from "@/lib/phone";
import { parseBenefits } from "@/lib/benefits";
import { SITE_NAME } from "@/lib/site-config";
import { channelLabel, channelRequiresPhone, paymentInstruction } from "@/lib/checkout-logic";

type Plan = {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  price: string;
  currency: string;
  localizedPrice?: string;
  localizedCurrency?: string;
  pricingSource?: string;
  durationHours: number;
  durationValue?: number | null;
  durationUnit?: string | null;
  benefits?: string[] | null;
  badge?: string | null;
  isPopular?: boolean;
  displayOrder?: number;
};

type User = { id: string; email: string; phoneNumber: string; firstName: string; lastName: string } | null;

type GatewayOption = {
  provider: "KORA" | "PAYSTACK";
  label: string;
  enabled: boolean;
  isDefault: boolean;
  channels: string[];
  supportedCurrencies: string[];
  requiresPhone: boolean;
  checkoutType: "redirect" | "prompt_or_redirect";
};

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

export default function CheckoutClient({ plan, user, initialCountryCode }: { plan: Plan; user: User; initialCountryCode?: string }) {
  const router = useRouter();
  const { regional, countryCode: ctxCountry, updateCountry, formatCurrency } = useRegional();
  const [activeCountry, setActiveCountry] = useState(initialCountryCode || ctxCountry);
  const activeCfg = getRegionalConfig(activeCountry) || regional;

  const [plans, setPlans] = useState<Plan[]>([plan]);
  const [selectedPlanId, setSelectedPlanId] = useState(plan.id);
  const [gateways, setGateways] = useState<GatewayOption[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<"KORA" | "PAYSTACK" | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>("");
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [phone, setPhone] = useState(user?.phoneNumber || "");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const supportedCountries = getAllRegionalConfigs(false);

  const fetchOptions = useCallback(
    async (countryCode: string, preferredPlanId?: string) => {
      setOptionsLoading(true);
      try {
        const r = await fetch(
          `/api/payments/options?country=${encodeURIComponent(countryCode)}${preferredPlanId ? `&planId=${encodeURIComponent(preferredPlanId)}` : ""}`,
          { cache: "no-store" }
        );
        const j = await r.json();
        if (r.ok && j.success) {
          const list: GatewayOption[] = j.gateways || [];
          if (Array.isArray(j.plans) && j.plans.length > 0) {
            setPlans(j.plans);
            if (!j.plans.some((p: Plan) => p.id === selectedPlanId)) {
              setSelectedPlanId(j.plans[0].id);
            }
          }
          setGateways(list);
          setUnavailableReason(j.unavailableReason || null);
          const def = list.find((g) => g.provider === j.defaultProvider) || list[0] || null;
          setSelectedProvider(def ? def.provider : null);
          setPaymentMethod(def && def.channels.length > 0 ? def.channels[0] : "");
        }
      } catch {
        setGateways(
          activeCfg.isPaymentSupported
            ? [
                {
                  provider: "KORA",
                  label: "Kora",
                  enabled: true,
                  isDefault: true,
                  channels: activeCfg.paymentMethods,
                  supportedCurrencies: [activeCfg.currency],
                  requiresPhone: true,
                  checkoutType: "prompt_or_redirect",
                },
              ]
            : []
        );
        setSelectedProvider(activeCfg.isPaymentSupported ? "KORA" : null);
        setPaymentMethod(activeCfg.paymentMethods[0] || "");
      } finally {
        setOptionsLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCfg.countryCode, activeCfg.currency, activeCfg.isPaymentSupported, activeCfg.paymentMethods, selectedPlanId]
  );

  useEffect(() => {
    fetchOptions(activeCountry, selectedPlanId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCountry]);

  const activeGateway = gateways.find((g) => g.provider === selectedProvider) || gateways[0] || null;
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0] || plan;
  const displayAmount = selectedPlan.localizedPrice || selectedPlan.price;
  const displayCurrency = selectedPlan.localizedCurrency || selectedPlan.currency;
  const formattedPrice = formatCurrency(displayAmount, displayCurrency);

  const phoneRequired = Boolean(activeGateway && paymentMethod && channelRequiresPhone(activeGateway.provider, paymentMethod));

  useEffect(() => {
    if (activeGateway && activeGateway.channels.length > 0 && !activeGateway.channels.includes(paymentMethod)) {
      setPaymentMethod(activeGateway.channels[0]);
    }
  }, [activeGateway, paymentMethod]);

  function selectGateway(provider: "KORA" | "PAYSTACK") {
    if (provider === selectedProvider) return;
    const g = gateways.find((x) => x.provider === provider);
    if (!g) return;
    setSelectedProvider(provider);
    setPaymentMethod(g.channels[0] || "");
    setError(null);
    setMsg(null);
  }

  function selectPlan(id: string) {
    setSelectedPlanId(id);
    setError(null);
    setMsg(null);
  }

  async function handleCountrySwitch(newCode: string) {
    setActiveCountry(newCode);
    updateCountry(newCode);
    setError(null);
    setMsg(null);
    setPhoneError(null);
  }

  function validatePhone(): boolean {
    if (!phoneRequired) {
      setPhoneError(null);
      return true;
    }
    const result = validateInternationalPhone(phone, activeCfg.countryCode);
    if (!result.ok) {
      setPhoneError(result.error);
      return false;
    }
    setPhoneError(null);
    return true;
  }

  const canPay = !optionsLoading && Boolean(activeGateway) && Boolean(paymentMethod) && Boolean(selectedPlan) && (!phoneRequired || Boolean(phone.trim()));

  async function confirmPay() {
    setError(null);
    setMsg(null);
    if (!canPay || !activeGateway || !paymentMethod || !selectedPlan) {
      setError(unavailableReason || "Complete the payment details to continue.");
      return;
    }
    if (!validatePhone()) return;

    setLoading(true);
    try {
      const endpoint =
        activeGateway.provider === "PAYSTACK"
          ? "/api/payments/paystack/initialize"
          : "/api/payments/kora/initialize";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlan.id,
          phoneNumber: phoneRequired ? phone : "",
          countryCode: activeCfg.countryCode,
          paymentMethod,
          provider: activeGateway.provider,
        }),
      });
      const txt = await res.text();
      let j: any = null;
      try {
        j = txt ? JSON.parse(txt) : null;
      } catch {
        throw new Error(txt.slice(0, 200) || "Payment init failed");
      }
      if (!res.ok) throw new Error(j?.error || j?.message || `Payment failed (${res.status})`);
      setMsg(
        activeGateway.provider === "PAYSTACK"
          ? "Redirecting to Paystack secure checkout…"
          : "Payment initiated — complete the prompt or checkout flow. Redirecting…"
      );
      const ref = j.reference || j.data?.reference;
      const redirectUrl = j.checkout_url || j.checkoutUrl || j.authorizationUrl;
      if (redirectUrl) window.location.href = redirectUrl;
      else if (ref) router.push(`/payment/result?ref=${encodeURIComponent(ref)}&provider=${activeGateway.provider}`);
      else router.push(`/payment/result?ref=${encodeURIComponent(j.reference || "")}`);
    } catch (e: any) {
      if (String(e.message).includes("Unauthorized")) router.push(`/login?next=${encodeURIComponent(`/checkout/${selectedPlan.id}`)}`);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const parsedBenefits = parseBenefits(selectedPlan.benefits);
  const benefits = parsedBenefits.length > 0 ? parsedBenefits : selectedPlan.description ? [selectedPlan.description] : [];

  return (
    <div className="min-h-screen bg-[#0B0F14] px-4 py-6 md:py-10">
      <div className="mx-auto w-full max-w-xl">
        <Link href="/#packages" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white transition">
          <span aria-hidden>←</span> Back to plans
        </Link>

        <div className="mt-4 rounded-[28px] border border-white/10 bg-[#111820] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.45)] md:p-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-400">{SITE_NAME} Checkout</div>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-white md:text-2xl">Select Payment Method</h1>
              
            </div>
            <select
              value={activeCountry}
              onChange={(e) => handleCountrySwitch(e.target.value)}
              disabled={loading}
              aria-label="Country"
              className="max-w-[130px] rounded-xl border border-white/10 bg-[#0B0F14] px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-400"
            >
              {supportedCountries.map((c) => (
                <option key={c.countryCode} value={c.countryCode}>
                  {c.countryCode} — {c.currency}
                </option>
              ))}
            </select>
          </div>

          {/* Gateway selection */}
          <div className="mt-7">
            <h2 className="text-sm font-bold text-white">Payment Gateway</h2>
            {optionsLoading ? (
              <div className="mt-3 h-14 animate-pulse rounded-2xl bg-white/5" />
            ) : gateways.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                {unavailableReason || `Payments are not available in ${activeCfg.country}.`}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {gateways.map((g) => {
                  const isSelected = activeGateway?.provider === g.provider;
                  return (
                    <button
                      type="button"
                      key={g.provider}
                      onClick={() => selectGateway(g.provider)}
                      disabled={loading}
                      className={`relative rounded-2xl border px-4 py-3 text-left transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-blue-400/60 ${
                        isSelected
                          ? "border-blue-500 bg-blue-500/15 text-white shadow-[0_0_0_1px_rgba(59,130,246,0.35)]"
                          : "border-white/10 bg-[#0B0F14] text-slate-400 hover:border-white/25 hover:text-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold">{g.label}</span>
                        {g.isDefault && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">Default</span>
                        )}
                      </div>                    
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Channel selection */}
          {activeGateway && (
            <div className="mt-6">
              <h2 className="text-sm font-bold text-white">Payment Channel</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {activeGateway.channels.map((ch) => {
                  const isSelected = paymentMethod === ch;
                  return (
                    <button
                      type="button"
                      key={ch}
                      onClick={() => {
                        setPaymentMethod(ch);
                        setError(null);
                      }}
                      disabled={loading}
                      className={`rounded-full border px-4 py-2 text-xs font-semibold transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-blue-400/60 ${
                        isSelected
                          ? "border-blue-500 bg-blue-500/20 text-white"
                          : "border-white/10 bg-[#0B0F14] text-slate-400 hover:border-white/25 hover:text-white"
                      }`}
                    >
                      {channelLabel(ch)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subscription plan selection */}
          <div className="mt-7">
            <h2 className="text-sm font-bold text-white">Subscription Plan</h2>
            <div className="mt-3 space-y-2.5">
              {plans.map((p) => {
                const isSelected = selectedPlanId === p.id;
                const pPrice = p.localizedPrice || p.price;
                const pCurrency = p.localizedCurrency || p.currency;
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => selectPlan(p.id)}
                    disabled={loading}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-emerald-400/50 ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-500/10 text-white"
                        : "border-white/10 bg-[#0B0F14] text-slate-300 hover:border-white/25"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{p.name} for {durationLabel(p)}</span>
                        {(p.badge || p.isPopular) && (
                          <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            {p.badge || "Recommended"}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-black text-white">{formatCurrency(pPrice, pCurrency)}</div>
                      
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected plan summary */}
          <div className="mt-6 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">Selected Plan</div>
            <div className="mt-1 text-sm font-bold text-white">
              GET {durationLabel(selectedPlan).toUpperCase()} SUBSCRIPTION FOR {displayCurrency} {displayAmount}
            </div>
          </div>

          {/* Conditional phone number input */}
          {phoneRequired && (
            <div className="mt-6">
              <label htmlFor="checkout-phone" className="text-sm font-bold text-white">Phone Number</label>
              <div className="mt-2 flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0B0F14] px-3 focus-within:border-blue-400">
                <span className="shrink-0 text-xs font-semibold text-slate-400">{activeCfg.dialingCode}</span>
                <input
                  id="checkout-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  placeholder="7XX XXX XXX"
                  disabled={loading}
                  className="w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-600"
                />
              </div>
              {phoneError && <p className="mt-1.5 text-xs text-red-400">{phoneError}</p>}
              <p className="mt-1.5 text-[11px] text-slate-500">Enter the number that should receive the payment request. You can use a different number from your profile.</p>
            </div>
          )}

          {error && <div className="mt-4 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
          {msg && <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">{msg}</div>}

          {/* Pay Now */}
          <button
            type="button"
            onClick={confirmPay}
            disabled={loading || !canPay}
            className="mt-6 w-full rounded-2xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-4 text-base font-black text-white shadow-lg shadow-blue-900/30 transition-all duration-150 hover:from-blue-500 hover:to-purple-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Initializing payment…" : `Pay Now — ${formattedPrice}`}
          </button>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-500">
            {paymentInstruction(activeGateway?.provider || null, paymentMethod || null)}
            <br />
            VIP activates only after the payment is independently verified. Do not close this page while payment is in progress.
          </p>
          <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-500">
            By proceeding with this purchase, you agree to the{" "}
            <Link href="/terms-and-conditions" target="_blank" className="text-emerald-400 underline">Terms and Conditions</Link>
            {" "}and acknowledge that you have read the{" "}
            <Link href="/privacy-policy" target="_blank" className="text-emerald-400 underline">Privacy Policy</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
