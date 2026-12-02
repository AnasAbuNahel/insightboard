import { describe, expect, it } from "vitest";
import { compact, isoDaysAgo, money, shares, shortDate } from "./format";

describe("format helpers", () => {
  it("formats money and compact numbers", () => {
    expect(money("1234.5")).toBe("$1,235");
    expect(money("1234.5", true)).toBe("$1,234.50");
    expect(compact(15300)).toBe("15.3K");
  });

  it("computes range starts inclusively", () => {
    expect(isoDaysAgo("2026-03-31", 30)).toBe("2026-03-02");
  });

  it("formats dates by granularity", () => {
    expect(shortDate("2026-03-01", "month")).toBe("Mar 26");
    expect(shortDate("2026-03-05")).toBe("Mar 5");
  });

  it("computes shares that sum to ~100", () => {
    const s = shares([{ revenue: "75" }, { revenue: "25" }]);
    expect(s.map((x) => x.share)).toEqual([75, 25]);
  });
});
