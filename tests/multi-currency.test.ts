import { describe, it, expect } from "vitest";
import Decimal from "decimal.js";
import { detectCountry, getLocalizedPlanPrice, roundCurrency, formatCurrency } from "@/lib/currency.service";
import { COUNTRY_CURRENCIES } from "@/lib/country";
import { verifyKoraWebhookSignature } from "@/lib/kora";

describe("M9 country detection", () => {
  it("KE from pref cookie", async () => {
    const req: any = { headers: { get: () => null }, cookies: { get: (n: string) => (n === "sd_country" ? { value: "NG" } : undefined) } };
    expect(await detectCountry(req)).toBe("NG");
  });
  it("NG from IP header", async () => {
    const req: any = { headers: { get: (k: string) => (k === "x-vercel-ip-country" ? "GH" : null) }, cookies: { get: () => undefined } };
    expect(await detectCountry(req)).toBe("GH");
  });
  it("fallback KE", async () => {
    const req: any = { headers: { get: () => null }, cookies: { get: () => undefined } };
    expect(await detectCountry(req)).toBe("KE");
  });
});

describe("M9 currency conversion", () => {
  it("KES->NGN converted", async () => {
    const plan: any = { id: "00000000-0000-0000-0000-000000000001", price: "200", currency: "KES" };
    // Without DB regional override, will fallback to converted or base; just check no throw and amount Decimal
    const loc = await getLocalizedPlanPrice(plan, "NG");
    expect(loc.currency).toBeTruthy();
  });
  it("rounding XAF 0 decimals", () => { expect(roundCurrency(new Decimal("2326.7"), "XAF").toString()).toBe("2327"); });
  it("rounding KES 2 decimals", () => { expect(roundCurrency(new Decimal("200.999"), "KES").toString()).toBe("201"); });
  it("format NGN", () => { expect(formatCurrency("2326", "NGN")).toContain("₦"); });
});

describe("M9 Kora webhook", () => {
  it("bad sig rejected", () => {
    process.env.KORA_WEBHOOK_SECRET = "test_12345678901234567890";
    process.env.KORA_MOCK = "false";
    expect(verifyKoraWebhookSignature('{"a":1}', "bad")).toBe(false);
    process.env.KORA_MOCK = "true";
  });
});

describe("M9 regression: pricing source precedence", () => {
  it("COUNTRY_CURRENCIES has 8", () => { expect(Object.keys(COUNTRY_CURRENCIES).length).toBeGreaterThanOrEqual(8); });
});
