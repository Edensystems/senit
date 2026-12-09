import crypto from "crypto";

export function isKoraMock() {
  return process.env.KORA_MOCK === "true" || process.env.KORA_SECRET_KEY === "mock";
}

export async function koraInitializeCharge(params: {
  reference: string;
  amount: string;
  currency: string;
  phoneNumber: string;
  email: string;
  narration?: string;
}) {
  if (isKoraMock()) {
    return {
      ok: true as const,
      providerReference: `MOCK-${params.reference}`,
      checkoutUrl: null as string | null,
      raw: { mock: true, ...params },
    };
  }
  const key = process.env.KORA_SECRET_KEY!;
  // Kora mobile-money charge — adjust per merchant capabilities
  const res = await fetch("https://api.korapay.com/merchant/api/v1/charges/mobile-money", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      reference: params.reference,
      amount: params.amount,
      currency: params.currency,
      customer: { email: params.email, name: params.email },
      mobile_money: { number: params.phoneNumber },
      narration: params.narration || `ScoreDash ${params.reference}`,
      notification_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/payments/kora/webhook`,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.status === false) {
    return { ok: false as const, error: data.message || `Kora init failed (${res.status})`, raw: data };
  }
  return {
    ok: true as const,
    providerReference: data.data?.reference || data.data?.payment_reference || params.reference,
    checkoutUrl: data.data?.checkout_url || data.data?.authorization_url || null,
    raw: data,
  };
}

export async function koraVerifyCharge(reference: string) {
  if (isKoraMock()) {
    // In mock, verify always succeeds if payment exists locally; caller checks DB amount
    return { ok: true as const, status: "success" as const, amount: null, currency: "KES", raw: { mock: true } };
  }
  const key = process.env.KORA_SECRET_KEY!;
  const res = await fetch(`https://api.korapay.com/merchant/api/v1/charges/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const data = await res.json().catch(() => ({}));
  const success = res.ok && (data.data?.status === "success" || data.data?.status === "successful");
  return {
    ok: success as boolean,
    status: (data.data?.status as string) || "unknown",
    amount: data.data?.amount ?? null,
    currency: data.data?.currency ?? "KES",
    raw: data,
  };
}

export function verifyKoraWebhookSignature(rawBody: string, signature: string | null) {
  const secret = process.env.KORA_WEBHOOK_SECRET;
  if (!secret || secret === "whsec_mock") {
    // In mock/dev allow missing signature but log
    return isKoraMock() ? true : false;
  }
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  // Kora sends hex; compare timing-safe
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return expected === signature;
  }
}

export function generateReference() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `SD-${ymd}-${rand}`;
}
