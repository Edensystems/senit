import { describe, expect, it } from "vitest";
import { formatPlanDuration } from "./plan-display";

describe("formatPlanDuration", () => {
  it.each([
    [{ durationHours: 24, durationValue: 1, durationUnit: "DAYS" }, "1 day"],
    [{ durationHours: 168, durationValue: 7, durationUnit: "DAYS" }, "7 days"],
    [{ durationHours: 720, durationValue: 1, durationUnit: "MONTHS" }, "1 month"],
    [{ durationHours: 48 }, "2 days"],
    [{ durationHours: 30 }, "30 hours"],
  ])("formats configured duration %o", (plan, expected) => {
    expect(formatPlanDuration(plan)).toBe(expected);
  });
});
