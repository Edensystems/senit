"use client";
import { createContext, useContext, useCallback, useEffect, useState } from "react";
import type { RegionalConfig, GeoDetectionSource } from "./geo.types";
import { getRegionalConfig } from "./country-config";
import { DEFAULT_COUNTRY } from "../country";

type Ctx = {
  regional: RegionalConfig;
  countryCode: string;
  country: string;
  currency: string;
  currencySymbol: string;
  currencyLocale: string;
  timezone: string;
  dialingCode: string;
  paymentMethods: string[];
  isEnabled: boolean;
  isPaymentSupported: boolean;
  detectionSource: GeoDetectionSource | null;
  isInitialized: boolean;
  updateCountry: (code: string) => void;
  refreshRegion: () => Promise<void>;
  formatCurrency: (amount: string | number, overrideCurrency?: string) => string;
  formatDate: (date: Date | string) => string;
  formatDateTime: (date: Date | string) => string;
  formatPhoneNumber: (phone: string) => string;
  getLocalizedPrice: (planId: string) => Promise<{ amount: string; currency: string; symbol: string } | null>;
};

const RegionalContext = createContext<Ctx | null>(null);

export function RegionalProvider({
  children,
  initialCountry,
  initialRegional,
  initialSource,
}: {
  children: React.ReactNode;
  initialCountry?: string;
  initialRegional?: RegionalConfig;
  initialSource?: GeoDetectionSource;
}) {
  const [regional, setRegional] = useState<RegionalConfig>(() => {
    if (initialRegional) return initialRegional;
    if (initialCountry) {
      const cfg = getRegionalConfig(initialCountry);
      if (cfg) return cfg;
    }
    if (typeof document !== "undefined") {
      const m = document.cookie.match(/sd_country=([^;]+)/);
      if (m) {
        const cfg = getRegionalConfig(decodeURIComponent(m[1]));
        if (cfg) return cfg;
      }
    }
    return getRegionalConfig(DEFAULT_COUNTRY.code)!;
  });
  const [source, setSource] = useState<GeoDetectionSource | null>(initialSource || null);
  const [initialized, setInitialized] = useState(Boolean(initialRegional || initialCountry));

  const refreshRegion = useCallback(async () => {
    try {
      const r = await fetch("/api/geo/init", { cache: "no-store" });
      const j = await r.json();
      if (j.regional) {
        setRegional(j.regional);
        setSource(j.source || null);
        document.cookie = `sd_country=${j.regional.countryCode}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
      }
    } catch {}
    setInitialized(true);
  }, []);

  useEffect(() => {
    if (!initialRegional && !initialCountry) {
      refreshRegion();
    } else if (typeof document !== "undefined" && !document.cookie.match(/sd_country=([^;]+)/)) {
      document.cookie = `sd_country=${regional.countryCode}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    }
  }, [initialRegional, initialCountry, regional.countryCode, refreshRegion]);

  const updateCountry = useCallback((code: string) => {
    const cfg = getRegionalConfig(code);
    if (!cfg) return;
    setRegional(cfg);
    setSource("preference");
    document.cookie = `sd_country=${cfg.countryCode}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    // persist to profile if logged in
    fetch("/api/user/region", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ countryCode: cfg.countryCode, currency: cfg.currency, timezone: cfg.timezone }),
    }).catch(() => {});
  }, []);

  const ctx: Ctx = {
    regional,
    countryCode: regional.countryCode,
    country: regional.country,
    currency: regional.currency,
    currencySymbol: regional.currencySymbol,
    currencyLocale: regional.currencyLocale,
    timezone: regional.timezone,
    dialingCode: regional.dialingCode,
    paymentMethods: regional.paymentMethods,
    isEnabled: regional.isEnabled,
    isPaymentSupported: regional.isPaymentSupported,
    detectionSource: source,
    isInitialized: initialized,
    updateCountry,
    refreshRegion,
    formatCurrency: (a, overrideCurrency) => {
      const n = typeof a === "string" ? Number(a) : a;
      if (overrideCurrency && overrideCurrency !== regional.currency) {
        const zeroDec = ["XAF", "XOF", "UGX", "RWF", "JPY"].includes(overrideCurrency);
        const dec = zeroDec ? 0 : 2;
        const symMap: Record<string, string> = { KES: "KSh", NGN: "₦", GHS: "GH₵", ZAR: "R", TZS: "TSh", EGP: "E£", XAF: "FCFA", XOF: "CFA", USD: "$", GBP: "£", EUR: "€" };
        const sym = symMap[overrideCurrency] || overrideCurrency;
        return `${sym} ${n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
      }
      return `${regional.currencySymbol} ${n.toLocaleString(regional.currencyLocale, { minimumFractionDigits: regional.currencyDecimals, maximumFractionDigits: regional.currencyDecimals })}`;
    },
    formatDate: (d) => {
      const date = typeof d === "string" ? new Date(d) : d;
      return date.toLocaleDateString(regional.currencyLocale, { timeZone: regional.timezone });
    },
    formatDateTime: (d) => {
      const date = typeof d === "string" ? new Date(d) : d;
      return date.toLocaleString(regional.currencyLocale, { timeZone: regional.timezone });
    },
    formatPhoneNumber: (p) => (p.startsWith("+") ? p : p.startsWith("0") ? regional.dialingCode + p.slice(1) : p),
    getLocalizedPrice: async (planId) => {
      try {
        const r = await fetch(`/api/subscriptions/plans?country=${regional.countryCode}`, { cache: "no-store" });
        const j = await r.json();
        const plan = (j.plans || []).find((pl: any) => pl.id === planId);
        if (plan) return { amount: plan.localizedPrice || plan.price, currency: plan.localizedCurrency || plan.currency, symbol: plan.localizedSymbol || regional.currencySymbol };
      } catch {}
      return null;
    },
  };

  return <RegionalContext.Provider value={ctx}>{children}</RegionalContext.Provider>;
}

export function useRegional() {
  const ctx = useContext(RegionalContext);
  if (!ctx) throw new Error("useRegional must be used within RegionalProvider");
  return ctx;
}
