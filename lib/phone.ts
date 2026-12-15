import { getRegionalConfig } from "./geo/country-config";

/**
 * Kenyan mobile number normalization & validation.
 * Accepts: 07XXXXXXXX, 01XXXXXXXX, 2547XXXXXXXX, 2541XXXXXXXX, +254..., 7XXXXXXXX, 1XXXXXXXX, with spaces/dashes.
 * Returns normalized 2547XXXXXXXX / 2541XXXXXXXX or null if invalid.
 */
export function normalizeKePhone(input: string): string | null {
  if (!input) return null;
  let s = input.trim().replace(/[\s\-]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  // remove leading 0
  if (s.startsWith("0") && s.length === 10) s = "254" + s.slice(1);
  else if (/^[71]\d{8}$/.test(s)) s = "254" + s; // 9-digit without country
  // now must be 254 + 9 digits starting 7 or 1
  if (!/^254(7\d{8}|1\d{8})$/.test(s)) return null;
  return s;
}

export function validateKePhone(input: string): { ok: true; normalized: string } | { ok: false; error: string } {
  const n = normalizeKePhone(input);
  if (!n) return { ok: false, error: "Enter a valid Kenyan number e.g. 0712345678 or 254712345678" };
  return { ok: true, normalized: n };
}

/**
 * International phone normalization & validation (E.164).
 * Preserves 2547XXXXXXXX format for KE numbers for backward compatibility,
 * and returns +<country><subscriber> for all other valid international numbers.
 */
export function normalizeInternationalPhone(input: string, defaultCountryCode?: string): string | null {
  if (!input) return null;
  const cleaned = input.trim().replace(/[\s\-()]/g, "");
  if (!cleaned) return null;

  // Backward-compatible KE handling when KE is default or +254/254/07/01 is given
  if (defaultCountryCode?.toUpperCase() === "KE" || cleaned.startsWith("+254") || cleaned.startsWith("254")) {
    const ke = normalizeKePhone(cleaned);
    if (ke) return ke;
  }

  if (cleaned.startsWith("+")) {
    return /^\+[1-9]\d{6,14}$/.test(cleaned) ? cleaned : null;
  }

  if (cleaned.startsWith("00")) {
    const e164 = "+" + cleaned.slice(2);
    return /^\+[1-9]\d{6,14}$/.test(e164) ? e164 : null;
  }

  const cfg = defaultCountryCode ? getRegionalConfig(defaultCountryCode) : null;
  const dial = cfg?.dialingCode || "+254";
  const dialDigits = dial.replace("+", "");

  let candidate: string;
  if (cleaned.startsWith(dialDigits) && cleaned.length >= dialDigits.length + 6) {
    candidate = "+" + cleaned;
  } else if (cleaned.startsWith("0")) {
    candidate = dial + cleaned.slice(1);
  } else {
    candidate = dial + cleaned;
  }

  return /^\+[1-9]\d{6,14}$/.test(candidate) ? candidate : null;
}

export function validateInternationalPhone(input: string, defaultCountryCode?: string): { ok: true; normalized: string } | { ok: false; error: string } {
  const n = normalizeInternationalPhone(input, defaultCountryCode);
  if (!n) return { ok: false, error: "Enter a valid international phone number (e.g. +2348012345678 or 0712345678)" };
  return { ok: true, normalized: n };
}
