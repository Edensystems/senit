import Decimal from "decimal.js";
import { prisma } from "./prisma";
import { COUNTRY_CURRENCIES, DEFAULT_COUNTRY, getCountryConfig } from "./country";

export type PricingSource = "manual" | "converted" | "fallback";
export type ExchangeRateSource = "MANUAL" | "AUTOMATIC";

const RATE_TTL_MS = Number(process.env.EXCHANGE_RATE_TTL_MS || 1000 * 60 * 60 * 6); // 6h
const rateCache = new Map<string, { rate: Decimal; provider: string; source: ExchangeRateSource; at: number }>();
const ratePending = new Map<string, Promise<{ rate: Decimal; provider: string; source: ExchangeRateSource; retrievedAt: Date } | null>>();

export const CURRENCY_METADATA: Record<string, { symbol: string; name: string; country?: string }> = {
  KES: { symbol: "KSh", name: "Kenyan Shilling", country: "Kenya" },
  NGN: { symbol: "₦", name: "Nigerian Naira", country: "Nigeria" },
  GHS: { symbol: "GH₵", name: "Ghanaian Cedi", country: "Ghana" },
  ZAR: { symbol: "R", name: "South African Rand", country: "South Africa" },
  TZS: { symbol: "TSh", name: "Tanzanian Shilling", country: "Tanzania" },
  EGP: { symbol: "E£", name: "Egyptian Pound", country: "Egypt" },
  XAF: { symbol: "FCFA", name: "Central African CFA", country: "Cameroon" },
  XOF: { symbol: "CFA", name: "West African CFA", country: "Ivory Coast" },
  USD: { symbol: "$", name: "US Dollar", country: "United States" },
  EUR: { symbol: "€", name: "Euro", country: "Eurozone" },
  GBP: { symbol: "£", name: "British Pound", country: "United Kingdom" },
  UGX: { symbol: "USh", name: "Ugandan Shilling", country: "Uganda" },
  RWF: { symbol: "RF", name: "Rwandan Franc", country: "Rwanda" },
};

export function isSupportedCurrencyCode(code: string): boolean {
  return Boolean(CURRENCY_METADATA[code.toUpperCase()]);
}

export function invalidateRateCache(base?: string, target?: string) {
  if (base && target) rateCache.delete(`${base.toUpperCase()}->${target.toUpperCase()}`);
  else rateCache.clear();
}

export async function getAutoSyncEnabled(): Promise<boolean> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: "exchange_rate_auto_sync" } });
    if (row) return row.value === "true";
  } catch {}
  return process.env.KORA_MOCK !== "true";
}

export async function setAutoSyncEnabled(enabled: boolean): Promise<boolean> {
  await prisma.systemSetting.upsert({
    where: { key: "exchange_rate_auto_sync" },
    update: { value: enabled ? "true" : "false" },
    create: { key: "exchange_rate_auto_sync", value: enabled ? "true" : "false" },
  });
  return enabled;
}

export function getCountryCurrency(code: string) {
  return getCountryConfig(code)?.currency || DEFAULT_COUNTRY.currency;
}
export function getSupportedPaymentMethods(countryCode: string): string[] {
  return getCountryConfig(countryCode)?.koraChannels || ["bank"];
}

export async function getExchangeRate(base: string, target: string): Promise<{ rate: Decimal; provider: string; source: ExchangeRateSource; retrievedAt: Date } | null> {
  const b = base.toUpperCase();
  const t = target.toUpperCase();
  if (b === t) return { rate: new Decimal(1), provider: "identity", source: "MANUAL", retrievedAt: new Date() };
  const key = `${b}->${t}`;
  const cached = rateCache.get(key);
  if (cached && Date.now() - cached.at < RATE_TTL_MS) {
    return { rate: cached.rate, provider: cached.provider || "cache", source: cached.source, retrievedAt: new Date(cached.at) };
  }
  if (ratePending.has(key)) return ratePending.get(key)!;
  const p = (async () => {
    try {
      const now = new Date();
      // M5 priority: Active MANUAL exchange rate takes precedence over AUTOMATIC
      const rows: any[] = await prisma.exchangeRate.findMany({
        where: {
          baseCurrency: b,
          targetCurrency: t,
          isActive: true,
          expiresAt: { gt: now },
          OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
        },
        orderBy: [{ retrievedAt: "desc" }],
        take: 10,
      });
      const row = rows.find((r) => r.source === "MANUAL") || rows[0];
      if (row) {
        const rate = new Decimal(row.rate.toString());
        if (rate.isFinite() && rate.gt(0)) {
          const src: ExchangeRateSource = row.source === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL";
          rateCache.set(key, { rate, provider: row.provider, source: src, at: row.retrievedAt.getTime() });
          return { rate, provider: row.provider, source: src, retrievedAt: row.retrievedAt };
        }
      }
    } catch {}

    const autoEnabled = await getAutoSyncEnabled();
    if (!autoEnabled) return null;

    const fetched = await fetchExternalExchangeRate(b, t);
    if (fetched) {
      rateCache.set(key, { rate: fetched.rate, provider: fetched.provider, source: "AUTOMATIC", at: fetched.retrievedAt.getTime() });
      try {
        const created = await prisma.exchangeRate.create({
          data: {
            baseCurrency: b,
            targetCurrency: t,
            rate: fetched.rate.toString() as any,
            source: "AUTOMATIC",
            provider: fetched.provider,
            effectiveAt: fetched.retrievedAt,
            retrievedAt: fetched.retrievedAt,
            expiresAt: new Date(Date.now() + RATE_TTL_MS),
            isActive: true,
          },
        });
        await prisma.exchangeRateHistory.create({
          data: {
            exchangeRateId: created.id,
            baseCurrency: b,
            targetCurrency: t,
            previousRate: null,
            newRate: fetched.rate.toString() as any,
            source: "AUTOMATIC",
            provider: fetched.provider,
            description: "Automatic rate retrieval",
          },
        });
      } catch {}
      return { ...fetched, source: "AUTOMATIC" as const };
    }
    return null;
  })();
  ratePending.set(key, p);
  try {
    return await p;
  } finally {
    ratePending.delete(key);
  }
}

export async function fetchExternalExchangeRate(base: string, target: string): Promise<{ rate: Decimal; provider: string; retrievedAt: Date } | null> {
  if (process.env.KORA_MOCK === "true") return null;
  try {
    const res = await fetch(`https://api.exchangerate.host/convert?from=${encodeURIComponent(base)}&to=${encodeURIComponent(target)}`, { next: { revalidate: 21600 } } as any);
    if (!res.ok) return null;
    const j: any = await res.json().catch(() => null);
    const rawRate = j?.info?.rate ?? j?.result;
    if (rawRate != null) {
      const dec = new Decimal(String(rawRate));
      if (dec.isFinite() && dec.gt(0)) {
        return { rate: dec, provider: "exchangerate.host", retrievedAt: new Date() };
      }
    }
  } catch {}
  return null;
}

export function convertPrice(baseAmount: string | number | Decimal, rate: Decimal): Decimal {
  return new Decimal(baseAmount).mul(rate);
}

export function roundCurrency(amount: Decimal, currency: string): Decimal {
  const zeroDecimal = ["XAF", "XOF", "UGX", "RWF", "JPY", "KRW"];
  if (zeroDecimal.includes(currency)) return amount.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  return amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function formatCurrency(amount: string | number | Decimal, currency: string): string {
  const symbol = CURRENCY_METADATA[currency]?.symbol || currency;
  const d = new Decimal(amount);
  const rounded = roundCurrency(d, currency);
  const places = ["XAF", "XOF", "UGX", "RWF", "JPY"].includes(currency) ? 0 : 2;
  const formatted = places === 0 ? rounded.toFixed(0) : rounded.toFixed(2);
  return `${symbol} ${Number(formatted).toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places })}`;
}

export async function getLocalizedPlanPrice(
  plan: { id: string; price: any; currency: string },
  countryCode: string
): Promise<{ amount: Decimal; currency: string; source: PricingSource; rateSource?: ExchangeRateSource; rate?: Decimal }> {
  const wanted = getCountryCurrency(countryCode);
  // 1) Active administrator-defined country-specific subscription price
  try {
    const regional: any = await prisma.regionalPlanPrice.findUnique({ where: { planId_countryCode: { planId: plan.id, countryCode: countryCode.toUpperCase() } } as any });
    if (regional && regional.isActive) {
      return { amount: new Decimal(regional.localizedPrice.toString()), currency: regional.currencyCode, source: "manual" };
    }
  } catch {}
  // 2) Active manually configured exchange rate > Valid automatically retrieved exchange rate
  const baseCurrency = plan.currency || "KES";
  if (wanted === baseCurrency) return { amount: new Decimal(plan.price.toString()), currency: wanted, source: "fallback" };
  const fx = await getExchangeRate(baseCurrency, wanted);
  if (fx && fx.rate.gt(0)) {
    const converted = convertPrice(plan.price.toString(), fx.rate);
    const rounded = roundCurrency(converted, wanted);
    return { amount: rounded, currency: wanted, source: "converted", rateSource: fx.source, rate: fx.rate };
  }
  // 3) Explicitly configured fallback pricing
  return { amount: new Decimal(plan.price.toString()), currency: baseCurrency, source: "fallback" };
}

export async function detectCountry(req: { headers: any; geo?: any; cookies?: any }): Promise<string> {
  // Priority 1: saved preference cookie
  const pref = req.cookies?.get?.("sd_country")?.value || req.cookies?.sd_country;
  if (pref && getCountryConfig(pref)) return pref.toUpperCase();
  // 2: profile country (passed via header or future user profile)
  const profile = req.headers?.get?.("x-user-country") || req.headers?.["x-user-country"];
  if (profile && getCountryConfig(profile)) return profile.toUpperCase();
  // 3: IP via Vercel/Railway geo
  const geoCountry = req.geo?.country || req.headers?.get?.("x-vercel-ip-country") || req.headers?.get?.("cf-ipcountry");
  if (geoCountry && getCountryConfig(geoCountry)) return geoCountry.toUpperCase();
  // 4: browser locale Accept-Language secondary
  const lang = req.headers?.get?.("accept-language") || req.headers?.["accept-language"] || "";
  const m = lang.match(/([A-Z]{2})/i);
  if (m) {
    const byLang: Record<string, string> = { en: "KE", fr: "CI", ar: "EG" };
    const guessed = byLang[m[1].toLowerCase()];
    if (guessed && getCountryConfig(guessed)) return guessed;
  }
  return DEFAULT_COUNTRY.code;
}
