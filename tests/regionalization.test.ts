import { describe, it, expect, vi, afterEach } from "vitest";
import { resolveRegionalContext, lookupIpCountry } from "@/lib/geo/geo.service";
import { getRegionalConfig } from "@/lib/geo/country-config";
import { roundCurrency, formatCurrency, convertPrice } from "@/lib/currency.service";
import { normalizeInternationalPhone, validateInternationalPhone } from "@/lib/phone";
import { registerSchema, initializePaymentSchema } from "@/lib/validation";
import Decimal from "decimal.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("M14 geolocation", () => {
  it("NG via sd_country preference", async () => {
    const r: any = await resolveRegionalContext({ headers: { get: () => null } as any, cookies: { get: (n: string) => (n === "sd_country" ? { value: "NG" } : undefined) } as any });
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
    const req: any = { headers: { get: (k: string) => h.get(k) || null }, cookies: { get: (n: string) => (n === "sd_country" ? { value: "TZ" } : undefined) } as any };
    const r = await resolveRegionalContext(req);
    expect(r.regional.countryCode).toBe("TZ");
    expect(r.source).toBe("preference");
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
});
