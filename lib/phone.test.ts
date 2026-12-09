import { describe, it, expect } from "vitest";
import { normalizeKePhone } from "./phone";

describe("normalizeKePhone", () => {
  it("normalizes 07", () => expect(normalizeKePhone("0712345678")).toBe("254712345678"));
  it("normalizes 01", () => expect(normalizeKePhone("0112345678")).toBe("254112345678"));
  it("keeps 254", () => expect(normalizeKePhone("254712345678")).toBe("254712345678"));
  it("strips +", () => expect(normalizeKePhone("+254712345678")).toBe("254712345678"));
  it("rejects short", () => expect(normalizeKePhone("07123")).toBeNull());
});
