import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
export async function exerciseAttendance(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const click = async (name: string) => button(name).click();
  const fits = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  await page.getByRole("link", { name: "Attendance history" }).click();
  await expect(page.getByText("Attendance consistency")).toBeVisible();
  await fits();
  await page.getByRole("link", { name: "All attendance" }).click();
  await click("Present");
  await click("Check out");
  await click("Check in again");
  await expect(page.getByText(/^In \d/)).toHaveCount(2);
  await page.getByLabel("Reason for edits").fill("Correct duplicate test");
  await click("Not marked");
  await page.getByLabel("Select Plan Test").check();
  await click("Bulk Present");
  await click("Confirm");
  await expect(button("Check out")).toBeVisible();
  await click("Finalize day");
  await click("Confirm");
  await expect(button("Reopen day")).toBeVisible();
  await expect(button("Check out")).toHaveCount(0);
  await click("Reopen day");
  await click("Confirm");
  await expect(button("Finalize day")).toBeVisible();
  await page.getByText("Schedules and holidays").click();
  await page.getByLabel("Holiday on").fill("Club holiday");
  await click("Save holiday");
  await expect(page.getByText("Club holiday", { exact: true })).toBeVisible();
  await page.getByText("Schedules and holidays").click();
  await click("Remove holiday");
  await expect(button("Check out")).toBeVisible();
  await fits();
  await click("week");
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
  const event = page.waitForEvent("download");
  await click("Export full week CSV");
  const csv = await readFile(await (await event).path(), "utf8");
  expect(csv).toContain("Plan Test");
  expect(csv).toContain("Present");
  await fits();
}
