import { getRegionalConfig } from "./country-config";
import type { RegionalConfig, GeoDetectionSource } from "./geo.types";
import { DEFAULT_COUNTRY } from "../country";

export type GeoInitResult = {
  regional: RegionalConfig;
  source: GeoDetectionSource;
  ipCountry?: string | null;
};

const IP_CACHE_TTL_MS = 1000 * 60 * 60; // 1h
const ipCountryCache = new Map<string, { code: string | null; at: number }>();
const ipPending = new Map<string, Promise<string | null>>();

const DB_ENABLED_TTL_MS = 1000 * 60; // 60s
let dbEnabledCache: { map: Map<string, boolean>; at: number } | null = null;

function isPrivateIp(ip: string): boolean {
  const s = ip.trim().toLowerCase();
  if (!s || s === "::1" || s === "localhost" || s.startsWith("127.") || s.startsWith("10.") || s.startsWith("192.168.") || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80:")) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(s)) return true;
  return false;
}

export async function lookupIpCountry(ip: string | null | undefined): Promise<string | null> {
  if (!ip || isPrivateIp(ip)) return null;
  const key = ip.trim();
  const cached = ipCountryCache.get(key);
  if (cached && Date.now() - cached.at < IP_CACHE_TTL_MS) {
    return cached.code;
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
        ipCountryCache.set(key, { code: null, at: Date.now() });
        return null;
      }
      const text = (await res.text()).trim().toUpperCase();
      // Support either plain 2-letter text or JSON { country_code / country / countryCode }
      let code: string | null = null;
      if (/^[A-Z]{2}$/.test(text)) {
        code = text;
      } else {
        try {
          const j = JSON.parse(text);
          const raw = j.country_code || j.countryCode || j.country;
          if (typeof raw === "string" && /^[A-Z]{2}$/i.test(raw.trim())) code = raw.trim().toUpperCase();
        } catch {}
      }
      ipCountryCache.set(key, { code, at: Date.now() });
      return code;
    } catch {
      ipCountryCache.set(key, { code: null, at: Date.now() });
      return null;
    }
  })();

  ipPending.set(key, p);
  try {
    return await p;
  } finally {
    ipPending.delete(key);
  }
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
}): Promise<GeoInitResult> {
  const getH = (k: string) => {
    if ((req.headers as Headers)?.get) return (req.headers as Headers).get(k) || (req.headers as Headers).get(k.toLowerCase());
    return (req.headers as any)[k] || (req.headers as any)[k.toLowerCase()];
  };

  // 1. Valid saved user country preference (cookie or explicit user profile preference)
  const cookieHeader = getH("cookie");
  const pref = (req.cookies?.get?.("sd_country")?.value as string) || parseCookie(cookieHeader, "sd_country") || (req as any).cookies?.sd_country;
  if (pref) {
    const cfg = getRegionalConfig(pref);
    if (cfg) {
      return { regional: await applyAvailability(cfg), source: "preference", ipCountry: null };
    }
  }
  if (req.userCountry && req.userCountrySource === "preference") {
    const cfg = getRegionalConfig(req.userCountry);
    if (cfg) {
      return { regional: await applyAvailability(cfg), source: "preference", ipCountry: null };
    }
  }

  // 2. Current IP-based country detection (trusted proxy headers first, then IP geolocation provider)
  const headerIpCountry =
    getH("x-vercel-ip-country") ||
    getH("cf-ipcountry") ||
    getH("cloudfront-viewer-country") ||
    null;
  const detectedIpCountry = headerIpCountry && headerIpCountry !== "XX"
    ? headerIpCountry.toUpperCase()
    : await lookupIpCountry(req.ip);

  if (detectedIpCountry) {
    const cfg = getRegionalConfig(detectedIpCountry);
    if (cfg) {
      return { regional: await applyAvailability(cfg), source: "ip", ipCountry: detectedIpCountry };
    }
  }

  // 3. Existing verified account country
  if (req.userCountry) {
    const cfg = getRegionalConfig(req.userCountry);
    if (cfg) {
      return { regional: await applyAvailability(cfg), source: "profile" };
    }
  }

  // 4. Browser locale as a weak fallback
  const lang = getH("accept-language") || "";
  const m = lang.match(/([a-z]{2})[-_]([A-Z]{2})/i);
  if (m) {
    const cc = m[2].toUpperCase();
    const cfg = getRegionalConfig(cc);
    if (cfg) return { regional: await applyAvailability(cfg), source: "locale" };
  }

  // 5. Configured platform default country and currency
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
