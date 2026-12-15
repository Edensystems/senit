import crypto from "crypto";

export function isKoraMock() {
  return process.env.KORA_MOCK === "true" || process.env.KORA_SECRET_KEY === "mock";
}

function koraBaseUrl() {
  return (process.env.KORA_BASE_URL || "https://api.korapay.com").replace(/\/$/, "");
}
function appBaseUrl() {
  return process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}

export async function koraInitializeCharge(params: {
  reference: string;
  amount: string;
  currency: string;
  phoneNumber: string;
  email: string;
  narration?: string;
  paymentMethod?: string;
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
  const base = koraBaseUrl();
  const isMobileMoney = !params.paymentMethod || params.paymentMethod.toLowerCase() === "mobile_money";
  const endpoint = isMobileMoney ? `${base}/merchant/api/v1/charges/mobile-money` : `${base}/merchant/api/v1/charges/initialize`;
  const payload: Record<string, any> = {
    reference: params.reference,
    amount: params.amount,
    currency: params.currency,
    customer: { email: params.email, name: params.email },
    narration: params.narration || `ScoreDash ${params.reference}`,
    notification_url: `${appBaseUrl()}/api/payments/kora/webhook`,
  };
  if (isMobileMoney) {
    payload.mobile_money = { number: params.phoneNumber };
  } else {
    payload.channels = [params.paymentMethod!.toLowerCase()];
    payload.default_channel = params.paymentMethod!.toLowerCase();
  }
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(payload),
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
    return { ok: true as const, status: "success" as const, amount: null, currency: "KES", raw: { mock: true } };
  }
  const key = process.env.KORA_SECRET_KEY!;
  const base = koraBaseUrl();
  const res = await fetch(`${base}/merchant/api/v1/charges/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const data = await res.json().catch(() => ({}));
  const success = res.ok && (data.data?.status === "success" || data.data?.status === "successful" || data.status === true);
  return {
    ok: success as boolean,
    status: (data.data?.status as string) || data.status || "unknown",
    amount: data.data?.amount ?? data.amount ?? null,
    currency: data.data?.currency ?? data.currency ?? "KES",
    raw: data,
  };
}

export function verifyKoraWebhookSignature(rawBody: string, signature: string | null) {
  const secret = process.env.KORA_WEBHOOK_SECRET;
  if (!secret || secret === "whsec_mock") {
    return isKoraMock() ? true : false;
  }
  if (!signature) return false;
  // Kora doc: HMAC SHA256 hex of rawBody with WEBHOOK_SECRET, header x-korapay-signature or x-kora-signature
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  // Also support base64 variant if provider sends it
  const expectedB64 = crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
  try {
    if (signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return true;
    if (signature.length === expectedB64.length && crypto.timingSafeEqual(Buffer.from(expectedB64), Buffer.from(signature))) return true;
  } catch {}
  return expected === signature || expectedB64 === signature;
}

export function generateReference() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `SD-${ymd}-${rand}`;
}
