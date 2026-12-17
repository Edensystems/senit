export type PaymentProviderId = "KORA" | "PAYSTACK";

export type NormalizedPaymentStatus =
  | "INITIATED"
  | "PENDING"
  | "PROCESSING"
  | "SUCCESSFUL"
  | "FAILED"
  | "ABANDONED"
  | "CANCELLED"
  | "REVERSED"
  | "REFUNDED"
  | "EXPIRED";

export type PaystackChannel =
  | "card"
  | "bank"
  | "bank_transfer"
  | "ussd"
  | "mobile_money"
  | "qr"
  | "eft"
  | "apple_pay";

export type KoraChannel = "mobile_money" | "bank" | "card" | "bank_transfer";

export interface PricingSnapshot {
  snapshotId: string;
  planId: string;
  planName: string;
  planCode?: string | null;
  durationHours: number;
  durationValue?: number | null;
  durationUnit?: string | null;
  originalPrice: string;
  originalCurrency: string;
  transactionAmount: string;
  transactionAmountInSubunits: number;
  transactionCurrency: string;
  countryCode: string;
  provider: PaymentProviderId;
  exchangeRate: string | null;
  pricingSource: string;
  rateSource?: string | null;
  capturedAt: string;
}

export interface ProviderInitParams {
  reference: string;
  amount: string; // Major units as decimal string, e.g. "200.00"
  amountInSubunits: number;
  currency: string;
  email: string;
  phoneNumber?: string | null;
  narration?: string;
  paymentMethod?: string | null;
  channels?: string[];
  callbackUrl?: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderInitResult {
  ok: boolean;
  provider: PaymentProviderId;
  providerReference: string | null;
  checkoutUrl: string | null;
  accessCode?: string | null;
  error?: string;
  raw: unknown;
}

export interface ProviderVerifyResult {
  ok: boolean;
  provider: PaymentProviderId;
  status: NormalizedPaymentStatus;
  providerStatus: string;
  reference: string;
  providerReference: string | null;
  amount: string | null; // Major units string
  amountInSubunits: number | null;
  currency: string | null;
  channel: string | null;
  paidAt: string | null;
  metadata?: Record<string, unknown> | null;
  error?: string;
  raw: unknown;
}

export interface ProviderAdapter {
  readonly provider: PaymentProviderId;
  isMock(): boolean;
  isConfigured(): boolean;
  getEnvironment(): "test" | "live" | "mock" | "unconfigured";
  getSupportedCurrencies(): string[];
  getAvailableChannels(countryCode?: string): string[];
  initialize(params: ProviderInitParams): Promise<ProviderInitResult>;
  verify(reference: string): Promise<ProviderVerifyResult>;
  verifyWebhookSignature(rawBody: string, signature: string | null): boolean;
  testConnection(): Promise<{ ok: boolean; environment: string; message: string; details?: Record<string, unknown> }>;
}

export interface CountryGatewayOption {
  provider: PaymentProviderId;
  label: string;
  enabled: boolean;
  isDefault: boolean;
  channels: string[];
  supportedCurrencies: string[];
  requiresPhone: boolean;
  checkoutType: "redirect" | "prompt_or_redirect";
  warnings?: string[];
}
