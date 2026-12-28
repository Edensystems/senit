import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import Decimal from "decimal.js";

// Hoisted mocks for Prisma & auth so all unit tests run deterministically with zero live charges
const { mockPrisma, state } = vi.hoisted(() => {
  const state = {
    payments: new Map<string, any>(),
    subscriptions: new Map<string, any>(),
    webhookEvents: new Map<string, any>(),
    countryConfigs: new Map<string, any>(),
    countryCurrencies: new Map<string, any>(),
    regionalPrices: new Map<string, any>(),
    exchangeRates: [] as any[],
    plans: new Map<string, any>(),
    users: new Map<string, any>(),
  };

  const mockPrisma: any = {
    payment: {
      create: vi.fn(async ({ data }: any) => {
        const id = data.id || `pay-${state.payments.size + 1}`;
        const row = { id, createdAt: new Date(), updatedAt: new Date(), ...data };
        state.payments.set(row.reference, row);
        return row;
      }),
      findUnique: vi.fn(async ({ where, include }: any) => {
        let found: any = null;
        if (where.reference) found = state.payments.get(where.reference) || null;
        else if (where.id) {
          for (const p of state.payments.values()) if (p.id === where.id) found = p;
        }
        if (!found) return null;
        if (include?.plan) {
          return { ...found, plan: state.plans.get(found.planId) || null };
        }
        return { ...found };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        let found: any = null;
        for (const p of state.payments.values()) {
          if ((where.id && p.id === where.id) || (where.reference && p.reference === where.reference)) {
            found = p;
            break;
          }
        }
        if (!found) throw new Error("Not found");
        Object.assign(found, data, { updatedAt: new Date() });
        return { ...found };
      }),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    subscription: {
      findFirst: vi.fn(async ({ where }: any) => {
        const matches = [...state.subscriptions.values()].filter(
          (s) => s.userId === where.userId && s.status === where.status && (!where.expiresAt?.gt || s.expiresAt > where.expiresAt.gt)
        );
        matches.sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime());
        return matches[0] || null;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        for (const s of state.subscriptions.values()) {
          if (where.paymentId && s.paymentId === where.paymentId) return { ...s };
          if (where.id && s.id === where.id) return { ...s };
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        for (const s of state.subscriptions.values()) {
          if (s.paymentId === data.paymentId) {
            const err: any = new Error("Unique constraint failed");
            err.code = "P2002";
            throw err;
          }
        }
        const id = `sub-${state.subscriptions.size + 1}`;
        const row = { id, createdAt: new Date(), updatedAt: new Date(), ...data };
        state.subscriptions.set(id, row);
        return { ...row };
      }),
    },
    paymentWebhookEvent: {
      create: vi.fn(async ({ data }: any) => {
        if (state.webhookEvents.has(data.eventReference)) {
          const err: any = new Error("Duplicate");
          err.code = "P2002";
          throw err;
        }
        const row = { id: `wh-${state.webhookEvents.size + 1}`, receivedAt: new Date(), ...data };
        state.webhookEvents.set(data.eventReference, row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = state.webhookEvents.get(where.eventReference);
        if (row) Object.assign(row, data);
        return row;
      }),
    },
    countryPaymentConfig: {
      findUnique: vi.fn(async ({ where }: any) => state.countryConfigs.get(where.countryCode) || null),
      upsert: vi.fn(async ({ where, update, create }: any) => {
        const existing = state.countryConfigs.get(where.countryCode);
        const row = existing
          ? { ...existing, ...update, updatedAt: new Date() }
          : { id: `cfg-${where.countryCode}`, createdAt: new Date(), updatedAt: new Date(), ...create };
        state.countryConfigs.set(where.countryCode, row);
        return row;
      }),
    },
    countryCurrency: {
      findUnique: vi.fn(async ({ where }: any) => state.countryCurrencies.get(where.countryCode) || null),
      findMany: vi.fn(async () => [...state.countryCurrencies.values()]),
      upsert: vi.fn(async ({ where, update, create }: any) => {
        const existing = state.countryCurrencies.get(where.countryCode);
        const row = existing ? { ...existing, ...update } : { ...create };
        state.countryCurrencies.set(where.countryCode, row);
        return row;
      }),
    },
    regionalPlanPrice: {
      findUnique: vi.fn(async ({ where }: any) => {
        const key = `${where.planId_countryCode.planId}:${where.planId_countryCode.countryCode}`;
        return state.regionalPrices.get(key) || null;
      }),
    },
    exchangeRate: {
      findMany: vi.fn(async ({ where }: any) => {
        return state.exchangeRates.filter(
          (r) => r.baseCurrency === where.baseCurrency && r.targetCurrency === where.targetCurrency && r.isActive
        );
      }),
    },
    systemSetting: {
      findUnique: vi.fn(async () => ({ key: "exchange_rate_auto_sync", value: "false" })),
    },
    subscriptionPlan: {
      findUnique: vi.fn(async ({ where }: any) => state.plans.get(where.id) || null),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => state.users.get(where.id) || null),
    },
    $transaction: vi.fn(async (cb: any) => cb(mockPrisma)),
  };

  return { mockPrisma, state };
});

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import { toSubunits, fromSubunits, validateMinimumAmount } from "@/lib/payments/currency-subunits";
import { createPaystackResultCallbackUrl, getAppBaseUrl } from "@/lib/payments/app-url";
import { PaystackAdapter, verifyPaystackWebhookSignature } from "@/lib/payments/paystack.adapter";
import { initializeOrchestratedPayment, verifyAndFulfillPayment } from "@/lib/payments/orchestrator";
import {
  getCountryPaymentConfig,
  updateCountryPaymentConfig,
  getEligibleGatewaysForCountry,
} from "@/lib/payments/country-config.service";
import { getLocalizedPlanPrice, invalidateRateCache } from "@/lib/currency.service";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { POST as paystackWebhookPost } from "@/app/api/payments/paystack/webhook/route";
import { NextRequest } from "next/server";

const originalEnv = { ...process.env };
const originalFetch = global.fetch;

const TEST_USER = { id: "user-1", email: "alice@example.com", phoneNumber: "+254712345678" };
const OTHER_USER = { id: "user-2", email: "bob@example.com", phoneNumber: "+254799999999" };
const GOLD_PLAN = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Gold",
  code: "GOLD",
  price: new Decimal("700.00"),
  currency: "KES",
  durationHours: 168,
  durationValue: 7,
  durationUnit: "DAYS",
  isActive: true,
};

beforeEach(() => {
  process.env = {
    ...originalEnv,
    KORA_MOCK: "true",
    KORA_SECRET_KEY: "mock",
    PAYSTACK_MOCK: "false",
    PAYSTACK_SECRET_KEY: "sk_test_unit_secret_12345",
    PAYSTACK_WEBHOOK_SECRET: "sk_test_unit_secret_12345",
    PAYSTACK_ENVIRONMENT: "test",
    PAYSTACK_SUPPORTED_CURRENCIES: "NGN,GHS,ZAR,KES,USD,XOF",
    APP_BASE_URL: "https://scoredash.example.com",
  };
  state.payments.clear();
  state.subscriptions.clear();
  state.webhookEvents.clear();
  state.countryConfigs.clear();
  state.countryCurrencies.clear();
  state.regionalPrices.clear();
  state.exchangeRates = [];
  state.plans.clear();
  state.users.clear();
  state.plans.set(GOLD_PLAN.id, GOLD_PLAN);
  state.users.set(TEST_USER.id, TEST_USER);
  state.users.set(OTHER_USER.id, OTHER_USER);
  invalidateRateCache();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  process.env = { ...originalEnv };
  global.fetch = originalFetch;
});

function makeWebhookReq(bodyObj: unknown, secret = "sk_test_unit_secret_12345", customSig?: string) {
  const raw = JSON.stringify(bodyObj);
  const sig = customSig !== undefined ? customSig : crypto.createHmac("sha512", secret).update(raw).digest("hex");
  return new NextRequest("https://scoredash.example.com/api/payments/paystack/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-paystack-signature": sig,
    },
    body: raw,
  });
}

describe("Currency subunit precision rules", () => {
  it("converts 2-decimal currencies (KES, NGN, GHS, ZAR) accurately using Decimal arithmetic", () => {
    expect(toSubunits("700.00", "KES")).toBe(70000);
    expect(toSubunits("19.99", "USD")).toBe(1999);
    expect(fromSubunits(70000, "KES")).toBe("700.00");
    expect(fromSubunits(1999, "USD")).toBe("19.99");
  });

  it("does NOT multiply zero-decimal currencies (XOF, XAF, UGX, RWF) by 100", () => {
    expect(toSubunits("2500", "XOF")).toBe(2500);
    expect(toSubunits("1500", "XAF")).toBe(1500);
    expect(fromSubunits(2500, "XOF")).toBe("2500");
  });

  it("rejects unsupported currencies and below-minimum amounts", () => {
    expect(() => toSubunits("100", "ZZZ")).toThrow(/Unsupported currency/);
    expect(validateMinimumAmount("0.01", "NGN").ok).toBe(false);
    expect(validateMinimumAmount("500", "NGN").ok).toBe(true);
  });
});

describe("Payment callback URL configuration", () => {
  it("uses the configured production origin and URL-encodes the reference", () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.APP_BASE_URL = "https://www.sportstips.space/";
    process.env.NEXT_PUBLIC_APP_URL = "https://localhost:8080/payment/result?ref=wrong";

    expect(getAppBaseUrl()).toBe("https://www.sportstips.space");

    const callback = new URL(createPaystackResultCallbackUrl("SD 1&2"));
    expect(callback.origin).toBe("https://www.sportstips.space");
    expect(callback.pathname).toBe("/payment/result");
    expect(callback.searchParams.get("ref")).toBe("SD 1&2");
    expect(callback.searchParams.get("provider")).toBe("PAYSTACK");
    expect(callback.search).toContain("SD+1%262");
  });

  it.each([
    ["missing", ""],
    ["non-HTTPS", "http://payments.example.com"],
    ["localhost", "https://localhost:8080"],
    ["path and query", "https://payments.example.com/payment/result?ref=wrong"],
    ["invalid", "not a URL"],
  ])("rejects a %s production base URL", (_description, appBaseUrl) => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.APP_BASE_URL = appBaseUrl;
    process.env.NEXT_PUBLIC_APP_URL = "https://localhost:8080/payment/result?ref=wrong";

    expect(() => getAppBaseUrl()).toThrow(/APP_BASE_URL/);
  });

  it("continues using the configured localhost URL during development", () => {
    vi.stubEnv("NODE_ENV", "development");
    process.env.APP_BASE_URL = "";
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3001/";

    expect(getAppBaseUrl()).toBe("http://localhost:3001");
  });
});

describe("Paystack adapter & backend verification", () => {
  it("initializes Paystack hosted checkout successfully with subunits and metadata", async () => {
    const adapter = new PaystackAdapter();
    let sentCallbackUrl = "";
    global.fetch = vi.fn(async (_url, init: any) => {
      const sent = JSON.parse(init.body);
      sentCallbackUrl = sent.callback_url;
      expect(sent.amount).toBe(70000);
      expect(sent.currency).toBe("KES");
      expect(sent.email).toBe(TEST_USER.email);
      expect(sent.channels).toEqual(["card", "mobile_money"]);
      return new Response(
        JSON.stringify({
          status: true,
          message: "Authorization URL created",
          data: {
            authorization_url: "https://checkout.paystack.com/abc123",
            access_code: "acc_123",
            reference: sent.reference,
          },
        }),
        { status: 200 }
      );
    }) as any;

    const initParams: Parameters<typeof adapter.initialize>[0] & { callbackUrl: string } = {
      reference: "SD-20261218-TEST0001",
      amount: "700.00",
      amountInSubunits: 70000,
      currency: "KES",
      email: TEST_USER.email,
      channels: ["card", "mobile_money"],
      callbackUrl: "https://untrusted.example/override",
      metadata: { userId: TEST_USER.id, subscriptionPlanId: GOLD_PLAN.id },
    };
    const res = await adapter.initialize(initParams);

    expect(res.ok).toBe(true);
    expect(res.checkoutUrl).toBe("https://checkout.paystack.com/abc123");
    expect(res.providerReference).toBe("SD-20261218-TEST0001");
    expect(sentCallbackUrl).toBe(
      "https://scoredash.example.com/payment/result?ref=SD-20261218-TEST0001&provider=PAYSTACK"
    );
  });

  it("uses the generated callback URL directly in mock mode", async () => {
    process.env.PAYSTACK_MOCK = "true";
    const adapter = new PaystackAdapter();

    const result = await adapter.initialize({
      reference: "SD-20261218-MOCK0001",
      amount: "700.00",
      amountInSubunits: 70000,
      currency: "KES",
      email: TEST_USER.email,
    });

    expect(result.checkoutUrl).toBe(
      "https://scoredash.example.com/payment/result?ref=SD-20261218-MOCK0001&provider=PAYSTACK"
    );
  });

  it("handles invalid Paystack initialization response gracefully", async () => {
    const adapter = new PaystackAdapter();
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ status: false, message: "Invalid key" }), { status: 401 })) as any;

    const res = await adapter.initialize({
      reference: "SD-20261218-FAIL01",
      amount: "700.00",
      amountInSubunits: 70000,
      currency: "KES",
      email: TEST_USER.email,
    });

    expect(res.ok).toBe(false);
    expect(res.error).toContain("Invalid key");
  });

  it("handles Paystack API timeout cleanly", async () => {
    const adapter = new PaystackAdapter();
    global.fetch = vi.fn(async () => {
      const err: any = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    }) as any;

    const res = await adapter.initialize({
      reference: "SD-20261218-TIMEOUT",
      amount: "700.00",
      amountInSubunits: 70000,
      currency: "KES",
      email: TEST_USER.email,
    });

    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/timed out/i);
  });

  it("validates official Paystack HMAC-SHA512 webhook signatures", () => {
    const payload = JSON.stringify({ event: "charge.success", data: { reference: "SD-1" } });
    const validSig = crypto.createHmac("sha512", "sk_test_unit_secret_12345").update(payload).digest("hex");
    expect(verifyPaystackWebhookSignature(payload, validSig)).toBe(true);
    expect(verifyPaystackWebhookSignature(payload, "bad_sig")).toBe(false);
    expect(verifyPaystackWebhookSignature(payload, null)).toBe(false);
  });
});

describe("Orchestrator, Webhooks & Subscription Activation", () => {
  async function enablePaystackInKenya() {
    await updateCountryPaymentConfig(
      "KE",
      {
        koraEnabled: true,
        paystackEnabled: true,
        defaultProvider: "PAYSTACK",
        koraChannels: ["mobile_money"],
        paystackChannels: ["card", "mobile_money"],
      },
      "admin-1"
    );
  }

  it("initializes & verifies Paystack payment and activates subscription once", async () => {
    await enablePaystackInKenya();

    let initializationCallbackUrl = "";
    global.fetch = vi.fn(async (url: any, init: any) => {
      const u = String(url);
      if (u.includes("/transaction/initialize")) {
        initializationCallbackUrl = JSON.parse(init.body).callback_url;
        return new Response(
          JSON.stringify({
            status: true,
            data: { authorization_url: "https://checkout.paystack.com/xyz", access_code: "xyz", reference: "mock" },
          }),
          { status: 200 }
        );
      }
      // Verify response
      const ref = u.split("/transaction/verify/")[1];
      return new Response(
        JSON.stringify({
          status: true,
          data: {
            id: 99001,
            status: "success",
            reference: ref,
            amount: 70000,
            currency: "KES",
            channel: "card",
            paid_at: new Date().toISOString(),
            metadata: { userId: TEST_USER.id, subscriptionPlanId: GOLD_PLAN.id },
          },
        }),
        { status: 200 }
      );
    }) as any;

    const init = await initializeOrchestratedPayment({
      user: TEST_USER,
      plan: GOLD_PLAN,
      countryCode: "KE",
      provider: "PAYSTACK",
    });
    expect(init.ok).toBe(true);
    if (!init.ok) return;
    const callbackUrl = new URL(initializationCallbackUrl);
    expect(callbackUrl.origin).toBe("https://scoredash.example.com");
    expect(callbackUrl.pathname).toBe("/payment/result");
    expect(callbackUrl.searchParams.get("ref")).toBe(init.reference);
    expect(state.payments.has(init.reference)).toBe(true);
    expect(callbackUrl.searchParams.get("provider")).toBe("PAYSTACK");

    // Webhook arrives before callback
    const whRes = await paystackWebhookPost(
      makeWebhookReq({ event: "charge.success", id: "evt_1", data: { reference: init.reference, status: "success" } })
    );
    expect(whRes.status).toBe(200);
    expect(state.subscriptions.size).toBe(1);
    const sub = [...state.subscriptions.values()][0];
    expect(sub.userId).toBe(TEST_USER.id);
    expect(sub.planId).toBe(GOLD_PLAN.id);
    expect(sub.status).toBe("ACTIVE");
    // Duration preserved: 7 days = 168h
    const diffHours = Math.round((sub.expiresAt.getTime() - sub.startsAt.getTime()) / 3600_000);
    expect(diffHours).toBe(168);

    // Duplicate webhook must NOT activate twice
    const dupRes = await paystackWebhookPost(
      makeWebhookReq({ event: "charge.success", id: "evt_1", data: { reference: init.reference, status: "success" } })
    );
    const dupJson = await dupRes.json();
    expect(dupJson.duplicate).toBe(true);
    expect(state.subscriptions.size).toBe(1);

    // Callback arriving after webhook must NOT activate twice
    const cbOutcome = await verifyAndFulfillPayment({
      reference: init.reference,
      expectedProvider: "PAYSTACK",
      source: "callback",
    });
    expect(cbOutcome.ok).toBe(true);
    expect(cbOutcome.already).toBe(true);
    expect(state.subscriptions.size).toBe(1);
  });

  it("handles callback arriving before webhook without duplicate fulfillment", async () => {
    await enablePaystackInKenya();

    global.fetch = vi.fn(async (url: any) => {
      const u = String(url);
      if (u.includes("/transaction/initialize")) {
        return new Response(
          JSON.stringify({ status: true, data: { authorization_url: "https://checkout.paystack.com/cb1", reference: "mock" } }),
          { status: 200 }
        );
      }
      const ref = u.split("/transaction/verify/")[1];
      return new Response(
        JSON.stringify({
          status: true,
          data: {
            id: 99002,
            status: "success",
            reference: ref,
            amount: 70000,
            currency: "KES",
            channel: "mobile_money",
            metadata: { userId: TEST_USER.id, subscriptionPlanId: GOLD_PLAN.id },
          },
        }),
        { status: 200 }
      );
    }) as any;

    const init = await initializeOrchestratedPayment({
      user: TEST_USER,
      plan: GOLD_PLAN,
      countryCode: "KE",
      provider: "PAYSTACK",
    });
    expect(init.ok).toBe(true);
    if (!init.ok) return;

    const cb = await verifyAndFulfillPayment({ reference: init.reference, expectedProvider: "PAYSTACK", source: "callback" });
    expect(cb.ok).toBe(true);
    expect(state.subscriptions.size).toBe(1);

    const wh = await paystackWebhookPost(
      makeWebhookReq({ event: "charge.success", id: "evt_2", data: { reference: init.reference } })
    );
    const whJson = await wh.json();
    expect(wh.status).toBe(200);
    expect(whJson.already).toBe(true);
    expect(state.subscriptions.size).toBe(1);
  });

  it("rejects invalid webhook signature with 401 and does not activate subscription", async () => {
    const res = await paystackWebhookPost(
      makeWebhookReq({ event: "charge.success", data: { reference: "SD-FAKE" } }, "sk_test_unit_secret_12345", "invalid_hex")
    );
    expect(res.status).toBe(401);
    expect(state.subscriptions.size).toBe(0);
  });

  it("rejects incorrect amount, incorrect currency, failed, pending, reversed, and wrong-user verification", async () => {
    await enablePaystackInKenya();

    // Seed a pending Paystack payment
    await mockPrisma.payment.create({
      data: {
        userId: TEST_USER.id,
        planId: GOLD_PLAN.id,
        provider: "PAYSTACK",
        reference: "SD-TEST-MISMATCH",
        amount: new Decimal("700.00"),
        amountInSubunits: 70000,
        chargedAmount: new Decimal("700.00"),
        chargedCurrency: "KES",
        currency: "KES",
        status: "PENDING",
      },
    });

    // 1. Incorrect amount
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ status: true, data: { status: "success", reference: "SD-TEST-MISMATCH", amount: 50000, currency: "KES" } }))
    ) as any;
    const amtRes = await verifyAndFulfillPayment({ reference: "SD-TEST-MISMATCH", expectedProvider: "PAYSTACK", source: "callback" });
    expect(amtRes.ok).toBe(false);
    expect(amtRes.code).toBe("AMOUNT_MISMATCH");
    expect(state.subscriptions.size).toBe(0);

    // Reset to PENDING and test incorrect currency
    state.payments.get("SD-TEST-MISMATCH").status = "PENDING";
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ status: true, data: { status: "success", reference: "SD-TEST-MISMATCH", amount: 70000, currency: "NGN" } }))
    ) as any;
    const curRes = await verifyAndFulfillPayment({ reference: "SD-TEST-MISMATCH", expectedProvider: "PAYSTACK", source: "callback" });
    expect(curRes.ok).toBe(false);
    expect(state.subscriptions.size).toBe(0);

    // Reset to PENDING and test another user's ownership attempt
    state.payments.get("SD-TEST-MISMATCH").status = "PENDING";
    const ownerRes = await verifyAndFulfillPayment({
      reference: "SD-TEST-MISMATCH",
      expectedProvider: "PAYSTACK",
      expectedUserId: OTHER_USER.id,
      source: "callback",
    });
    expect(ownerRes.ok).toBe(false);
    expect(ownerRes.code).toBe("FORBIDDEN");
    expect(state.subscriptions.size).toBe(0);

    // Pending payment must not activate
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ status: true, data: { status: "pending", reference: "SD-TEST-MISMATCH", amount: 70000, currency: "KES" } }))
    ) as any;
    const pendRes = await verifyAndFulfillPayment({ reference: "SD-TEST-MISMATCH", expectedProvider: "PAYSTACK", source: "callback" });
    expect(pendRes.ok).toBe(false);
    expect(state.subscriptions.size).toBe(0);

    // Reversed payment must not activate
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ status: true, data: { status: "reversed", reference: "SD-TEST-MISMATCH", amount: 70000, currency: "KES" } }))
    ) as any;
    const revRes = await verifyAndFulfillPayment({ reference: "SD-TEST-MISMATCH", expectedProvider: "PAYSTACK", source: "callback" });
    expect(revRes.ok).toBe(false);
    expect(revRes.status).toBe("REVERSED");
    expect(state.subscriptions.size).toBe(0);

    // Invalid reference
    const missing = await verifyAndFulfillPayment({ reference: "SD-DOES-NOT-EXIST", expectedProvider: "PAYSTACK", source: "callback" });
    expect(missing.ok).toBe(false);
    expect(missing.code).toBe("NOT_FOUND");
  });

  it("preserves existing Kora payment initialization and fulfillment", async () => {
    const init = await initializeOrchestratedPayment({
      user: TEST_USER,
      plan: GOLD_PLAN,
      countryCode: "KE",
      provider: "KORA",
      phoneNumber: "0712345678",
    });
    expect(init.ok).toBe(true);
    if (!init.ok) return;
    expect(init.provider).toBe("KORA");
    expect(init.currency).toBe("KES");

    const verified = await verifyAndFulfillPayment({ reference: init.reference, expectedProvider: "KORA", source: "callback" });
    expect(verified.ok).toBe(true);
    expect(state.subscriptions.size).toBe(1);
  });
});

describe("Country & Channel Configuration", () => {
  it("supports enabling/disabling Paystack & Kora independently, both enabled, default selection, and channel restrictions", async () => {
    // Enable Paystack in Kenya alongside Kora, set Paystack as default
    const res1 = await updateCountryPaymentConfig(
      "KE",
      { koraEnabled: true, paystackEnabled: true, defaultProvider: "PAYSTACK", koraChannels: ["mobile_money"], paystackChannels: ["card", "mobile_money"] },
      "admin-1"
    );
    expect(res1.ok).toBe(true);
    const eligBoth = await getEligibleGatewaysForCountry("KE", "KES");
    expect(eligBoth.gateways.map((g) => g.provider)).toEqual(["KORA", "PAYSTACK"]);
    expect(eligBoth.defaultProvider).toBe("PAYSTACK");

    // Disable Paystack in Kenya -> only Kora remains
    const res2 = await updateCountryPaymentConfig("KE", { paystackEnabled: false }, "admin-1");
    expect(res2.ok).toBe(true);
    const eligKora = await getEligibleGatewaysForCountry("KE", "KES");
    expect(eligKora.gateways.map((g) => g.provider)).toEqual(["KORA"]);
    expect(eligKora.defaultProvider).toBe("KORA");

    // Trying to disable last gateway without confirmDisableAll is blocked
    const blocked = await updateCountryPaymentConfig("KE", { koraEnabled: false, paystackEnabled: false }, "admin-1");
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe("CONFIRM_DISABLE_LAST_GATEWAY");

    // Explicit confirmation disables both gateways
    const confirmed = await updateCountryPaymentConfig(
      "KE",
      { koraEnabled: false, paystackEnabled: false, confirmDisableAll: true },
      "admin-1"
    );
    expect(confirmed.ok).toBe(true);
    const eligNone = await getEligibleGatewaysForCountry("KE", "KES");
    expect(eligNone.gateways).toHaveLength(0);
    expect(eligNone.unavailableReason).toBeTruthy();
  });

  it("rejects unsupported currency for Paystack and enforces country-specific channels", async () => {
    process.env.PAYSTACK_SUPPORTED_CURRENCIES = "NGN,GHS"; // KES not enabled on merchant account
    await updateCountryPaymentConfig("KE", { koraEnabled: false, paystackEnabled: true, paystackChannels: ["card"], confirmDisableAll: false }, "admin-1");
    const elig = await getEligibleGatewaysForCountry("KE", "KES");
    expect(elig.gateways).toHaveLength(0);

    // Unsupported channel for KE (ussd is not in KE Paystack channels)
    process.env.PAYSTACK_SUPPORTED_CURRENCIES = "NGN,GHS,KES";
    await updateCountryPaymentConfig("KE", { koraEnabled: false, paystackEnabled: true, paystackChannels: ["card", "ussd"] }, "admin-1");
    const eligKe = await getEligibleGatewaysForCountry("KE", "KES");
    expect(eligKe.gateways[0].channels).toEqual(["card"]);
  });

  it("preserves manual user country preference over IP detection", async () => {
    const res = await resolveRegionalContext({
      headers: { "x-vercel-ip-country": "NG" },
      cookies: { sd_country: "GH" },
    });
    expect(res.regional.countryCode).toBe("GH");
    expect(res.source).toBe("preference");
  });
});

describe("Pricing precedence & immutable payment snapshots", () => {
  it("applies regional override > manual FX rate > automatic FX rate and keeps snapshots immutable after rate/config changes", async () => {
    // Set both AUTOMATIC and MANUAL FX rates for KES -> NGN
    state.exchangeRates = [
      { baseCurrency: "KES", targetCurrency: "NGN", rate: new Decimal("10.00"), source: "AUTOMATIC", provider: "fx", isActive: true, retrievedAt: new Date() },
      { baseCurrency: "KES", targetCurrency: "NGN", rate: new Decimal("12.00"), source: "MANUAL", provider: "admin", isActive: true, retrievedAt: new Date() },
    ];

    const manualFx = await getLocalizedPlanPrice(GOLD_PLAN, "NG");
    expect(manualFx.source).toBe("converted");
    expect(manualFx.rateSource).toBe("MANUAL");
    expect(manualFx.amount.toString()).toBe("8400"); // 700 * 12

    // Regional override takes precedence over manual FX rate
    state.regionalPrices.set(`${GOLD_PLAN.id}:NG`, {
      planId: GOLD_PLAN.id,
      countryCode: "NG",
      currencyCode: "NGN",
      localizedPrice: new Decimal("9500.00"),
      isActive: true,
    });
    const override = await getLocalizedPlanPrice(GOLD_PLAN, "NG");
    expect(override.source).toBe("manual");
    expect(override.amount.toString()).toBe("9500");

    // Initialize payment in NG — snapshot captures 9500 NGN
    await updateCountryPaymentConfig("NG", { koraEnabled: true, paystackEnabled: true, paystackChannels: ["card", "bank_transfer"] }, "admin-1");
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ status: true, data: { authorization_url: "https://checkout.paystack.com/ng1", reference: "ng1" } }))
    ) as any;

    const init = await initializeOrchestratedPayment({
      user: TEST_USER,
      plan: GOLD_PLAN,
      countryCode: "NG",
      provider: "PAYSTACK",
    });
    expect(init.ok).toBe(true);
    if (!init.ok) return;

    // Now change regional override & disable Paystack in NG
    state.regionalPrices.set(`${GOLD_PLAN.id}:NG`, {
      planId: GOLD_PLAN.id,
      countryCode: "NG",
      currencyCode: "NGN",
      localizedPrice: new Decimal("15000.00"),
      isActive: true,
    });
    await updateCountryPaymentConfig("NG", { paystackEnabled: false }, "admin-1");

    // Existing payment record snapshot MUST remain 9500 NGN (950000 subunits)
    const saved = state.payments.get(init.reference);
    expect(saved.chargedAmount.toString()).toBe("9500");
    expect(saved.amountInSubunits).toBe(950000);
    expect(saved.pricingSnapshot.transactionAmount).toBe("9500");
  });
});
