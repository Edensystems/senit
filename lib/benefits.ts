/**
 * Normalize subscription benefits into an array of individual strings.
 *
 * Supports:
 * - Existing comma-separated strings
 * - Already-array values (returned as-is after trimming/filtering)
 * - Null / undefined / empty values
 */
export function parseBenefits(value: unknown): string[] {
  if (value == null) return [];

  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "string" ? item.trim() : String(item).trim()))
      .filter(Boolean);
  }

  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}
