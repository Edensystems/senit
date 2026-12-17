export type CheckoutGateway = {
  provider: "KORA" | "PAYSTACK";
  label: string;
  enabled: boolean;
  isDefault: boolean;
  channels: string[];
  supportedCurrencies: string[];
  requiresPhone: boolean;
  checkoutType: "redirect" | "prompt_or_redirect";
};

export function channelLabel(ch: string): string {
  const map: Record<string, string> = {
    mobile_money: "Mobile Money",
    bank: "Bank",
    bank_transfer: "Bank Transfer",
    card: "Card",
    ussd: "USSD",
    qr: "QR Code",
    eft: "EFT",
    apple_pay: "Apple Pay",
  };
  return map[ch] || ch;
}

export function channelRequiresPhone(provider: "KORA" | "PAYSTACK", channel: string): boolean {
  if (provider === "KORA") return channel === "mobile_money" || channel === "bank" || channel === "card";
  return channel === "mobile_money" || channel === "ussd";
}

export function paymentInstruction(provider: "KORA" | "PAYSTACK" | null, channel: string | null): string {
  if (!provider || !channel) return "Choose a payment method to continue.";
  const name = provider === "PAYSTACK" ? "Paystack" : "Kora";
  if (channel === "mobile_money") {
    return `Secure payment via ${name}. You will receive a payment request on your selected phone number.`;
  }
  if (channel === "card") return `Secure card payment processed by ${name}.`;
  if (channel === "bank" || channel === "bank_transfer" || channel === "eft") {
    return `Follow the secure payment instructions provided by ${name}.`;
  }
  if (channel === "ussd") {
    return `You will receive secure USSD instructions from ${name} on your selected phone number.`;
  }
  return `Secure payment processed by ${name}.`;
}

/**
 * Resolve the active gateway and channel after gateway/channel/country changes.
 * Always selects the first available channel when the current channel is not supported.
 */
export function resolveGatewaySelection(
  gateways: CheckoutGateway[],
  defaultProvider: "KORA" | "PAYSTACK" | null,
  currentProvider: "KORA" | "PAYSTACK" | null,
  currentChannel: string
): { provider: "KORA" | "PAYSTACK" | null; channel: string; requiresPhone: boolean } {
  if (gateways.length === 0) return { provider: null, channel: "", requiresPhone: false };

  const preferred = gateways.find((g) => g.provider === currentProvider) || gateways.find((g) => g.provider === defaultProvider) || gateways[0];
  const channel = preferred.channels.includes(currentChannel) ? currentChannel : preferred.channels[0] || "";
  return {
    provider: preferred.provider,
    channel,
    requiresPhone: Boolean(channel && channelRequiresPhone(preferred.provider, channel)),
  };
}
