import { describe, it, expect } from "vitest";
import { channelRequiresPhone, paymentInstruction, resolveGatewaySelection, type CheckoutGateway } from "./checkout-logic";

const paystack: CheckoutGateway = {
  provider: "PAYSTACK",
  label: "Paystack",
  enabled: true,
  isDefault: true,
  channels: ["card", "mobile_money", "bank_transfer", "ussd"],
  supportedCurrencies: ["KES", "NGN"],
  requiresPhone: false,
  checkoutType: "redirect",
};

const kora: CheckoutGateway = {
  provider: "KORA",
  label: "Kora",
  enabled: true,
  isDefault: false,
  channels: ["mobile_money", "bank"],
  supportedCurrencies: ["KES"],
  requiresPhone: true,
  checkoutType: "prompt_or_redirect",
};

describe("Checkout selection logic", () => {
  it("auto-selects the only gateway and its first channel", () => {
    const r = resolveGatewaySelection([paystack], "PAYSTACK", null, "");
    expect(r.provider).toBe("PAYSTACK");
    expect(r.channel).toBe("card");
    expect(r.requiresPhone).toBe(false);
  });

  it("preserves default gateway when both are enabled and resets unsupported channel on gateway switch", () => {
    const both = resolveGatewaySelection([kora, paystack], "PAYSTACK", "KORA", "bank");
    expect(both.provider).toBe("KORA");
    expect(both.channel).toBe("bank");
    expect(both.requiresPhone).toBe(true);

    const switched = resolveGatewaySelection([kora, paystack], "PAYSTACK", "PAYSTACK", "bank");
    expect(switched.provider).toBe("PAYSTACK");
    expect(switched.channel).toBe("card");
    expect(switched.requiresPhone).toBe(false);
  });

  it("keeps a valid channel when switching between gateways that share it", () => {
    const r = resolveGatewaySelection([kora, paystack], "PAYSTACK", "PAYSTACK", "mobile_money");
    expect(r.channel).toBe("mobile_money");
    expect(r.requiresPhone).toBe(true);
  });

  it("returns no selection when no gateways are available", () => {
    const r = resolveGatewaySelection([], null, null, "card");
    expect(r.provider).toBeNull();
    expect(r.channel).toBe("");
    expect(r.requiresPhone).toBe(false);
  });

  it("derives phone requirement from provider and channel", () => {
    expect(channelRequiresPhone("KORA", "mobile_money")).toBe(true);
    expect(channelRequiresPhone("PAYSTACK", "card")).toBe(false);
    expect(channelRequiresPhone("PAYSTACK", "ussd")).toBe(true);
  });

  it("provides contextual payment instructions without promising unsupported flows", () => {
    expect(paymentInstruction("PAYSTACK", "card")).toContain("Secure card payment");
    expect(paymentInstruction("KORA", "mobile_money")).toContain("payment request on your selected phone number");
    expect(paymentInstruction(null, null)).toContain("Choose a payment method");
  });
});
