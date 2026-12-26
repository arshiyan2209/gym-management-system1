import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
export async function exercisePlatform(page: Page) {
  await page.getByRole("link", { name: "Subscription", exact: true }).click();
  await expect(page.getByText("Premium · trial")).toBeVisible();
  await page.getByLabel("Details", { exact: true }).fill("Review subscription");
  await page.getByText("Request support", { exact: true }).click();
  await expect(page.getByText(/billing · open/)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  const file = page.waitForEvent("download", { timeout: 15000 });
  await page.getByText("Export gym records").click();
  const data = JSON.parse(await readFile(await (await file).path(), "utf8"));
  expect(data.members).toBeInstanceOf(Array);
  expect(data.payments).toBeInstanceOf(Array);
  await page.goto("/platform");
  await expect(
    page.getByRole("heading", { name: "Access unavailable" }),
  ).toBeVisible();
  await expect(page.getByText("Platform administration")).toHaveCount(0);
}
