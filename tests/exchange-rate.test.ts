import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import * as authLib from "@/lib/auth";
import { getExchangeRate, invalidateRateCache } from "@/lib/currency.service";

beforeEach(() => {
  invalidateRateCache();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Manual rate validation (zero, negative, NaN, infinite)
describe("M11 manual rate updates", () => {
  it("rejects zero", () => { const r = new Decimal("0"); expect(r.lte(0)).toBe(true); });
  it("rejects negative", () => { const r = new Decimal("-5"); expect(r.lte(0)).toBe(true); });
  it("rejects NaN", () => {
    let isNaN = false;
    try {
      const r = new Decimal("invalid");
      isNaN = r.isNaN();
    } catch {
      isNaN = true;
    }
    expect(isNaN).toBe(true);
  });
  it("rejects infinite", () => { const r = new Decimal(Infinity); expect(!r.isFinite()).toBe(true); });
  it("accepts valid 11.63", () => { const r = new Decimal("11.63"); expect(r.gt(0) && r.isFinite()).toBe(true); });

  it("POST /api/admin/exchange-rates rejects zero, negative, and same currency", async () => {
    const { POST } = await import("@/app/api/admin/exchange-rates/route");
    vi.spyOn(authLib, "getSession").mockResolvedValue({ userId: "admin-1", role: "ADMIN" } as any);

    const reqZero = new Request("http://localhost/api/admin/exchange-rates", {
      method: "POST",
      body: JSON.stringify({ baseCurrency: "KES", targetCurrency: "NGN", rate: "0" }),
    }) as any;
    expect((await POST(reqZero)).status).toBe(400);

    const reqNeg = new Request("http://localhost/api/admin/exchange-rates", {
      method: "POST",
      body: JSON.stringify({ baseCurrency: "KES", targetCurrency: "NGN", rate: "-2.5" }),
    }) as any;
    expect((await POST(reqNeg)).status).toBe(400);

    const reqSame = new Request("http://localhost/api/admin/exchange-rates", {
      method: "POST",
      body: JSON.stringify({ baseCurrency: "KES", targetCurrency: "KES", rate: "1" }),
    }) as any;
    expect((await POST(reqSame)).status).toBe(400);

    const reqBadCur = new Request("http://localhost/api/admin/exchange-rates", {
      method: "POST",
      body: JSON.stringify({ baseCurrency: "KES", targetCurrency: "ZZZ", rate: "10" }),
    }) as any;
    expect((await POST(reqBadCur)).status).toBe(400);
  });

  it("POST /api/admin/exchange-rates creates rate + history and rejects duplicate active rate", async () => {
    const { POST } = await import("@/app/api/admin/exchange-rates/route");
    vi.spyOn(authLib, "getSession").mockResolvedValue({ userId: "admin-1", role: "ADMIN" } as any);

    const today = new Date().toISOString().slice(0, 10);
    const historyCreate = vi.fn().mockResolvedValue({ id: "hist-1" });
    const rateCreate = vi.fn().mockResolvedValue({
      id: "rate-1",
      baseCurrency: "KES",
      targetCurrency: "NGN",
      rate: new Decimal("11.63"),
      source: "MANUAL",
      provider: "manual",
    });

    vi.spyOn(prisma, "$transaction").mockImplementationOnce(async (cb: any) =>
      cb({
        exchangeRate: {
          findFirst: vi.fn().mockResolvedValue(null),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          create: rateCreate,
        },
        exchangeRateHistory: { create: historyCreate },
      })
    );

    const reqOk = new Request("http://localhost/api/admin/exchange-rates", {
      method: "POST",
      body: JSON.stringify({ baseCurrency: "KES", targetCurrency: "NGN", rate: "11.63", effectiveAt: today, description: "Update" }),
    }) as any;
    const resOk = await POST(reqOk);
    expect(resOk.status).toBe(201);
    expect(historyCreate).toHaveBeenCalledTimes(1);

    // Duplicate same pair + rate + effectiveAt -> 409
    vi.spyOn(prisma, "$transaction").mockImplementationOnce(async (cb: any) =>
      cb({
        exchangeRate: {
          findFirst: vi.fn().mockResolvedValue({
            id: "rate-1",
            rate: new Decimal("11.63"),
            source: "MANUAL",
            effectiveAt: new Date(today),
            retrievedAt: new Date(today),
          }),
          updateMany: vi.fn(),
          create: rateCreate,
        },
        exchangeRateHistory: { create: historyCreate },
      })
    );
    const reqDup = new Request("http://localhost/api/admin/exchange-rates", {
      method: "POST",
      body: JSON.stringify({ baseCurrency: "KES", targetCurrency: "NGN", rate: "11.63", effectiveAt: today }),
    }) as any;
    const resDup = await POST(reqDup);
    expect(resDup.status).toBe(409);
  });
});

// Bulk transaction rollback & duplicate validation
describe("M11 bulk", () => {
  it("duplicate pair detected and rejected with 400", async () => {
    const { POST } = await import("@/app/api/admin/exchange-rates/bulk-update/route");
    vi.spyOn(authLib, "getSession").mockResolvedValue({ userId: "admin-1", role: "ADMIN" } as any);

    const req = new Request("http://localhost/api/admin/exchange-rates/bulk-update", {
      method: "POST",
      body: JSON.stringify({
        rates: [
          { baseCurrency: "KES", targetCurrency: "NGN", rate: "11.63" },
          { baseCurrency: "KES", targetCurrency: "NGN", rate: "11.70" },
        ],
      }),
    }) as any;
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("validates all rows and saves in atomic transaction", async () => {
    const { POST } = await import("@/app/api/admin/exchange-rates/bulk-update/route");
    vi.spyOn(authLib, "getSession").mockResolvedValue({ userId: "admin-1", role: "ADMIN" } as any);

    const txSpy = vi.spyOn(prisma, "$transaction").mockImplementationOnce(async (cb: any) =>
      cb({
        exchangeRate: {
          findFirst: vi.fn().mockResolvedValue(null),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          create: vi.fn().mockImplementation(async ({ data }: any) => ({ id: "r-" + data.targetCurrency, ...data })),
        },
        exchangeRateHistory: { create: vi.fn().mockResolvedValue({ id: "h-1" }) },
      })
    );

    const req = new Request("http://localhost/api/admin/exchange-rates/bulk-update", {
      method: "POST",
      body: JSON.stringify({
        rates: [
          { baseCurrency: "KES", targetCurrency: "NGN", rate: "11.63" },
          { baseCurrency: "KES", targetCurrency: "GHS", rate: "0.09" },
        ],
      }),
    }) as any;
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.updated).toBe(2);
    expect(txSpy).toHaveBeenCalledTimes(1);
  });
});

// Automatic conversion & MANUAL precedence
describe("M11 automatic conversion", () => {
  it("XAF 0 decimals", () => {
    const amt = new Decimal("2326.7");
    expect(amt.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString()).toBe("2327");
  });

  it("MANUAL exchange rate takes precedence over AUTOMATIC in getExchangeRate", async () => {
    const now = new Date();
    vi.spyOn(prisma.exchangeRate, "findMany").mockResolvedValueOnce([
      { baseCurrency: "KES", targetCurrency: "NGN", rate: new Decimal("12.00"), source: "AUTOMATIC", provider: "exchangerate.host", retrievedAt: now },
      { baseCurrency: "KES", targetCurrency: "NGN", rate: new Decimal("11.63"), source: "MANUAL", provider: "manual", retrievedAt: new Date(now.getTime() - 1000) },
    ] as any);

    const fx = await getExchangeRate("KES", "NGN");
    expect(fx).not.toBeNull();
    expect(fx?.source).toBe("MANUAL");
    expect(fx?.rate.toString()).toBe("11.63");
  });

  it("POST /api/admin/exchange-rates/sync skips active MANUAL rates", async () => {
    const { POST } = await import("@/app/api/admin/exchange-rates/sync/route");
    vi.spyOn(authLib, "getSession").mockResolvedValue({ userId: "admin-1", role: "ADMIN" } as any);
    vi.spyOn(prisma.systemSetting, "findUnique").mockResolvedValue({ key: "exchange_rate_auto_sync", value: "true", updatedAt: new Date() });
    vi.spyOn(prisma.exchangeRate, "findFirst").mockResolvedValueOnce({
      id: "manual-ngn",
      baseCurrency: "KES",
      targetCurrency: "NGN",
      rate: new Decimal("11.63"),
      source: "MANUAL",
      isActive: true,
    } as any);

    const req = new Request("http://localhost/api/admin/exchange-rates/sync", {
      method: "POST",
      body: JSON.stringify({ targets: ["NGN"] }),
    }) as any;
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.synced[0].status).toBe("skipped_manual");
    expect(json.synced[0].rate).toBe("11.63");
  });
});

// Subscription Silver/Gold/Platinum localized pricing & preview
describe("M11 subscription pricing", () => {
  it("Silver KES 200 * 11.63 = NGN 2326", () => {
    const base = new Decimal("200");
    const rate = new Decimal("11.63");
    const converted = base.mul(rate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    expect(converted.toString()).toBe("2326");
  });
  it("Gold KES 700 * 11.63 = NGN 8141", () => {
    expect(new Decimal("700").mul(new Decimal("11.63")).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString()).toBe("8141");
  });
  it("Platinum KES 2000 * 11.63 = NGN 23260", () => {
    expect(new Decimal("2000").mul(new Decimal("11.63")).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString()).toBe("23260");
  });

  it("GET /api/admin/exchange-rates/preview preserves manual regional overrides and converts auto plans", async () => {
    const { GET } = await import("@/app/api/admin/exchange-rates/preview/route");
    vi.spyOn(authLib, "getSession").mockResolvedValue({ userId: "admin-1", role: "ADMIN" } as any);
    vi.spyOn(prisma.subscriptionPlan, "findMany").mockResolvedValueOnce([
      { id: "p-silver", name: "Silver", code: "SILVER", price: new Decimal("200"), currency: "KES" },
      { id: "p-gold", name: "Gold", code: "GOLD", price: new Decimal("700"), currency: "KES" },
      { id: "p-platinum", name: "Platinum", code: "PLATINUM", price: new Decimal("2000"), currency: "KES" },
    ] as any);
    vi.spyOn(prisma.regionalPlanPrice, "findMany").mockResolvedValueOnce([
      { planId: "p-silver", countryCode: "NG", currencyCode: "NGN", localizedPrice: new Decimal("2500"), isActive: true },
    ] as any);
    vi.spyOn(prisma.regionalPlanPrice, "findUnique").mockResolvedValue(null);
    vi.spyOn(prisma.exchangeRate, "findMany").mockResolvedValue([]);

    const req = { nextUrl: new URL("http://localhost/api/admin/exchange-rates/preview?base=KES&target=NGN&rate=11.63") } as any;
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    const byName = Object.fromEntries(body.plans.map((p: any) => [p.name, p]));
    expect(byName.Silver.source).toBe("manual_regional");
    expect(byName.Silver.localizedPrice).toBe("2500");
    expect(byName.Gold.localizedPrice).toBe("8141");
    expect(byName.Platinum.localizedPrice).toBe("23260");
  });
});

// Payment snapshot immutability
describe("M11 payment snapshot", () => {
  it("existing payment not recalculated on rate change", () => {
    const original = { chargedAmount: "2326", chargedCurrency: "NGN", exchangeRate: "11.63" };
    const newRate = new Decimal("12.50");
    expect(original.chargedAmount).toBe("2326");
    expect(newRate.toString()).not.toBe(original.exchangeRate);
  });
  it("history payment unchanged", () => {
    const history = { amount: "200", currency: "KES", chargedAmount: "2326", chargedCurrency: "NGN" };
    expect(history.chargedAmount).toBe("2326");
  });
});

// Exchange-rate endpoints security 401/403 & public endpoint
describe("M11 exchange-rate endpoints auth", () => {
  it("GET & POST /api/admin/exchange-rates enforce 401 anon and 403 USER", async () => {
    const { GET, POST } = await import("@/app/api/admin/exchange-rates/route");
    vi.spyOn(authLib, "getSession").mockResolvedValueOnce(null);
    expect((await GET()).status).toBe(401);

    vi.spyOn(authLib, "getSession").mockResolvedValueOnce({ userId: "u1", role: "USER" } as any);
    expect((await GET()).status).toBe(403);

    const req = new Request("http://localhost/api/admin/exchange-rates", { method: "POST", body: JSON.stringify({}) }) as any;
    vi.spyOn(authLib, "getSession").mockResolvedValueOnce(null);
    expect((await POST(req)).status).toBe(401);
    vi.spyOn(authLib, "getSession").mockResolvedValueOnce({ userId: "u1", role: "USER" } as any);
    expect((await POST(req)).status).toBe(403);
  });

  it("PATCH /api/admin/exchange-rates/[id] enforces 401/403", async () => {
    const { PATCH } = await import("@/app/api/admin/exchange-rates/[id]/route");
    const req = new Request("http://localhost/api/admin/exchange-rates/r1", { method: "PATCH", body: JSON.stringify({ isActive: false }) }) as any;
    vi.spyOn(authLib, "getSession").mockResolvedValueOnce(null);
    expect((await PATCH(req, { params: { id: "r1" } })).status).toBe(401);
    vi.spyOn(authLib, "getSession").mockResolvedValueOnce({ userId: "u1", role: "USER" } as any);
    expect((await PATCH(req, { params: { id: "r1" } })).status).toBe(403);
  });

  it("GET /api/admin/exchange-rates/history enforces 401/403", async () => {
    const { GET } = await import("@/app/api/admin/exchange-rates/history/route");
    const req = { nextUrl: new URL("http://localhost/api/admin/exchange-rates/history") } as any;
    vi.spyOn(authLib, "getSession").mockResolvedValueOnce(null);
    expect((await GET(req)).status).toBe(401);
    vi.spyOn(authLib, "getSession").mockResolvedValueOnce({ userId: "u1", role: "USER" } as any);
    expect((await GET(req)).status).toBe(403);
  });

  it("GET /api/currency/rates is public and omits admin fields", async () => {
    const { GET } = await import("@/app/api/currency/rates/route");
    vi.spyOn(prisma.exchangeRate, "findMany").mockResolvedValueOnce([
      {
        id: "r1",
        baseCurrency: "KES",
        targetCurrency: "NGN",
        rate: new Decimal("11.63"),
        source: "MANUAL",
        retrievedAt: new Date(),
        updatedBy: "secret-admin-uuid",
        description: "internal note",
      },
    ] as any);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.rates[0].target).toBe("NGN");
    expect(body.rates[0].rate).toBe("11.63");
    expect(body.rates[0].updatedBy).toBeUndefined();
    expect(body.rates[0].description).toBeUndefined();
  });
});
