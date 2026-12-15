import Decimal from "decimal.js";
import { prisma } from "./prisma";
import { COUNTRY_CURRENCIES, DEFAULT_COUNTRY, getCountryConfig } from "./country";

export type PricingSource = "manual" | "converted" | "fallback";

const RATE_TTL_MS = Number(process.env.EXCHANGE_RATE_TTL_MS || 1000 * 60 * 60 * 6); // 6h
const rateCache = new Map<string, { rate: Decimal; at: number }>();
const ratePending = new Map<string, Promise<{ rate: Decimal; provider: string; retrievedAt: Date } | null>>();

export function invalidateRateCache(base?: string, target?: string) {
  if (base && target) rateCache.delete(`${base}->${target}`);
  else rateCache.clear();
}

export function getCountryCurrency(code: string) {
  return getCountryConfig(code)?.currency || DEFAULT_COUNTRY.currency;
}
export function getSupportedPaymentMethods(countryCode: string): string[] {
  return getCountryConfig(countryCode)?.koraChannels || ["bank"];
}

export async function getExchangeRate(base: string, target: string): Promise<{ rate: Decimal; provider: string; retrievedAt: Date } | null> {
  if (base === target) return { rate: new Decimal(1), provider: "identity", retrievedAt: new Date() };
  const key = `${base}->${target}`;
  const cached = rateCache.get(key);
  if (cached && Date.now() - cached.at < RATE_TTL_MS) {
    return { rate: cached.rate, provider: "cache", retrievedAt: new Date(cached.at) };
  }
  if (ratePending.has(key)) return ratePending.get(key)!;
  const p = (async () => {
    try {
      const row: any = await prisma.exchangeRate.findFirst({
        where: { baseCurrency: base, targetCurrency: target, expiresAt: { gt: new Date() } },
        orderBy: { retrievedAt: "desc" },
      });
      if (row) {
        const rate = new Decimal(row.rate.toString());
        rateCache.set(key, { rate, at: row.retrievedAt.getTime() });
        return { rate, provider: row.provider, retrievedAt: row.retrievedAt };
      }
    } catch {}
    const fetched = await fetchKoraOrFallbackRate(base, target);
    if (fetched) {
      rateCache.set(key, { rate: fetched.rate, at: fetched.retrievedAt.getTime() });
      try {
        await prisma.exchangeRate.create({
          data: {
            baseCurrency: base,
            targetCurrency: target,
            rate: fetched.rate.toString() as any,
            provider: fetched.provider,
            retrievedAt: fetched.retrievedAt,
            expiresAt: new Date(Date.now() + RATE_TTL_MS),
          },
        });
      } catch {}
      return fetched;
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

async function fetchKoraOrFallbackRate(base: string, target: string): Promise<{ rate: Decimal; provider: string; retrievedAt: Date } | null> {
  // Prefer Kora currency conversion if configured (mock returns 1)
  if (process.env.KORA_MOCK === "true") return null; // let DB/manual handle in mock
  try {
    const baseUrl = (process.env.KORA_BASE_URL || "https://api.korapay.com").replace(/\/$/, "");
    const key = process.env.KORA_SECRET_KEY!;
    // Kora does not have a public generic FX endpoint; fall back to exchangerate.host
  } catch {}
  try {
    const res = await fetch(`https://api.exchangerate.host/convert?from=${base}&to=${target}`, { next: { revalidate: 21600 } } as any);
    const j: any = await res.json().catch(() => null);
    if (j?.result != null && j?.info?.rate) {
      return { rate: new Decimal(String(j.info.rate)), provider: "exchangerate.host", retrievedAt: new Date() };
    }
  } catch {}
  return null;
}

export function convertPrice(baseAmount: string | number | Decimal, rate: Decimal): Decimal {
  return new Decimal(baseAmount).mul(rate);
}

export function roundCurrency(amount: Decimal, currency: string): Decimal {
  const zeroDecimal = ["XAF", "XOF", "JPY", "KRW"];
  if (zeroDecimal.includes(currency)) return amount.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  return amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function formatCurrency(amount: string | number | Decimal, currency: string): string {
  const sym: Record<string, string> = { KES: "KSh", NGN: "₦", GHS: "GH₵", ZAR: "R", TZS: "TSh", EGP: "E£", XAF: "FCFA", XOF: "CFA" };
  const symbol = sym[currency] || currency;
  const d = new Decimal(amount);
  const rounded = roundCurrency(d, currency);
  const places = ["XAF", "XOF", "JPY"].includes(currency) ? 0 : 2;
  const formatted = places === 0 ? rounded.toFixed(0) : rounded.toFixed(2);
  return `${symbol} ${Number(formatted).toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places })}`;
}

export async function getLocalizedPlanPrice(plan: { id: string; price: any; currency: string }, countryCode: string): Promise<{ amount: Decimal; currency: string; source: PricingSource; rate?: Decimal }> {
  const wanted = getCountryCurrency(countryCode);
  // 1) manual override
  try {
    const regional: any = await prisma.regionalPlanPrice.findUnique({ where: { planId_countryCode: { planId: plan.id, countryCode: countryCode.toUpperCase() } } as any });
    if (regional && regional.isActive) {
      return { amount: new Decimal(regional.localizedPrice.toString()), currency: regional.currencyCode, source: "manual" };
    }
  } catch {}
  // 2) converted via rate KES -> wanted
  const baseCurrency = plan.currency || "KES";
  if (wanted === baseCurrency) return { amount: new Decimal(plan.price.toString()), currency: wanted, source: "fallback" };
  const fx = await getExchangeRate(baseCurrency, wanted);
  if (fx && fx.rate.gt(0)) {
    const converted = convertPrice(plan.price.toString(), fx.rate);
    const rounded = roundCurrency(converted, wanted);
    return { amount: rounded, currency: wanted, source: "converted", rate: fx.rate };
  }
  // 3) fallback: base price in base currency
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
