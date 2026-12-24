import { describe, expect, it } from "vitest";
import { detectWebsiteImageMime, isSupportedImageUpload } from "./website-assets";

describe("website image upload validation", () => {
  it("accepts matching PNG, JPEG, and WebP signatures and extensions", () => {
    expect(isSupportedImageUpload("badge.png", "image/png", Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
    expect(isSupportedImageUpload("avatar.jpeg", "image/jpeg", Uint8Array.from([0xff, 0xd8, 0xff]))).toBe(true);
    expect(isSupportedImageUpload("logo.webp", "image/webp", new TextEncoder().encode("RIFF1234WEBP"))).toBe(true);
  });

  it("rejects mismatched extensions, MIME types, and non-raster files", () => {
    const svg = new TextEncoder().encode("<svg></svg>");

    expect(isSupportedImageUpload("image.svg", "image/svg+xml", svg)).toBe(false);
    expect(isSupportedImageUpload("image.png", "image/jpeg", Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(false);
    expect(detectWebsiteImageMime(svg)).toBeNull();
  });
});
