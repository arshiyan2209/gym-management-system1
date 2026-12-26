import { expect, it } from "vitest";
import { paise, inr, gateway } from "./model";
it("parses exact manual amounts and rejects malformed or overflowing inputs", () => {
  expect(paise("299.07")).toBe(29907);
  expect(inr(paise("0.1"))).toBe("₹0.10");
  for (const s of ["", "1.999", "2e2", "-1", "99999999"])
    expect(() => paise(s)).toThrow();
});
it("keeps live billing disconnected", () => expect(gateway).toBeNull());
