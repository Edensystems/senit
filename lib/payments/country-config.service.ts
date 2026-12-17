import { prisma } from "@/lib/prisma";
import { COUNTRY_CURRENCIES } from "@/lib/country";
import { getAllRegionalConfigs, getRegionalConfig } from "@/lib/geo/country-config";
import { clearCountryEnabledCache } from "@/lib/geo/geo.service";
import { koraAdapter } from "./kora.adapter";
import { paystackAdapter, ALL_PAYSTACK_CHANNELS } from "./paystack.adapter";
import type { CountryGatewayOption, PaymentProviderId } from "./types";

export interface CountryPaymentConfigDTO {
  countryCode: string;
  countryName: string;
  currency: string;
  currencySymbol: string;
  koraEnabled: boolean;
  paystackEnabled: boolean;
  defaultProvider: PaymentProviderId | null;
  koraChannels: string[];
  paystackChannels: string[];
  supportedCurrencies: string[];
  restrictions: Record<string, unknown> | null;
  isAvailable: boolean;
  warnings: string[];
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface UpdateCountryPaymentConfigInput {
  koraEnabled?: boolean;
  paystackEnabled?: boolean;
  defaultProvider?: PaymentProviderId | null;
  koraChannels?: string[];
  paystackChannels?: string[];
  supportedCurrencies?: string[];
  restrictions?: Record<string, unknown> | null;
  confirmDisableAll?: boolean;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((v) => String(v).trim()).filter(Boolean);
}

function buildDefaultConfigForCountry(countryCode: string): CountryPaymentConfigDTO {
  const code = countryCode.toUpperCase();
  const reg = getRegionalConfig(code);
  const koraBase = COUNTRY_CURRENCIES[code];
  const koraChannels = koraBase?.koraChannels ? [...koraBase.koraChannels] : [];
  const paystackSupportedCurrencies = paystackAdapter.getSupportedCurrencies();
  const currency = reg?.currency || koraBase?.currency || "KES";
  const paystackChannels = paystackSupportedCurrencies.includes(currency)
    ? paystackAdapter.getAvailableChannels(code)
    : [];

  const koraEnabled = Boolean(koraBase && koraChannels.length > 0);
  const paystackEnabled = false; // Safe default: opt-in per country by admin so existing Kora behavior is preserved

  return {
    countryCode: code,
    countryName: reg?.country || koraBase?.name || code,
    currency,
    currencySymbol: reg?.currencySymbol || koraBase?.symbol || currency,
    koraEnabled,
    paystackEnabled,
    defaultProvider: koraEnabled ? "KORA" : null,
    koraChannels,
    paystackChannels,
    supportedCurrencies: [currency],
    restrictions: null,
    isAvailable: koraEnabled || paystackEnabled,
    warnings: computeConfigWarnings(code, currency, koraEnabled, paystackEnabled, koraChannels, paystackChannels),
    updatedBy: null,
    updatedAt: null,
  };
}

export function computeConfigWarnings(
  countryCode: string,
  currency: string,
  koraEnabled: boolean,
  paystackEnabled: boolean,
  koraChannels: string[],
  paystackChannels: string[]
): string[] {
  const warnings: string[] = [];
  if (!koraEnabled && !paystackEnabled) {
    warnings.push("All payment gateways are disabled — subscription checkout is unavailable in this country.");
  }
  if (paystackEnabled) {
    if (!paystackAdapter.isConfigured()) {
      warnings.push("Paystack is enabled for this country, but PAYSTACK_SECRET_KEY is not configured.");
    }
    const supported = paystackAdapter.getSupportedCurrencies();
    if (!supported.includes(currency.toUpperCase())) {
      warnings.push(`Paystack merchant configuration does not list ${currency} as a supported currency.`);
    }
    const available = paystackAdapter.getAvailableChannels(countryCode);
    const unsupported = paystackChannels.filter((ch) => !available.includes(ch));
    if (unsupported.length > 0) {
      warnings.push(`Paystack channels [${unsupported.join(", ")}] may not be supported for ${countryCode} on the current account.`);
    }
    if (paystackChannels.length === 0) {
      warnings.push("No Paystack payment channels are selected for this country.");
    }
  }
  if (koraEnabled && koraChannels.length === 0) {
    warnings.push("Kora is enabled but no Kora channels are configured.");
  }
  return warnings;
}

export async function getCountryPaymentConfig(countryCode: string): Promise<CountryPaymentConfigDTO | null> {
  const code = countryCode.trim().toUpperCase();
  const reg = getRegionalConfig(code);
  if (!reg) return null;

  const defaults = buildDefaultConfigForCountry(code);

  try {
    const [dbConfig, dbCurrency] = await Promise.all([
      prisma.countryPaymentConfig.findUnique({ where: { countryCode: code } }),
      prisma.countryCurrency.findUnique({ where: { countryCode: code } }),
    ]);

    if (!dbConfig) {
      // Respect legacy CountryCurrency.isEnabled if row exists and no CountryPaymentConfig row yet
      if (dbCurrency && !dbCurrency.isEnabled) {
        return {
          ...defaults,
          koraEnabled: false,
          paystackEnabled: false,
          defaultProvider: null,
          isAvailable: false,
          warnings: computeConfigWarnings(code, defaults.currency, false, false, defaults.koraChannels, defaults.paystackChannels),
        };
      }
      return defaults;
    }

    const koraChannels = asStringArray(dbConfig.koraChannels);
    const paystackChannels = asStringArray(dbConfig.paystackChannels);
    const supportedCurrencies = asStringArray(dbConfig.supportedCurrencies);
    const effectiveCurrencies = supportedCurrencies.length > 0 ? supportedCurrencies : [defaults.currency];
    const koraEnabled = dbConfig.koraEnabled;
    const paystackEnabled = dbConfig.paystackEnabled;

    let defaultProvider: PaymentProviderId | null = (dbConfig.defaultProvider as PaymentProviderId | null) || null;
    if (defaultProvider === "KORA" && !koraEnabled) defaultProvider = paystackEnabled ? "PAYSTACK" : null;
    if (defaultProvider === "PAYSTACK" && !paystackEnabled) defaultProvider = koraEnabled ? "KORA" : null;
    if (!defaultProvider) {
      if (koraEnabled && !paystackEnabled) defaultProvider = "KORA";
      else if (paystackEnabled && !koraEnabled) defaultProvider = "PAYSTACK";
      else if (koraEnabled) defaultProvider = "KORA";
    }

    return {
      countryCode: code,
      countryName: dbConfig.countryName || defaults.countryName,
      currency: defaults.currency,
      currencySymbol: defaults.currencySymbol,
      koraEnabled,
      paystackEnabled,
      defaultProvider,
      koraChannels,
      paystackChannels,
      supportedCurrencies: effectiveCurrencies,
      restrictions: (dbConfig.restrictions as Record<string, unknown> | null) || null,
      isAvailable: koraEnabled || paystackEnabled,
      warnings: computeConfigWarnings(code, defaults.currency, koraEnabled, paystackEnabled, koraChannels, paystackChannels),
      updatedBy: dbConfig.updatedBy || null,
      updatedAt: dbConfig.updatedAt?.toISOString() || null,
    };
  } catch {
    return defaults;
  }
}

export async function listCountryPaymentConfigs(): Promise<CountryPaymentConfigDTO[]> {
  const all = getAllRegionalConfigs(true);
  const results = await Promise.all(all.map((r) => getCountryPaymentConfig(r.countryCode)));
  return results.filter((x): x is CountryPaymentConfigDTO => Boolean(x));
}

export async function updateCountryPaymentConfig(
  countryCode: string,
  input: UpdateCountryPaymentConfigInput,
  adminUserId: string
): Promise<{ ok: true; config: CountryPaymentConfigDTO } | { ok: false; code: string; error: string }> {
  const code = countryCode.trim().toUpperCase();
  const current = await getCountryPaymentConfig(code);
  if (!current) {
    return { ok: false, code: "UNSUPPORTED_COUNTRY", error: `Unknown country code: ${code}` };
  }

  const nextKoraEnabled = input.koraEnabled !== undefined ? Boolean(input.koraEnabled) : current.koraEnabled;
  const nextPaystackEnabled = input.paystackEnabled !== undefined ? Boolean(input.paystackEnabled) : current.paystackEnabled;

  // Guard: never disable the last available payment gateway in a country configured for subscriptions unless explicitly confirmed
  const wasAvailable = current.koraEnabled || current.paystackEnabled;
  const willBeAvailable = nextKoraEnabled || nextPaystackEnabled;
  if (wasAvailable && !willBeAvailable && !input.confirmDisableAll) {
    return {
      ok: false,
      code: "CONFIRM_DISABLE_LAST_GATEWAY",
      error: `Disabling the last payment gateway in ${current.countryName} will make subscription checkout unavailable. Confirm explicitly to proceed.`,
    };
  }

  const nextKoraChannels =
    input.koraChannels !== undefined
      ? input.koraChannels.map((c) => c.trim().toLowerCase()).filter(Boolean)
      : current.koraChannels;

  const nextPaystackChannels =
    input.paystackChannels !== undefined
      ? input.paystackChannels
          .map((c) => c.trim().toLowerCase())
          .filter((c) => (ALL_PAYSTACK_CHANNELS as string[]).includes(c))
      : current.paystackChannels;

  const nextCurrencies =
    input.supportedCurrencies !== undefined
      ? input.supportedCurrencies.map((c) => c.trim().toUpperCase()).filter(Boolean)
      : current.supportedCurrencies;

  let nextDefault: PaymentProviderId | null =
    input.defaultProvider !== undefined ? input.defaultProvider : current.defaultProvider;

  if (nextDefault === "KORA" && !nextKoraEnabled) nextDefault = nextPaystackEnabled ? "PAYSTACK" : null;
  if (nextDefault === "PAYSTACK" && !nextPaystackEnabled) nextDefault = nextKoraEnabled ? "KORA" : null;
  if (!nextDefault) {
    if (nextKoraEnabled && !nextPaystackEnabled) nextDefault = "KORA";
    else if (nextPaystackEnabled && !nextKoraEnabled) nextDefault = "PAYSTACK";
    else if (nextKoraEnabled && nextPaystackEnabled) nextDefault = "KORA";
  }

  const reg = getRegionalConfig(code)!;

  await prisma.countryPaymentConfig.upsert({
    where: { countryCode: code },
    update: {
      countryName: reg.country,
      koraEnabled: nextKoraEnabled,
      paystackEnabled: nextPaystackEnabled,
      defaultProvider: nextDefault,
      koraChannels: nextKoraChannels,
      paystackChannels: nextPaystackChannels,
      supportedCurrencies: nextCurrencies.length > 0 ? nextCurrencies : [reg.currency],
      restrictions: (input.restrictions !== undefined ? input.restrictions : current.restrictions) as any,
      updatedBy: adminUserId,
    },
    create: {
      countryCode: code,
      countryName: reg.country,
      koraEnabled: nextKoraEnabled,
      paystackEnabled: nextPaystackEnabled,
      defaultProvider: nextDefault,
      koraChannels: nextKoraChannels,
      paystackChannels: nextPaystackChannels,
      supportedCurrencies: nextCurrencies.length > 0 ? nextCurrencies : [reg.currency],
      restrictions: (input.restrictions ?? null) as any,
      updatedBy: adminUserId,
    },
  });

  // Synchronize legacy CountryCurrency.isEnabled so existing geo/regional checks remain consistent
  try {
    await prisma.countryCurrency.upsert({
      where: { countryCode: code },
      update: { isEnabled: willBeAvailable },
      create: {
        countryCode: code,
        countryName: reg.country,
        currencyCode: reg.currency,
        currencySymbol: reg.currencySymbol,
        currencyName: reg.currencyName,
        isEnabled: willBeAvailable,
      },
    });
    clearCountryEnabledCache();
  } catch {}

  console.info(
    "[audit] country_payment_config_updated admin=%s country=%s kora=%s paystack=%s default=%s",
    adminUserId,
    code,
    nextKoraEnabled,
    nextPaystackEnabled,
    nextDefault || "NONE"
  );

  const updated = (await getCountryPaymentConfig(code))!;
  return { ok: true, config: updated };
}

/**
 * Resolve customer-facing eligible gateways & channels for a given country and transaction currency.
 * Filters out unsupported channels and unconfigured/incompatible gateways.
 */
export async function getEligibleGatewaysForCountry(
  countryCode: string,
  transactionCurrency?: string
): Promise<{
  countryCode: string;
  countryName: string;
  currency: string;
  gateways: CountryGatewayOption[];
  defaultProvider: PaymentProviderId | null;
  unavailableReason?: string;
}> {
  const code = countryCode.trim().toUpperCase();
  const cfg = await getCountryPaymentConfig(code);
  if (!cfg) {
    return {
      countryCode: code,
      countryName: code,
      currency: transactionCurrency || "KES",
      gateways: [],
      defaultProvider: null,
      unavailableReason: `Country ${code} is not supported.`,
    };
  }

  const currency = (transactionCurrency || cfg.currency).toUpperCase();
  const gateways: CountryGatewayOption[] = [];

  if (cfg.koraEnabled && koraAdapter.isConfigured()) {
    const koraCurrencies = koraAdapter.getSupportedCurrencies();
    const koraAvailableChannels = koraAdapter.getAvailableChannels(code);
    const effectiveKoraChannels = cfg.koraChannels.filter((c) => koraAvailableChannels.includes(c));
    if (koraCurrencies.includes(currency) && effectiveKoraChannels.length > 0) {
      gateways.push({
        provider: "KORA",
        label: "Kora",
        enabled: true,
        isDefault: cfg.defaultProvider === "KORA",
        channels: effectiveKoraChannels,
        supportedCurrencies: koraCurrencies,
        requiresPhone: effectiveKoraChannels.includes("mobile_money"),
        checkoutType: "prompt_or_redirect",
      });
    }
  }

  if (cfg.paystackEnabled && paystackAdapter.isConfigured()) {
    const psCurrencies = paystackAdapter.getSupportedCurrencies();
    const psAvailableChannels = paystackAdapter.getAvailableChannels(code);
    const effectivePsChannels = cfg.paystackChannels.filter((c) => psAvailableChannels.includes(c));
    if (psCurrencies.includes(currency) && effectivePsChannels.length > 0) {
      gateways.push({
        provider: "PAYSTACK",
        label: "Paystack",
        enabled: true,
        isDefault: cfg.defaultProvider === "PAYSTACK",
        channels: effectivePsChannels,
        supportedCurrencies: psCurrencies,
        requiresPhone: false,
        checkoutType: "redirect",
      });
    }
  }

  // Ensure defaultProvider points to an eligible gateway
  let defaultProvider: PaymentProviderId | null = null;
  if (gateways.length === 1) {
    defaultProvider = gateways[0].provider;
    gateways[0].isDefault = true;
  } else if (gateways.length > 1) {
    const match = gateways.find((g) => g.provider === cfg.defaultProvider);
    defaultProvider = match ? match.provider : gateways[0].provider;
    for (const g of gateways) g.isDefault = g.provider === defaultProvider;
  }

  return {
    countryCode: cfg.countryCode,
    countryName: cfg.countryName,
    currency,
    gateways,
    defaultProvider,
    unavailableReason:
      gateways.length === 0
        ? `No payment gateways are currently available for ${cfg.countryName} (${currency}).`
        : undefined,
  };
}
