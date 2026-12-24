import { describe, expect, it } from "vitest";
import {
  partnerSchema,
  paymentMethodSchema,
  testimonialSchema,
  trustSealSchema,
} from "./website-content";

const uploadedImage = "/api/website-assets/123e4567-e89b-42d3-a456-426614174000";

describe("website content validation", () => {
  it("requires confirmed consent before a testimonial can be published", () => {
    const testimonial = {
      userName: "A. Customer",
      testimonial: "This is a genuine customer statement with enough detail.",
      isPublished: true,
    };

    expect(testimonialSchema.safeParse(testimonial).success).toBe(false);
    expect(testimonialSchema.safeParse({ ...testimonial, consentConfirmed: true }).success).toBe(true);
  });

  it("rejects unsafe social profile URLs", () => {
    const result = testimonialSchema.safeParse({
      userName: "A. Customer",
      testimonial: "This is a genuine customer statement with enough detail.",
      profileUrl: "javascript:alert(1)",
    });

    expect(result.success).toBe(false);
  });

  it("requires reviewed evidence before activating a certification claim", () => {
    const seal = {
      title: "Verified certificate",
      sealType: "VERIFIED_CERTIFICATION",
      isActive: true,
    };

    expect(trustSealSchema.safeParse(seal).success).toBe(false);
    expect(trustSealSchema.safeParse({ ...seal, isVerified: true }).success).toBe(true);
  });

  it("requires authorization and a logo before publishing a partner", () => {
    const partner = {
      name: "Example Organization",
      logoUrl: uploadedImage,
      isActive: true,
    };

    expect(partnerSchema.safeParse(partner).success).toBe(false);
    expect(partnerSchema.safeParse({ ...partner, isAuthorized: true }).success).toBe(true);
  });

  it("requires an icon before displaying a payment method", () => {
    expect(paymentMethodSchema.safeParse({ name: "Visa", isActive: true }).success).toBe(false);
    expect(paymentMethodSchema.safeParse({ name: "Visa", iconUrl: uploadedImage, isActive: true }).success).toBe(false);
    expect(paymentMethodSchema.safeParse({ name: "Visa", iconUrl: uploadedImage, isAuthorized: true, isActive: true }).success).toBe(true);
  });
});
