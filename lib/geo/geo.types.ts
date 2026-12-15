export type RegionalConfig = {
  country: string;
  countryCode: string; // alpha-2
  countryCode3?: string;
  currency: string;
  currencySymbol: string;
  currencyName: string;
  currencyDecimals: number;
  currencyLocale: string;
  dialingCode: string;
  timezone: string;
  dateFormat: string;
  numberFormat: string;
  paymentMethods: string[];
  isEnabled: boolean;
  isPaymentSupported: boolean;
};

export type GeoDetectionSource = "preference" | "ip" | "profile" | "locale" | "default";
