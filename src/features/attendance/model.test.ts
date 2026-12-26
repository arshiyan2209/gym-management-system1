import { it, expect } from "vitest";
import { consistency, isoIndex } from "./model";
it("counts one eligible date per row and does not classify unknowns as absences", () => {
  const day = { date: "2028-02-29", status: "Present", blocked: null };
  expect(
    consistency(
      [
        day,
        { ...day, date: "2028-02-28", status: "Not marked" },
        { ...day, date: "2028-02-27", status: "Absent" },
        { ...day, date: "2028-03-01" },
        { ...day, status: "Excused" },
        ...["Gym closed", "Holiday", "Rest day", "No eligible membership"].map(
          (blocked) => ({ ...day, blocked }),
        ),
      ],
      day.date,
    ),
  ).toEqual({ percent: "33.3%", eligible: 3, present: 1, unknown: 1 });
  expect(consistency([], day.date).percent).toBe("—");
});
it("starts weeks on Monday using civil dates", () => {
  expect(isoIndex("2028-02-28")).toBe(0);
  expect(isoIndex("2028-03-05")).toBe(6);
});
