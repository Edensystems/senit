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
