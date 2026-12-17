import { koraInitializeCharge, koraVerifyCharge, verifyKoraWebhookSignature, isKoraMock } from "../kora";
import { toSubunits } from "./currency-subunits";
import type {
  NormalizedPaymentStatus,
  ProviderAdapter,
  ProviderInitParams,
  ProviderInitResult,
  ProviderVerifyResult,
} from "./types";

const KORA_SUPPORTED_CURRENCIES = ["KES", "NGN", "GHS", "ZAR", "TZS", "EGP", "XAF", "XOF"];
const KORA_CHANNELS_BY_COUNTRY: Record<string, string[]> = {
  KE: ["mobile_money"],
  NG: ["bank", "mobile_money"],
  GH: ["mobile_money"],
  ZA: ["bank"],
  TZ: ["mobile_money"],
  EG: ["bank"],
  CM: ["mobile_money"],
  CI: ["mobile_money"],
};

function mapKoraStatus(rawStatus: string): NormalizedPaymentStatus {
  const s = (rawStatus || "").toLowerCase();
  if (s === "success" || s === "successful") return "SUCCESSFUL";
  if (s === "processing") return "PROCESSING";
  if (s === "pending" || s === "initiated") return "PENDING";
  if (s === "abandoned") return "ABANDONED";
  if (s === "reversed") return "REVERSED";
  if (s === "refunded") return "REFUNDED";
  if (s === "expired") return "EXPIRED";
  if (s === "cancelled" || s === "canceled") return "CANCELLED";
  if (s === "failed" || s === "error") return "FAILED";
  return "PENDING";
}

export class KoraAdapter implements ProviderAdapter {
  readonly provider = "KORA" as const;

  isMock(): boolean {
    return isKoraMock();
  }

  isConfigured(): boolean {
    if (this.isMock()) return true;
    return Boolean(process.env.KORA_SECRET_KEY && process.env.KORA_SECRET_KEY !== "mock");
  }

  getEnvironment(): "test" | "live" | "mock" | "unconfigured" {
    if (this.isMock()) return "mock";
    const key = process.env.KORA_SECRET_KEY || "";
    if (!key) return "unconfigured";
    if (key.startsWith("sk_live_")) return "live";
    return "test";
  }

  getSupportedCurrencies(): string[] {
    const configured = process.env.KORA_SUPPORTED_CURRENCIES;
    if (configured) {
      return configured.split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
    }
    return [...KORA_SUPPORTED_CURRENCIES];
  }

  getAvailableChannels(countryCode?: string): string[] {
    if (!countryCode) return ["mobile_money", "bank"];
    return KORA_CHANNELS_BY_COUNTRY[countryCode.toUpperCase()] || ["bank"];
  }

  async initialize(params: ProviderInitParams): Promise<ProviderInitResult> {
    const res = await koraInitializeCharge({
      reference: params.reference,
      amount: params.amount,
      currency: params.currency,
      phoneNumber: params.phoneNumber || "",
      email: params.email,
      narration: params.narration,
      paymentMethod: params.paymentMethod || params.channels?.[0] || "mobile_money",
    });

    if (!res.ok) {
      return {
        ok: false,
        provider: "KORA",
        providerReference: null,
        checkoutUrl: null,
        error: res.error,
        raw: res.raw,
      };
    }

    return {
      ok: true,
      provider: "KORA",
      providerReference: res.providerReference,
      checkoutUrl: res.checkoutUrl,
      raw: res.raw,
    };
  }

  async verify(reference: string): Promise<ProviderVerifyResult> {
    const res = await koraVerifyCharge(reference);
    const status = res.ok ? "SUCCESSFUL" : mapKoraStatus(String(res.status));
    const amountStr = res.amount != null ? String(res.amount) : null;
    let amountInSubunits: number | null = null;
    if (amountStr && res.currency) {
      try {
        amountInSubunits = toSubunits(amountStr, res.currency);
      } catch {}
    }

    return {
      ok: res.ok,
      provider: "KORA",
      status,
      providerStatus: String(res.status),
      reference,
      providerReference: reference,
      amount: amountStr,
      amountInSubunits,
      currency: res.currency || null,
      channel: null,
      paidAt: res.ok ? new Date().toISOString() : null,
      raw: res.raw,
    };
  }

  verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
    return verifyKoraWebhookSignature(rawBody, signature);
  }

  async testConnection(): Promise<{ ok: boolean; environment: string; message: string; details?: Record<string, unknown> }> {
    const env = this.getEnvironment();
    if (this.isMock()) {
      return { ok: true, environment: "mock", message: "Kora mock mode active (simulated responses)" };
    }
    if (!this.isConfigured()) {
      return { ok: false, environment: "unconfigured", message: "KORA_SECRET_KEY is not configured" };
    }
    return {
      ok: true,
      environment: env,
      message: `Kora ${env} credentials configured`,
      details: { webhookSecretConfigured: Boolean(process.env.KORA_WEBHOOK_SECRET && process.env.KORA_WEBHOOK_SECRET !== "whsec_mock") },
    };
  }
}

export const koraAdapter = new KoraAdapter();
