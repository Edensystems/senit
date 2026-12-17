import crypto from "crypto";
import { fromSubunits } from "./currency-subunits";
import type {
  NormalizedPaymentStatus,
  PaystackChannel,
  ProviderAdapter,
  ProviderInitParams,
  ProviderInitResult,
  ProviderVerifyResult,
} from "./types";

export const ALL_PAYSTACK_CHANNELS: PaystackChannel[] = [
  "card",
  "bank",
  "bank_transfer",
  "ussd",
  "mobile_money",
  "qr",
  "eft",
  "apple_pay",
];

// Official Paystack currency & channel capabilities by country (subject to merchant account support)
export const PAYSTACK_DEFAULT_SUPPORTED_CURRENCIES = ["NGN", "GHS", "ZAR", "KES", "USD", "XOF"];

export const PAYSTACK_CHANNELS_BY_COUNTRY: Record<string, PaystackChannel[]> = {
  KE: ["card", "mobile_money"],
  NG: ["card", "bank", "bank_transfer", "ussd", "qr"],
  GH: ["card", "mobile_money", "bank_transfer"],
  ZA: ["card", "eft", "qr", "apple_pay"],
  CI: ["card", "mobile_money"],
};

export function isPaystackMock(): boolean {
  return process.env.PAYSTACK_MOCK === "true" || process.env.PAYSTACK_SECRET_KEY === "mock";
}

function paystackBaseUrl(): string {
  return (process.env.PAYSTACK_BASE_URL || "https://api.paystack.co").replace(/\/$/, "");
}

function appBaseUrl(): string {
  return (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function getPaystackEnvironment(): "test" | "live" | "mock" | "unconfigured" {
  if (isPaystackMock()) return "mock";
  const envVar = (process.env.PAYSTACK_ENVIRONMENT || "").toLowerCase();
  const key = process.env.PAYSTACK_SECRET_KEY || "";
  if (!key) return "unconfigured";
  if (key.startsWith("sk_live_") || envVar === "live" || envVar === "production") return "live";
  if (key.startsWith("sk_test_") || envVar === "test") return "test";
  return "test";
}

export function maskSecretKey(value: string | undefined | null): string {
  if (!value) return "Not configured";
  if (value === "mock" || value === "whsec_mock") return "mock (dev)";
  if (value.length <= 10) return "••••••••";
  return `${value.slice(0, 7)}••••••${value.slice(-4)}`;
}

export function mapPaystackStatus(rawStatus: string | undefined | null): NormalizedPaymentStatus {
  const s = (rawStatus || "").toLowerCase();
  if (s === "success") return "SUCCESSFUL";
  if (s === "processing" || s === "ongoing" || s === "queued") return "PROCESSING";
  if (s === "pending") return "PENDING";
  if (s === "abandoned") return "ABANDONED";
  if (s === "reversed") return "REVERSED";
  if (s === "refunded") return "REFUNDED";
  if (s === "failed") return "FAILED";
  return "PENDING";
}

export function verifyPaystackWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY;
  if (!secret || secret === "mock" || secret === "whsec_mock") {
    return isPaystackMock();
  }
  if (!signature) return false;
  // Paystack official procedure: HMAC SHA512 of raw request body using secret key, hex-encoded in x-paystack-signature
  const expected = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  try {
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(signature.trim().toLowerCase(), "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export class PaystackAdapter implements ProviderAdapter {
  readonly provider = "PAYSTACK" as const;

  isMock(): boolean {
    return isPaystackMock();
  }

  isConfigured(): boolean {
    if (this.isMock()) return true;
    const key = process.env.PAYSTACK_SECRET_KEY || "";
    return Boolean(key && key !== "mock");
  }

  getEnvironment(): "test" | "live" | "mock" | "unconfigured" {
    return getPaystackEnvironment();
  }

  getSupportedCurrencies(): string[] {
    const envVal = process.env.PAYSTACK_SUPPORTED_CURRENCIES;
    if (envVal) {
      return envVal
        .split(",")
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
    }
    return [...PAYSTACK_DEFAULT_SUPPORTED_CURRENCIES];
  }

  getAvailableChannels(countryCode?: string): string[] {
    const envOverride = process.env.PAYSTACK_AVAILABLE_CHANNELS;
    const merchantAllowed = envOverride
      ? envOverride
          .split(",")
          .map((c) => c.trim().toLowerCase())
          .filter((c): c is PaystackChannel => (ALL_PAYSTACK_CHANNELS as string[]).includes(c))
      : null;

    const countryDefaults = countryCode
      ? PAYSTACK_CHANNELS_BY_COUNTRY[countryCode.toUpperCase()] || ["card"]
      : ALL_PAYSTACK_CHANNELS;

    if (merchantAllowed && merchantAllowed.length > 0) {
      return countryDefaults.filter((ch) => merchantAllowed.includes(ch));
    }
    return [...countryDefaults];
  }

  async initialize(params: ProviderInitParams): Promise<ProviderInitResult> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        provider: "PAYSTACK",
        providerReference: null,
        checkoutUrl: null,
        error: "Paystack is not configured",
        raw: { error: "PAYSTACK_NOT_CONFIGURED" },
      };
    }

    const currency = params.currency.toUpperCase();
    const supported = this.getSupportedCurrencies();
    if (!supported.includes(currency)) {
      return {
        ok: false,
        provider: "PAYSTACK",
        providerReference: null,
        checkoutUrl: null,
        error: `Currency ${currency} is not supported by the configured Paystack account`,
        raw: { error: "UNSUPPORTED_CURRENCY", currency, supported },
      };
    }

    const callbackUrl = params.callbackUrl || `${appBaseUrl()}/api/payments/paystack/callback`;

    if (this.isMock()) {
      return {
        ok: true,
        provider: "PAYSTACK",
        providerReference: `PSK-MOCK-${params.reference}`,
        checkoutUrl: `${callbackUrl}?reference=${encodeURIComponent(params.reference)}&mock=1`,
        accessCode: `mock_access_${params.reference}`,
        raw: {
          mock: true,
          status: true,
          message: "Authorization URL created (mock)",
          data: {
            authorization_url: `${callbackUrl}?reference=${encodeURIComponent(params.reference)}&mock=1`,
            access_code: `mock_access_${params.reference}`,
            reference: params.reference,
          },
        },
      };
    }

    const payload: Record<string, unknown> = {
      email: params.email,
      amount: params.amountInSubunits,
      currency,
      reference: params.reference,
      callback_url: callbackUrl,
      metadata: params.metadata || {},
    };

    if (params.channels && params.channels.length > 0) {
      payload.channels = params.channels;
    }

    const controller = new AbortController();
    const timeoutMs = Number(process.env.PAYSTACK_TIMEOUT_MS || 15_000);
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(`${paystackBaseUrl()}/transaction/initialize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY!}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== true || !data?.data?.authorization_url) {
        return {
          ok: false,
          provider: "PAYSTACK",
          providerReference: null,
          checkoutUrl: null,
          error: data?.message || `Paystack initialization failed (${res.status})`,
          raw: data,
        };
      }
      return {
        ok: true,
        provider: "PAYSTACK",
        providerReference: data.data.reference || params.reference,
        checkoutUrl: data.data.authorization_url,
        accessCode: data.data.access_code || null,
        raw: data,
      };
    } catch (e: any) {
      const isTimeout = e?.name === "AbortError";
      return {
        ok: false,
        provider: "PAYSTACK",
        providerReference: null,
        checkoutUrl: null,
        error: isTimeout ? "Paystack request timed out. Please try again or choose another payment gateway." : e?.message || "Paystack network error",
        raw: { error: isTimeout ? "TIMEOUT" : "NETWORK_ERROR", message: e?.message },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async verify(reference: string): Promise<ProviderVerifyResult> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        provider: "PAYSTACK",
        status: "FAILED",
        providerStatus: "unconfigured",
        reference,
        providerReference: null,
        amount: null,
        amountInSubunits: null,
        currency: null,
        channel: null,
        paidAt: null,
        error: "Paystack is not configured",
        raw: { error: "PAYSTACK_NOT_CONFIGURED" },
      };
    }

    if (this.isMock()) {
      return {
        ok: true,
        provider: "PAYSTACK",
        status: "SUCCESSFUL",
        providerStatus: "success",
        reference,
        providerReference: `PSK-MOCK-${reference}`,
        amount: null,
        amountInSubunits: null,
        currency: null,
        channel: "card",
        paidAt: new Date().toISOString(),
        metadata: null,
        raw: { mock: true, status: true, data: { status: "success", reference, channel: "card" } },
      };
    }

    const controller = new AbortController();
    const timeoutMs = Number(process.env.PAYSTACK_TIMEOUT_MS || 15_000);
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(`${paystackBaseUrl()}/transaction/verify/${encodeURIComponent(reference)}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY!}`,
        },
        signal: controller.signal,
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== true || !data?.data) {
        return {
          ok: false,
          provider: "PAYSTACK",
          status: "FAILED",
          providerStatus: data?.data?.status || "error",
          reference,
          providerReference: null,
          amount: null,
          amountInSubunits: null,
          currency: null,
          channel: null,
          paidAt: null,
          error: data?.message || `Paystack verification failed (${res.status})`,
          raw: data,
        };
      }

      const tx = data.data;
      const mappedStatus = mapPaystackStatus(tx.status);
      const currency = typeof tx.currency === "string" ? tx.currency.toUpperCase() : null;
      const amountInSubunits = typeof tx.amount === "number" ? tx.amount : Number(tx.amount);
      let amountMajor: string | null = null;
      if (currency && Number.isFinite(amountInSubunits)) {
        try {
          amountMajor = fromSubunits(amountInSubunits, currency);
        } catch {}
      }

      return {
        ok: mappedStatus === "SUCCESSFUL",
        provider: "PAYSTACK",
        status: mappedStatus,
        providerStatus: String(tx.status || "unknown"),
        reference: tx.reference || reference,
        providerReference: tx.id != null ? String(tx.id) : tx.reference || reference,
        amount: amountMajor,
        amountInSubunits: Number.isFinite(amountInSubunits) ? amountInSubunits : null,
        currency,
        channel: typeof tx.channel === "string" ? tx.channel : null,
        paidAt: tx.paid_at || tx.paidAt || null,
        metadata: tx.metadata && typeof tx.metadata === "object" ? tx.metadata : null,
        raw: data,
      };
    } catch (e: any) {
      const isTimeout = e?.name === "AbortError";
      return {
        ok: false,
        provider: "PAYSTACK",
        status: "PENDING",
        providerStatus: isTimeout ? "timeout" : "network_error",
        reference,
        providerReference: null,
        amount: null,
        amountInSubunits: null,
        currency: null,
        channel: null,
        paidAt: null,
        error: isTimeout ? "Paystack verification timed out" : e?.message || "Paystack verification network error",
        raw: { error: isTimeout ? "TIMEOUT" : "NETWORK_ERROR", message: e?.message },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
    return verifyPaystackWebhookSignature(rawBody, signature);
  }

  async testConnection(): Promise<{ ok: boolean; environment: string; message: string; details?: Record<string, unknown> }> {
    const env = this.getEnvironment();
    if (this.isMock()) {
      return {
        ok: true,
        environment: "mock",
        message: "Paystack mock mode active (simulated responses)",
        details: { supportedCurrencies: this.getSupportedCurrencies() },
      };
    }
    if (!this.isConfigured()) {
      return { ok: false, environment: "unconfigured", message: "PAYSTACK_SECRET_KEY is not configured" };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      // Lightweight authenticated read-only endpoint to verify credentials
      const res = await fetch(`${paystackBaseUrl()}/bank?perPage=1`, {
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY!}` },
        signal: controller.signal,
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.status === true) {
        return {
          ok: true,
          environment: env,
          message: `Connected to Paystack (${env} mode)`,
          details: {
            supportedCurrencies: this.getSupportedCurrencies(),
            webhookSecretConfigured: Boolean(process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY),
          },
        };
      }
      return {
        ok: false,
        environment: env,
        message: data?.message || `Paystack API returned HTTP ${res.status}`,
      };
    } catch (e: any) {
      return {
        ok: false,
        environment: env,
        message: e?.name === "AbortError" ? "Connection to Paystack timed out" : e?.message || "Connection failed",
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const paystackAdapter = new PaystackAdapter();
