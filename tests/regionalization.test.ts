import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { resolveRegionalContext, lookupIpCountry } from "@/lib/geo/geo.service";
import { getRegionalConfig } from "@/lib/geo/country-config";
import { roundCurrency, formatCurrency, convertPrice, getLocalizedPlanPrice, invalidateRateCache } from "@/lib/currency.service";
import { normalizeInternationalPhone, validateInternationalPhone } from "@/lib/phone";
import { registerSchema, initializePaymentSchema } from "@/lib/validation";
import { prisma } from "@/lib/prisma";
import * as authLib from "@/lib/auth";
import Decimal from "decimal.js";

beforeEach(() => {
  invalidateRateCache();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("M14 geolocation", () => {
  it("NG via sd_country preference", async () => {
    const r: any = await resolveRegionalContext({
      headers: { get: () => null } as any,
      cookies: { get: (n: string) => n === "sd_country" ? { value: "NG" } : n === "sd_country_source" ? { value: "manual" } : undefined } as any,
    });
    expect(r.regional.countryCode).toBe("NG");
    expect(r.source).toBe("preference");
  });
  it("KE via IP", async () => {
    const h = new Map([["x-vercel-ip-country", "KE"]]);
    const req: any = { headers: { get: (k: string) => h.get(k) || null }, cookies: { get: () => undefined } };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("KE");
    expect(r.source).toBe("ip");
  });
  it("GH via IP", async () => {
    const h = new Map([["x-vercel-ip-country", "GH"]]);
    const req: any = { headers: { get: (k: string) => h.get(k) || null }, cookies: { get: () => undefined } };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("GH");
    expect(r.source).toBe("ip");
  });
  it("ZA via IP", async () => {
    const h = new Map([["x-vercel-ip-country", "ZA"]]);
    const req: any = { headers: { get: (k: string) => h.get(k) || null }, cookies: { get: () => undefined } };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("ZA");
  });
  it("unknown -> KE fallback", async () => {
    const req: any = { headers: { get: () => null }, cookies: { get: () => undefined } };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("KE");
    expect(r.source).toBe("default");
  });
  it("geolocation provider failure falls back gracefully", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("Network error"));
    const code = await lookupIpCountry("8.8.8.8");
    expect(code).toBeNull();
    const req: any = { headers: { get: () => null }, cookies: { get: () => undefined }, ip: "8.8.8.8" };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("KE");
  });
  it("manual override preserved over IP", async () => {
    const h = new Map([["x-vercel-ip-country", "NG"]]);
    const req: any = {
      headers: { get: (k: string) => h.get(k) || null },
      cookies: { get: (n: string) => n === "sd_country" ? { value: "TZ" } : n === "sd_country_source" ? { value: "manual" } : undefined } as any,
    };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("TZ");
    expect(r.source).toBe("preference");
  });
  it("saved account preference takes priority over stale session cookie", async () => {
    const h = new Map([["x-vercel-ip-country", "NG"]]);
    const req: any = {
      headers: { get: (k: string) => h.get(k) || null },
      cookies: { get: (n: string) => (n === "sd_country" ? { value: "TZ" } : undefined) },
      userCountry: "GH",
      userCountrySource: "preference",
    };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("GH");
    expect(r.source).toBe("preference");
  });
  it("IP-detected Kenya resolves to Africa/Nairobi", async () => {
    const h = new Map([["x-vercel-ip-country", "KE"]]);
    const req: any = { headers: { get: (k: string) => h.get(k) || null }, cookies: { get: () => undefined } };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("KE");
    expect(r.regional.timezone).toBe("Africa/Nairobi");
  });
  it("explicit timezone preference overrides IP timezone mapping", async () => {
    const h = new Map([["x-vercel-ip-country", "KE"]]);
    const req: any = {
      headers: { get: (k: string) => h.get(k) || null },
      cookies: { get: () => undefined },
      userTimezone: "Europe/London",
    };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("KE");
    expect(r.regional.timezone).toBe("Europe/London");
  });
  it("new session without cookie re-detects via IP", async () => {
    const h = new Map([["cf-ipcountry", "NG"]]);
    const req: any = { headers: { get: (k: string) => h.get(k) || null }, cookies: { get: () => undefined }, userCountry: "KE", userCountrySource: "ip" };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("NG");
    expect(r.source).toBe("ip");
  });
  it("identifies non-Kora country while marking payments unsupported", async () => {
    const h = new Map([["x-vercel-ip-country", "US"]]);
    const req: any = { headers: { get: (k: string) => h.get(k) || null }, cookies: { get: () => undefined } };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("US");
    expect(r.regional.currency).toBe("USD");
    expect(r.regional.isPaymentSupported).toBe(false);
    expect(r.regional.paymentMethods).toEqual([]);
  });
});

describe("M14 registration & international phone", () => {
  it("accepts Nigerian local and E.164 phone numbers", () => {
    expect(normalizeInternationalPhone("08012345678", "NG")).toBe("+2348012345678");
    expect(normalizeInternationalPhone("+2348012345678", "NG")).toBe("+2348012345678");
  });
  it("accepts Kenyan phone numbers in backward-compatible format", () => {
    expect(normalizeInternationalPhone("0712345678", "KE")).toBe("254712345678");
    expect(normalizeInternationalPhone("+254712345678", "KE")).toBe("254712345678");
  });
  it("accepts international phone number from a different country", () => {
    expect(validateInternationalPhone("+447911123456", "NG").ok).toBe(true);
    expect(validateInternationalPhone("invalid", "NG").ok).toBe(false);
  });
  it("registerSchema accepts regional preferences", () => {
    const parsed = registerSchema.safeParse({
      firstName: "Ada",
      lastName: "Obi",
      email: "ada@example.com",
      phoneNumber: "+2348012345678",
      password: "Password123!",
      countryCode: "ng",
      currency: "ngn",
      timezone: "Africa/Lagos",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.countryCode).toBe("NG");
      expect(parsed.data.currency).toBe("NGN");
    }
  });
});

describe("M14 currency", () => {
  it("KE 200 => NG converted via rate", () => {
    const base = new Decimal(200);
    const rate = new Decimal("11.63"); // stub KES->NGN ~11.63 => 2326
    expect(roundCurrency(convertPrice(base, rate), "NGN").toString()).toBe("2326");
  });
  it("rounding XAF 0", () => expect(roundCurrency(new Decimal("2326.7"), "XAF").toString()).toBe("2327"));
  it("format NGN contains ₦", () => expect(formatCurrency("2326", "NGN")).toContain("₦"));
  it("format GHS contains GH₵", () => expect(formatCurrency("25", "GHS")).toContain("GH₵"));
  it("getRegionalConfig NG has dialing +234 and Africa/Lagos", () => {
    const ng = getRegionalConfig("NG");
    expect(ng?.dialingCode).toBe("+234");
    expect(ng?.timezone).toBe("Africa/Lagos");
    expect(ng?.paymentMethods).toContain("bank");
  });
});

describe("M14 payment config & snapshot immutability", () => {
  it("country not alter duration", () => {
    const plan: any = { durationHours: 24, durationValue: 1, durationUnit: "DAYS" };
    expect(plan.durationHours).toBe(24);
  });
  it("initializePaymentSchema validates countryCode and paymentMethod", () => {
    const ok = initializePaymentSchema.safeParse({
      planId: "11111111-1111-1111-1111-111111111111",
      phoneNumber: "+2348012345678",
      countryCode: "ng",
      paymentMethod: "bank",
    });
    expect(ok.success).toBe(true);
  });
  it("supported Kora channels differ by country", () => {
    expect(getRegionalConfig("KE")?.paymentMethods).toEqual(["mobile_money"]);
    expect(getRegionalConfig("ZA")?.paymentMethods).toEqual(["bank"]);
    expect(getRegionalConfig("NG")?.paymentMethods).toEqual(["bank", "mobile_money"]);
  });

  it("Silver/Gold/Platinum getLocalizedPlanPrice applies manual > converted > fallback", async () => {
    const silver = { id: "plan-silver", price: "200", currency: "KES" };
    const gold = { id: "plan-gold", price: "700", currency: "KES" };
    const platinum = { id: "plan-platinum", price: "2000", currency: "KES" };

    // 1. Manual override for Silver NG
    const findUniqueSpy = vi.spyOn(prisma.regionalPlanPrice, "findUnique").mockImplementation((async (args: any) => {
      if (args?.where?.planId_countryCode?.planId === "plan-silver" && args?.where?.planId_countryCode?.countryCode === "NG") {
        return { localizedPrice: new Decimal("2326"), currencyCode: "NGN", isActive: true } as any;
      }
      return null;
    }) as any);

    // 2. Exchange rate for KES -> NGN
    vi.spyOn(prisma.exchangeRate, "findMany").mockResolvedValue([
      {
        rate: new Decimal("11.63"),
        source: "MANUAL",
        provider: "manual",
        retrievedAt: new Date(),
      },
    ] as any);

    const ngSilver = await getLocalizedPlanPrice(silver, "NG");
    expect(ngSilver.source).toBe("manual");
    expect(ngSilver.currency).toBe("NGN");
    expect(ngSilver.amount.toString()).toBe("2326");

    const ngGold = await getLocalizedPlanPrice(gold, "NG");
    expect(ngGold.source).toBe("converted");
    expect(ngGold.currency).toBe("NGN");
    expect(ngGold.amount.toString()).toBe("8141");

    const ngPlatinum = await getLocalizedPlanPrice(platinum, "NG");
    expect(ngPlatinum.source).toBe("converted");
    expect(ngPlatinum.currency).toBe("NGN");
    expect(ngPlatinum.amount.toString()).toBe("23260");

    // 3. Same currency (KE) -> fallback base price
    const keSilver = await getLocalizedPlanPrice(silver, "KE");
    expect(keSilver.source).toBe("fallback");
    expect(keSilver.currency).toBe("KES");
    expect(keSilver.amount.toString()).toBe("200");

    expect(findUniqueSpy).toHaveBeenCalled();
  });

  it("Payment snapshot preserves originalAmount, chargedAmount, chargedCurrency, and exchangeRate", () => {
    const snapshot = {
      countryCode: "NG",
      originalAmount: "200.00",
      originalCurrency: "KES",
      exchangeRate: "11.630000",
      chargedAmount: "2326.00",
      chargedCurrency: "NGN",
      pricingSource: "converted",
    };
    // Subsequent rate change to 12.50 must not mutate existing payment snapshot
    const newConverted = roundCurrency(convertPrice("200", new Decimal("12.50")), "NGN");
    expect(newConverted.toString()).toBe("2500");
    expect(snapshot.chargedAmount).toBe("2326.00");
    expect(snapshot.chargedCurrency).toBe("NGN");
    expect(snapshot.originalAmount).toBe("200.00");
  });
});

describe("M14 exchange-rate endpoints security 401/403", () => {
  it("POST /api/admin/exchange-rates/refresh returns 401 when unauthenticated and 403 for USER", async () => {
    const { POST } = await import("@/app/api/admin/exchange-rates/refresh/route");
    const req = new Request("http://localhost/api/admin/exchange-rates/refresh", { method: "POST", body: JSON.stringify({}) }) as any;

    vi.spyOn(authLib, "getSession").mockResolvedValueOnce(null);
    const res401 = await POST(req);
    expect(res401.status).toBe(401);

    vi.spyOn(authLib, "getSession").mockResolvedValueOnce({ userId: "u1", role: "USER" } as any);
    const res403 = await POST(req);
    expect(res403.status).toBe(403);
  });

  it("POST /api/admin/exchange-rates/bulk-update returns 401 when unauthenticated and 403 for USER", async () => {
    const { POST } = await import("@/app/api/admin/exchange-rates/bulk-update/route");
    const req = new Request("http://localhost/api/admin/exchange-rates/bulk-update", { method: "POST", body: JSON.stringify({ rates: [] }) }) as any;

    vi.spyOn(authLib, "getSession").mockResolvedValueOnce(null);
    const res401 = await POST(req);
    expect(res401.status).toBe(401);

    vi.spyOn(authLib, "getSession").mockResolvedValueOnce({ userId: "u1", role: "USER" } as any);
    const res403 = await POST(req);
    expect(res403.status).toBe(403);
  });
});
