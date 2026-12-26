import { expect, type Page } from "@playwright/test";
export async function exerciseAnalytics(page: Page) {
  await page.getByText("Branch workspace", { exact: true }).click();
  const dashboard = page.locator(".analytics");
  await expect(
    dashboard.getByText("451.00", { exact: true }).first(),
  ).toBeVisible();
  await expect(dashboard.getByText("331.00", { exact: true })).toBeVisible();
  await dashboard.getByText("Apply range").click();
  const file = page.waitForEvent("download");
  await dashboard.getByText("Export report CSV").click();
  const { readFile } = await import("node:fs/promises");
  expect(await readFile(await (await file).path(), "utf8")).toContain("451.00");
  await expect(
    dashboard.getByText("Member consistency", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
