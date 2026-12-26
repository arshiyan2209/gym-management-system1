import { expect, it } from "vitest";
import { weekly, rate, csv } from "./model";
it("groups partial weeks across a year boundary", () => {
  expect(
    weekly(
      ["2025-12-31", "2026-01-04", "2026-01-05"].map((day) => ({
        day,
        visits: 1,
      })),
    ),
  ).toEqual([
    { day: "2025-12-29", visits: 2 },
    { day: "2026-01-05", visits: 1 },
  ]);
});
it("separates empty cohorts from zero renewals", () => {
  expect(rate(0, 0)).toBe("—");
  expect(rate(0, 3)).toBe("0.0%");
  expect(rate(2, 3)).toBe("66.7%");
});
it("neutralizes spreadsheet formulas", () =>
  expect(csv([[" =cmd", "@name"]])).toContain("' =cmd"));
