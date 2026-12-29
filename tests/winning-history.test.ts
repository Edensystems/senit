import { describe, expect, it } from "vitest";
import { matchSchema } from "@/lib/validation";

describe("Winning History result validation", () => {
  const base = {
    homeTeam: "Team A",
    awayTeam: "Team B",
    matchDate: "2026-12-28",
    kickoffTime: "15:00",
    prediction: "Home Win",
    odds: "1.85",
    matchType: "FREE",
    isPublished: true,
  };

  it("accepts a complete 2-1 result", () => {
    const parsed = matchSchema.safeParse({ ...base, resultStatus: "WON", homeTeamScore: 2, awayTeamScore: 1 });
    expect(parsed.success).toBe(true);
  });

  it("accepts a 0-0 result", () => {
    const parsed = matchSchema.safeParse({ ...base, resultStatus: "WON", homeTeamScore: 0, awayTeamScore: 0 });
    expect(parsed.success).toBe(true);
  });

  it("rejects a WON result with a missing score", () => {
    const parsed = matchSchema.safeParse({ ...base, resultStatus: "WON", homeTeamScore: 2, awayTeamScore: null });
    expect(parsed.success).toBe(false);
  });

  it("rejects negative and decimal scores", () => {
    expect(matchSchema.safeParse({ ...base, resultStatus: "WON", homeTeamScore: -1, awayTeamScore: 1 }).success).toBe(false);
    expect(matchSchema.safeParse({ ...base, resultStatus: "WON", homeTeamScore: 1.5, awayTeamScore: 1 }).success).toBe(false);
  });
});
