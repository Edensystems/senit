import Decimal from "decimal.js";

export interface CurrencySubunitRule {
  code: string;
  decimals: number;
  subunitMultiplier: number; // 10^decimals
  minAmountMajor: number; // Minimum charge in major units
}

// Explicit currency subunit rules — never blindly multiply every currency by 100
export const CURRENCY_SUBUNIT_RULES: Record<string, CurrencySubunitRule> = {
  KES: { code: "KES", decimals: 2, subunitMultiplier: 100, minAmountMajor: 1 },
  NGN: { code: "NGN", decimals: 2, subunitMultiplier: 100, minAmountMajor: 50 },
  GHS: { code: "GHS", decimals: 2, subunitMultiplier: 100, minAmountMajor: 0.1 },
  ZAR: { code: "ZAR", decimals: 2, subunitMultiplier: 100, minAmountMajor: 1 },
  USD: { code: "USD", decimals: 2, subunitMultiplier: 100, minAmountMajor: 0.5 },
  EUR: { code: "EUR", decimals: 2, subunitMultiplier: 100, minAmountMajor: 0.5 },
  GBP: { code: "GBP", decimals: 2, subunitMultiplier: 100, minAmountMajor: 0.5 },
  TZS: { code: "TZS", decimals: 2, subunitMultiplier: 100, minAmountMajor: 100 },
  EGP: { code: "EGP", decimals: 2, subunitMultiplier: 100, minAmountMajor: 1 },
  // Zero-decimal currencies (multiplier = 1)
  XOF: { code: "XOF", decimals: 0, subunitMultiplier: 1, minAmountMajor: 100 },
  XAF: { code: "XAF", decimals: 0, subunitMultiplier: 1, minAmountMajor: 100 },
  UGX: { code: "UGX", decimals: 0, subunitMultiplier: 1, minAmountMajor: 500 },
  RWF: { code: "RWF", decimals: 0, subunitMultiplier: 1, minAmountMajor: 100 },
  JPY: { code: "JPY", decimals: 0, subunitMultiplier: 1, minAmountMajor: 50 },
  KRW: { code: "KRW", decimals: 0, subunitMultiplier: 1, minAmountMajor: 500 },
};

export function getCurrencySubunitRule(currency: string): CurrencySubunitRule | null {
  if (!currency) return null;
  return CURRENCY_SUBUNIT_RULES[currency.trim().toUpperCase()] || null;
}

/**
 * Convert a major-unit amount (e.g. "200.50" KES or "1500" XOF) into integer smallest subunits
 * using Decimal arithmetic and currency-specific subunit rules.
 */
export function toSubunits(amount: string | number | Decimal, currency: string): number {
  const rule = getCurrencySubunitRule(currency);
  if (!rule) {
    throw new Error(`Unsupported currency for subunit conversion: ${currency}`);
  }
  const d = new Decimal(amount);
  if (!d.isFinite() || d.lte(0)) {
    throw new Error(`Invalid transaction amount: ${String(amount)}`);
  }
  const scaled = d.mul(rule.subunitMultiplier).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const intVal = scaled.toNumber();
  if (!Number.isSafeInteger(intVal) || intVal <= 0) {
    throw new Error(`Amount in subunits out of safe integer range: ${scaled.toString()}`);
  }
  return intVal;
}

/**
 * Convert smallest subunits back to major units as a formatted Decimal string.
 */
export function fromSubunits(subunits: number | string, currency: string): string {
  const rule = getCurrencySubunitRule(currency);
  if (!rule) {
    throw new Error(`Unsupported currency for subunit conversion: ${currency}`);
  }
  const d = new Decimal(subunits);
  if (!d.isFinite() || d.lt(0)) {
    throw new Error(`Invalid subunit amount: ${String(subunits)}`);
  }
  return d.div(rule.subunitMultiplier).toFixed(rule.decimals);
}

/**
 * Validate minimum transaction amount for a currency.
 */
export function validateMinimumAmount(amount: string | number | Decimal, currency: string): { ok: boolean; error?: string; minAmount?: number } {
  const rule = getCurrencySubunitRule(currency);
  if (!rule) {
    return { ok: false, error: `Unsupported currency: ${currency}` };
  }
  const d = new Decimal(amount);
  if (!d.isFinite() || d.lte(0)) {
    return { ok: false, error: "Transaction amount must be greater than zero" };
  }
  if (d.lt(rule.minAmountMajor)) {
    return {
      ok: false,
      error: `Amount ${d.toFixed(rule.decimals)} ${rule.code} is below minimum allowed (${rule.minAmountMajor} ${rule.code})`,
      minAmount: rule.minAmountMajor,
    };
  }
  return { ok: true, minAmount: rule.minAmountMajor };
}
