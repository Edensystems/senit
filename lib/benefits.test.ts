import { describe, it, expect } from "vitest";
import { parseBenefits } from "./benefits";

describe("parseBenefits", () => {
  it("splits a comma-separated string into individual benefits", () => {
    expect(
      parseBenefits(
        "Every day is game day! Check out our daily tips and win big, Access 24 hours Vip Prediction, Expert Football Prediction"
      )
    ).toEqual([
      "Every day is game day! Check out our daily tips and win big",
      "Access 24 hours Vip Prediction",
      "Expert Football Prediction",
    ]);
  });

  it("trims whitespace and ignores empty items", () => {
    expect(parseBenefits("  One  ,  , Two ,   ,Three  ")).toEqual(["One", "Two", "Three"]);
  });

  it("handles null, undefined, and empty strings", () => {
    expect(parseBenefits(null)).toEqual([]);
    expect(parseBenefits(undefined)).toEqual([]);
    expect(parseBenefits("")).toEqual([]);
    expect(parseBenefits("   ")).toEqual([]);
  });

  it("preserves already-array benefits", () => {
    expect(parseBenefits(["Daily tips", " Expert picks ", ""])).toEqual(["Daily tips", "Expert picks"]);
  });

  it("preserves original wording, punctuation, and capitalization", () => {
    expect(parseBenefits("Win BIG! , 24/7 VIP Access")).toEqual(["Win BIG!", "24/7 VIP Access"]);
  });
});
