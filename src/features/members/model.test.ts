import { expect, it } from "vitest";
import { formSchema, parseMembers, exportMembers } from "./model";
const today = "2026-01-01";
const parse = (body: string) =>
  parseMembers("name,phone,joined\n" + body, today);
it("normalizes phones and refuses invalid days", () => {
  const model = formSchema(today);
  const input = { name: "Test", phone: "98765 43210", joined: "2024-02-29" };
  expect(model.parse(input).phone).toBe("+919876543210");
  for (const joined of ["2025-02-29", "2026-01-02", "bad"])
    expect(model.safeParse({ ...input, joined }).success).toBe(false);
  expect(model.safeParse({ ...input, birth: "2024-03-01" }).success).toBe(
    false,
  );
});
it("previews quoted values and flags duplicate or invalid rows", () => {
  const rows = parse(
    '"Last, First",9876543210,2024-02-29\nTest,+919876543210,2025-03-01\nInvalid,42,2024-01-01',
  );
  expect(rows[0].name).toBe("Last, First");
  expect(rows[1].reason).toContain("Duplicate");
  expect(rows[2].reason).toContain("phone");
  expect(() => parseMembers("name,role\nX,owner", today)).toThrow();
  expect(() => parse('"unfinished')).toThrow();
  expect(() => parse("x,9876543210,2025-01-01\n".repeat(101))).toThrow();
});
it("protects spreadsheet cells from formulas", () => {
  expect(
    exportMembers([["M-1", " =2+3", "+919876543210", "", "", ""]]),
  ).toContain("' =2+3");
});
