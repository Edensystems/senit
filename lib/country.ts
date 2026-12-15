export type CountryConfig = {
  code: string; // ISO alpha-2
  name: string;
  currency: string;
  symbol: string;
  currencyName: string;
  koraChannels?: string[]; // e.g. ["mobile_money","bank"]
};

export const COUNTRY_CURRENCIES: Record<string, CountryConfig> = {
  KE: { code: "KE", name: "Kenya", currency: "KES", symbol: "KSh", currencyName: "Kenyan Shilling", koraChannels: ["mobile_money"] },
  NG: { code: "NG", name: "Nigeria", currency: "NGN", symbol: "₦", currencyName: "Nigerian Naira", koraChannels: ["bank","mobile_money"] },
  GH: { code: "GH", name: "Ghana", currency: "GHS", symbol: "GH₵", currencyName: "Ghanaian Cedi", koraChannels: ["mobile_money"] },
  ZA: { code: "ZA", name: "South Africa", currency: "ZAR", symbol: "R", currencyName: "South African Rand", koraChannels: ["bank"] },
  TZ: { code: "TZ", name: "Tanzania", currency: "TZS", symbol: "TSh", currencyName: "Tanzanian Shilling", koraChannels: ["mobile_money"] },
  EG: { code: "EG", name: "Egypt", currency: "EGP", symbol: "E£", currencyName: "Egyptian Pound", koraChannels: ["bank"] },
  CM: { code: "CM", name: "Cameroon", currency: "XAF", symbol: "FCFA", currencyName: "Central African CFA", koraChannels: ["mobile_money"] },
  CI: { code: "CI", name: "Ivory Coast", currency: "XOF", symbol: "CFA", currencyName: "West African CFA", koraChannels: ["mobile_money"] },
};

export const DEFAULT_COUNTRY = COUNTRY_CURRENCIES.KE;
export const SUPPORTED_CODES = Object.keys(COUNTRY_CURRENCIES);

export function getCountryConfig(code: string): CountryConfig | undefined {
  return COUNTRY_CURRENCIES[code.toUpperCase()];
}
export function getCurrencySymbol(currency: string): string {
  for (const c of Object.values(COUNTRY_CURRENCIES)) if (c.currency === currency) return c.symbol;
  return currency;
}
