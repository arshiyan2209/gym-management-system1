import { expect, it } from "vitest";
import { timeline, decimal, minor } from "./model";
it("preserves exact two-place amounts", () => {
  expect(decimal(minor("1250.7"))).toBe("1250.70");
  expect(decimal(minor("0.01"))).toBe("0.01");
  expect(() => minor("1.005")).toThrow();
});
it("replays calendar boundaries without advancing during freezes", () => {
  const t = {
    start: "2028-02-29",
    history: [
      { date: "2028-02-28", action: "assign", expiry: "2028-03-29" },
      { date: "2028-03-01", action: "freeze", expiry: "2028-03-29" },
      { date: "2028-04-01", action: "resume", expiry: "2028-04-29" },
    ],
  };
  const rows = timeline(t, "2028-04-29");
  expect(rows.filter((r) => r.label === "Expiring soon")).toEqual([
    { date: "2028-04-22", label: "Expiring soon" },
  ]);
  expect(rows.at(-1)?.label).toBe("Expired");
});
