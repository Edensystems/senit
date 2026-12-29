import { getRegionalConfig } from "./country-config";
import type { RegionalConfig, GeoDetectionSource } from "./geo.types";
import { DEFAULT_COUNTRY } from "../country";

export type GeoInitResult = {
  regional: RegionalConfig;
  source: GeoDetectionSource;
  ipCountry?: string | null;
};

const IP_CACHE_TTL_MS = 1000 * 60 * 60; // 1h
const ipLocalizationCache = new Map<string, { countryCode: string | null; timezone: string | null; at: number }>();
const ipPending = new Map<string, Promise<{ countryCode: string | null; timezone: string | null }>>();

const DB_ENABLED_TTL_MS = 1000 * 60; // 60s
let dbEnabledCache: { map: Map<string, boolean>; at: number } | null = null;

function isPrivateIp(ip: string): boolean {
  const s = ip.trim().toLowerCase();
  if (!s || s === "::1" || s === "localhost" || s.startsWith("127.") || s.startsWith("10.") || s.startsWith("192.168.") || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80:")) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(s)) return true;
  return false;
}

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone }).format();
    return true;
  } catch {
    return false;
  }
}

export async function lookupIpLocalization(ip: string | null | undefined): Promise<{ countryCode: string | null; timezone: string | null }> {
  if (!ip || isPrivateIp(ip)) return { countryCode: null, timezone: null };
  const key = ip.trim();
  const cached = ipLocalizationCache.get(key);
  if (cached && Date.now() - cached.at < IP_CACHE_TTL_MS) {
    return { countryCode: cached.countryCode, timezone: cached.timezone };
  }
  if (ipPending.has(key)) return ipPending.get(key)!;

  const p = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const endpoint = process.env.GEO_IP_PROVIDER_URL
        ? process.env.GEO_IP_PROVIDER_URL.replace("{ip}", encodeURIComponent(key))
        : `https://ipapi.co/${encodeURIComponent(key)}/country/`;
      const res = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
      clearTimeout(timer);
      if (!res.ok) {
        ipLocalizationCache.set(key, { countryCode: null, timezone: null, at: Date.now() });
        return { countryCode: null, timezone: null };
      }
      const text = (await res.text()).trim().toUpperCase();
      // Support either plain 2-letter text or JSON { country_code / country / countryCode }
      let code: string | null = null;
      let timezone: string | null = null;
      if (/^[A-Z]{2}$/.test(text)) {
        code = text;
      } else {
        try {
          const j = JSON.parse(text);
          const raw = j.country_code || j.countryCode || j.country;
          if (typeof raw === "string" && /^[A-Z]{2}$/i.test(raw.trim())) code = raw.trim().toUpperCase();
          const rawTimezone = j.timezone || j.time_zone;
          if (typeof rawTimezone === "string" && isValidTimezone(rawTimezone)) timezone = rawTimezone;
        } catch {}
      }
      ipLocalizationCache.set(key, { countryCode: code, timezone, at: Date.now() });
      return { countryCode: code, timezone };
    } catch {
      ipLocalizationCache.set(key, { countryCode: null, timezone: null, at: Date.now() });
      return { countryCode: null, timezone: null };
    }
  })();

  ipPending.set(key, p);
  try {
    return await p;
  } finally {
    ipPending.delete(key);
  }
}

export async function lookupIpCountry(ip: string | null | undefined): Promise<string | null> {
  return (await lookupIpLocalization(ip)).countryCode;
}

export async function getCountryEnabledMap(): Promise<Map<string, boolean>> {
  if (dbEnabledCache && Date.now() - dbEnabledCache.at < DB_ENABLED_TTL_MS) {
    return dbEnabledCache.map;
  }
  const map = new Map<string, boolean>();
  try {
    const { prisma } = await import("../prisma");
    const rows = await prisma.countryCurrency.findMany({ select: { countryCode: true, isEnabled: true } });
    for (const r of rows) map.set(r.countryCode.toUpperCase(), r.isEnabled);
    dbEnabledCache = { map, at: Date.now() };
  } catch {
    // Graceful fallback if DB is unreachable
  }
  return map;
}

export function clearCountryEnabledCache() {
  dbEnabledCache = null;
}

async function applyAvailability(cfg: RegionalConfig): Promise<RegionalConfig> {
  if (!cfg.isPaymentSupported) return cfg;
  const enabledMap = await getCountryEnabledMap();
  if (enabledMap.has(cfg.countryCode)) {
    const enabled = enabledMap.get(cfg.countryCode)!;
    return { ...cfg, isEnabled: enabled, isPaymentSupported: enabled && cfg.paymentMethods.length > 0 };
  }
  return cfg;
}

function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  const m = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export async function resolveRegionalContext(req: {
  headers: Headers | Record<string, string>;
  cookies?: any;
  ip?: string | null;
  userCountry?: string | null;
  userCountrySource?: string | null;
  userTimezone?: string | null;
}): Promise<GeoInitResult> {
  const getH = (k: string) => {
    if ((req.headers as Headers)?.get) return (req.headers as Headers).get(k) || (req.headers as Headers).get(k.toLowerCase());
    return (req.headers as any)[k] || (req.headers as any)[k.toLowerCase()];
  };

  // 1. Explicit account preference takes priority over temporary/session detection.
  if (req.userCountry && req.userCountrySource === "preference") {
    const cfg = getRegionalConfig(req.userCountry);
    if (cfg) {
      const timezone = req.userTimezone && isValidTimezone(req.userTimezone) ? req.userTimezone : cfg.timezone;
      const regional = timezone === cfg.timezone ? cfg : { ...cfg, timezone };
      return { regional: await applyAvailability(regional), source: "preference", ipCountry: null };
    }
  }

  // 2. Valid explicitly selected session/cookie preference.
  const cookieHeader = getH("cookie");
  const cookieSource = (req.cookies?.get?.("sd_country_source")?.value as string) || parseCookie(cookieHeader, "sd_country_source");
  const pref = cookieSource === "manual"
    ? ((req.cookies?.get?.("sd_country")?.value as string) || parseCookie(cookieHeader, "sd_country") || (req as any).cookies?.sd_country)
    : null;
  if (pref) {
    const cfg = getRegionalConfig(pref);
    if (cfg) {
      return { regional: await applyAvailability(cfg), source: "preference", ipCountry: null };
    }
  }

  // 3. Current IP-based country detection (trusted proxy headers first, then IP geolocation provider)
  const headerIpCountry =
    getH("x-vercel-ip-country") ||
    getH("cf-ipcountry") ||
    getH("cloudfront-viewer-country") ||
    null;
  const headerIpTimezone = getH("x-vercel-ip-timezone") || getH("cf-timezone") || null;
  const ipLocalization = headerIpCountry && headerIpCountry !== "XX"
    ? {
        countryCode: headerIpCountry.toUpperCase(),
        timezone: headerIpTimezone && isValidTimezone(headerIpTimezone) ? headerIpTimezone : null,
      }
    : await lookupIpLocalization(req.ip);
  const detectedIpCountry = ipLocalization.countryCode;

  if (detectedIpCountry) {
    const cfg = getRegionalConfig(detectedIpCountry);
    if (cfg) {
      const timezone = req.userTimezone && isValidTimezone(req.userTimezone)
        ? req.userTimezone
        : ipLocalization.timezone && isValidTimezone(ipLocalization.timezone)
          ? ipLocalization.timezone
          : cfg.timezone;
      const regional = timezone === cfg.timezone ? cfg : { ...cfg, timezone };
      return {
        regional: await applyAvailability(regional),
        source: req.userTimezone ? "preference" : "ip",
        ipCountry: detectedIpCountry,
      };
    }
  }

  // 4. Existing account country when it was not explicitly user-selected.
  if (req.userCountry) {
    const cfg = getRegionalConfig(req.userCountry);
    if (cfg) {
      const timezone = req.userTimezone && isValidTimezone(req.userTimezone) ? req.userTimezone : cfg.timezone;
      const regional = timezone === cfg.timezone ? cfg : { ...cfg, timezone };
      return { regional: await applyAvailability(regional), source: "profile" };
    }
  }

  // 5. Browser locale as a weak fallback
  const lang = getH("accept-language") || "";
  const m = lang.match(/([a-z]{2})[-_]([A-Z]{2})/i);
  if (m) {
    const cc = m[2].toUpperCase();
    const cfg = getRegionalConfig(cc);
    if (cfg) return { regional: await applyAvailability(cfg), source: "locale" };
  }

  // 6. Configured platform default country and currency
  const def = getRegionalConfig(DEFAULT_COUNTRY.code)!;
  return { regional: await applyAvailability(def), source: "default" };
}

export function formatCurrency(amount: string | number, regional: RegionalConfig): string {
  const n = typeof amount === "string" ? Number(amount) : amount;
  const decimals = regional.currencyDecimals;
  const formatted = n.toLocaleString(regional.currencyLocale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${regional.currencySymbol} ${formatted}`;
}
export function formatDate(date: Date | string, regional: RegionalConfig): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(regional.currencyLocale, { timeZone: regional.timezone });
}
export function formatDateTime(date: Date | string, regional: RegionalConfig): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString(regional.currencyLocale, { timeZone: regional.timezone });
}
export function formatPhoneNumber(phone: string, regional: RegionalConfig): string {
  // keep as-is, but prefix dialing code if missing +
  if (phone.startsWith("+")) return phone;
  if (phone.startsWith("0")) return regional.dialingCode + phone.slice(1);
  if (phone.startsWith(regional.dialingCode.replace("+", ""))) return "+" + phone;
  return phone;
}
