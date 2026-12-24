import { describe, expect, it } from "vitest";
import { dateRangeInTimezone, todayISOInTimezone } from "./utils";

describe("dateRangeInTimezone", () => {
  it("includes three prior days, today, and two upcoming days", () => {
    const dates = dateRangeInTimezone(3, "UTC", 2);
    const today = todayISOInTimezone("UTC");
    const todayIndex = dates.indexOf(today);

    expect(dates).toHaveLength(6);
    expect([2, 3]).toContain(todayIndex);
    const center = Date.parse(`${dates[3]}T00:00:00Z`);
    expect(dates.map((date) => Date.parse(`${date}T00:00:00Z`))).toEqual(
      dates.map((_, index) => center + (index - 3) * 24 * 60 * 60 * 1000)
    );
  });
});
