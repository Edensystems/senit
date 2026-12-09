import { describe, it, expect } from "vitest";
import { renewalStartsAt, calculateExpiry } from "./subscription";

describe("subscription renewal", () => {
  it("extends from existing expiry when active", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    const expiry = new Date("2026-12-10T10:00:00Z");
    expect(renewalStartsAt(expiry, now)).toEqual(expiry);
  });
  it("starts from now when expired", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    const expiry = new Date("2026-12-08T10:00:00Z");
    expect(renewalStartsAt(expiry, now)).toEqual(now);
  });
  it("calculateExpiry adds hours", () => {
    const start = new Date("2026-12-09T10:00:00Z");
    expect(calculateExpiry(start, 24)).toEqual(new Date("2026-12-10T10:00:00Z"));
  });
});
