import Decimal from "decimal.js";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { CURRENCY_METADATA, isSupportedCurrencyCode } from "@/lib/currency.service";

export async function requireExchangeAdmin() {
  const session = await getSession();
  if (!session) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 }) };
  }
  if (session.role !== "ADMIN") {
    return { ok: false as const, response: NextResponse.json({ success: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 }) };
  }
  return { ok: true as const, session };
}

export function validateRateInput(params: {
  baseCurrency?: unknown;
  targetCurrency?: unknown;
  rate?: unknown;
  effectiveAt?: unknown;
  source?: unknown;
}):
  | { ok: true; base: string; target: string; rate: Decimal; effectiveAt: Date; source: "MANUAL" | "AUTOMATIC" }
  | { ok: false; error: string } {
  const base = String(params.baseCurrency || "KES").trim().toUpperCase();
  const target = String(params.targetCurrency || "").trim().toUpperCase();

  if (!base || !isSupportedCurrencyCode(base)) {
    return { ok: false, error: `Unsupported base currency: ${base || "empty"}` };
  }
  if (!target || !isSupportedCurrencyCode(target)) {
    return { ok: false, error: `Unsupported target currency: ${target || "empty"}` };
  }
  if (base === target) {
    return { ok: false, error: "Base and target currencies must differ" };
  }

  const rawRate = String(params.rate ?? "").trim();
  if (!rawRate || !/^-?\d+(\.\d+)?$/.test(rawRate)) {
    return { ok: false, error: "Exchange rate must be a valid decimal number" };
  }
  let dec: Decimal;
  try {
    dec = new Decimal(rawRate);
  } catch {
    return { ok: false, error: "Exchange rate must be a valid decimal number" };
  }
  if (!dec.isFinite() || dec.lte(0)) {
    return { ok: false, error: "Exchange rate must be greater than zero" };
  }

  let effectiveAt = new Date();
  if (params.effectiveAt != null && String(params.effectiveAt).trim() !== "") {
    const parsedDate = new Date(String(params.effectiveAt));
    if (isNaN(parsedDate.getTime())) {
      return { ok: false, error: "Invalid effective date" };
    }
    effectiveAt = parsedDate;
  }

  const srcRaw = String(params.source || "MANUAL").trim().toUpperCase();
  const source: "MANUAL" | "AUTOMATIC" = srcRaw === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL";

  return { ok: true, base, target, rate: dec, effectiveAt, source };
}

export function getCurrencyDisplayMeta(code: string) {
  const c = code.toUpperCase();
  return CURRENCY_METADATA[c] || { symbol: c, name: c, country: c };
}
