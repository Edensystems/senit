import { COUNTRY_CURRENCIES } from "../country";
import type { RegionalConfig } from "./geo.types";

const EXTRA: Record<string, Partial<RegionalConfig>> = {
  KE: { countryCode3: "KEN", currencyDecimals: 2, currencyLocale: "en-KE", dialingCode: "+254", timezone: "Africa/Nairobi", dateFormat: "dd/MM/yyyy", numberFormat: "en-KE" },
  NG: { countryCode3: "NGA", currencyDecimals: 2, currencyLocale: "en-NG", dialingCode: "+234", timezone: "Africa/Lagos", dateFormat: "dd/MM/yyyy", numberFormat: "en-NG" },
  GH: { countryCode3: "GHA", currencyDecimals: 2, currencyLocale: "en-GH", dialingCode: "+233", timezone: "Africa/Accra", dateFormat: "dd/MM/yyyy", numberFormat: "en-GH" },
  ZA: { countryCode3: "ZAF", currencyDecimals: 2, currencyLocale: "en-ZA", dialingCode: "+27", timezone: "Africa/Johannesburg", dateFormat: "yyyy/MM/dd", numberFormat: "en-ZA" },
  TZ: { countryCode3: "TZA", currencyDecimals: 2, currencyLocale: "en-TZ", dialingCode: "+255", timezone: "Africa/Dar_es_Salaam", dateFormat: "dd/MM/yyyy", numberFormat: "en-TZ" },
  EG: { countryCode3: "EGY", currencyDecimals: 2, currencyLocale: "ar-EG", dialingCode: "+20", timezone: "Africa/Cairo", dateFormat: "dd/MM/yyyy", numberFormat: "ar-EG" },
  CM: { countryCode3: "CMR", currencyDecimals: 0, currencyLocale: "fr-CM", dialingCode: "+237", timezone: "Africa/Douala", dateFormat: "dd/MM/yyyy", numberFormat: "fr-CM" },
  CI: { countryCode3: "CIV", currencyDecimals: 0, currencyLocale: "fr-CI", dialingCode: "+225", timezone: "Africa/Abidjan", dateFormat: "dd/MM/yyyy", numberFormat: "fr-CI" },
};

// Non-Kora / global dataset so country identification works independently of payment availability (M2)
const GLOBAL_COUNTRIES: Record<string, Omit<RegionalConfig, "isEnabled" | "isPaymentSupported" | "paymentMethods">> = {
  UG: { country: "Uganda", countryCode: "UG", countryCode3: "UGA", currency: "UGX", currencySymbol: "USh", currencyName: "Ugandan Shilling", currencyDecimals: 0, currencyLocale: "en-UG", dialingCode: "+256", timezone: "Africa/Kampala", dateFormat: "dd/MM/yyyy", numberFormat: "en-UG" },
  RW: { country: "Rwanda", countryCode: "RW", countryCode3: "RWA", currency: "RWF", currencySymbol: "RF", currencyName: "Rwandan Franc", currencyDecimals: 0, currencyLocale: "en-RW", dialingCode: "+250", timezone: "Africa/Kigali", dateFormat: "dd/MM/yyyy", numberFormat: "en-RW" },
  ET: { country: "Ethiopia", countryCode: "ET", countryCode3: "ETH", currency: "ETB", currencySymbol: "Br", currencyName: "Ethiopian Birr", currencyDecimals: 2, currencyLocale: "en-ET", dialingCode: "+251", timezone: "Africa/Addis_Ababa", dateFormat: "dd/MM/yyyy", numberFormat: "en-ET" },
  MA: { country: "Morocco", countryCode: "MA", countryCode3: "MAR", currency: "MAD", currencySymbol: "MAD", currencyName: "Moroccan Dirham", currencyDecimals: 2, currencyLocale: "fr-MA", dialingCode: "+212", timezone: "Africa/Casablanca", dateFormat: "dd/MM/yyyy", numberFormat: "fr-MA" },
  US: { country: "United States", countryCode: "US", countryCode3: "USA", currency: "USD", currencySymbol: "$", currencyName: "US Dollar", currencyDecimals: 2, currencyLocale: "en-US", dialingCode: "+1", timezone: "America/New_York", dateFormat: "MM/dd/yyyy", numberFormat: "en-US" },
  GB: { country: "United Kingdom", countryCode: "GB", countryCode3: "GBR", currency: "GBP", currencySymbol: "£", currencyName: "British Pound", currencyDecimals: 2, currencyLocale: "en-GB", dialingCode: "+44", timezone: "Europe/London", dateFormat: "dd/MM/yyyy", numberFormat: "en-GB" },
  CA: { country: "Canada", countryCode: "CA", countryCode3: "CAN", currency: "CAD", currencySymbol: "CA$", currencyName: "Canadian Dollar", currencyDecimals: 2, currencyLocale: "en-CA", dialingCode: "+1", timezone: "America/Toronto", dateFormat: "yyyy-MM-dd", numberFormat: "en-CA" },
  DE: { country: "Germany", countryCode: "DE", countryCode3: "DEU", currency: "EUR", currencySymbol: "€", currencyName: "Euro", currencyDecimals: 2, currencyLocale: "de-DE", dialingCode: "+49", timezone: "Europe/Berlin", dateFormat: "dd.MM.yyyy", numberFormat: "de-DE" },
  FR: { country: "France", countryCode: "FR", countryCode3: "FRA", currency: "EUR", currencySymbol: "€", currencyName: "Euro", currencyDecimals: 2, currencyLocale: "fr-FR", dialingCode: "+33", timezone: "Europe/Paris", dateFormat: "dd/MM/yyyy", numberFormat: "fr-FR" },
  AE: { country: "United Arab Emirates", countryCode: "AE", countryCode3: "ARE", currency: "AED", currencySymbol: "AED", currencyName: "UAE Dirham", currencyDecimals: 2, currencyLocale: "en-AE", dialingCode: "+971", timezone: "Asia/Dubai", dateFormat: "dd/MM/yyyy", numberFormat: "en-AE" },
  IN: { country: "India", countryCode: "IN", countryCode3: "IND", currency: "INR", currencySymbol: "₹", currencyName: "Indian Rupee", currencyDecimals: 2, currencyLocale: "en-IN", dialingCode: "+91", timezone: "Asia/Kolkata", dateFormat: "dd/MM/yyyy", numberFormat: "en-IN" },
  AU: { country: "Australia", countryCode: "AU", countryCode3: "AUS", currency: "AUD", currencySymbol: "A$", currencyName: "Australian Dollar", currencyDecimals: 2, currencyLocale: "en-AU", dialingCode: "+61", timezone: "Australia/Sydney", dateFormat: "dd/MM/yyyy", numberFormat: "en-AU" },
};

export function getRegionalConfig(countryCode: string): RegionalConfig | null {
  if (!countryCode || typeof countryCode !== "string") return null;
  const code = countryCode.trim().toUpperCase();
  const base: any = (COUNTRY_CURRENCIES as any)[code];
  if (base) {
    const extra = EXTRA[code] || {};
    const methods = base.koraChannels || ["mobile_money"];
    return {
      country: base.name,
      countryCode: base.code,
      countryCode3: extra.countryCode3 || base.code,
      currency: base.currency,
      currencySymbol: base.symbol,
      currencyName: base.currencyName,
      currencyDecimals: extra.currencyDecimals ?? 2,
      currencyLocale: extra.currencyLocale || "en-KE",
      dialingCode: extra.dialingCode || "+254",
      timezone: extra.timezone || "Africa/Nairobi",
      dateFormat: extra.dateFormat || "dd/MM/yyyy",
      numberFormat: extra.numberFormat || "en-KE",
      paymentMethods: methods,
      isEnabled: methods.length > 0,
      isPaymentSupported: methods.length > 0,
    };
  }
  const globalEntry = GLOBAL_COUNTRIES[code];
  if (globalEntry) {
    return {
      ...globalEntry,
      paymentMethods: [],
      isEnabled: false,
      isPaymentSupported: false,
    };
  }
  return null;
}

export function getAllRegionalConfigs(includeUnsupported = false): RegionalConfig[] {
  const supported = Object.keys(COUNTRY_CURRENCIES).map((c) => getRegionalConfig(c)!).filter(Boolean);
  if (!includeUnsupported) return supported;
  const unsupported = Object.keys(GLOBAL_COUNTRIES).map((c) => getRegionalConfig(c)!).filter(Boolean);
  return [...supported, ...unsupported];
}
