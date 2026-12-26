import { it, expect } from "vitest";
import { portraitHeaders, portraitPath } from "../features/members/portrait";
import { scanCommand, response } from "../features/qr/contract";
import { contextSchema } from "./identity";
const id = "c6987b98-0b46-4a31-9d4a-a30ecdd72670";
it("requires typed session identity", () => {
  expect(
    contextSchema.parse({ userId: id, profile: null, contexts: [] }).userId,
  ).toBe(id);
  expect(
    contextSchema.safeParse({
      userId: id,
      profile: null,
      contexts: [{ role: "admin" }],
    }).success,
  ).toBe(false);
});
it("keeps preview separate from confirmed check-in", () => {
  expect(scanCommand({ code: "A" }).action).toBe("preview");
  expect(scanCommand({ token: "abc" }, id)).toEqual({
    token: "abc",
    confirmed: id,
    action: "checkin",
  });
  expect(scanCommand({ token: "x".repeat(257) })).toMatchObject({
    token: "invalid",
  });
  expect(response.safeParse({ result: "unexpected" }).success).toBe(false);
});
it("scopes portraits and rejects missing tokens", () => {
  expect(portraitPath({ gymId: id, branchId: id }, id)).toBe(
    [id, id, id].join("/"),
  );
  expect(() => portraitPath({ gymId: id, branchId: id }, "../")).toThrow();
  expect(() => portraitHeaders()).toThrow();
  expect(portraitHeaders("synthetic", 3)["X-Member-Version"]).toBe("3");
});
