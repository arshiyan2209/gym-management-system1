import { expect, type Page } from "@playwright/test";
export async function exerciseCoach(page: Page) {
  await page.getByText(/Coaching & freeze requests/).click();
  await page.getByLabel(/Member explicitly agreed/).check();
  await page.getByText("Record consent").click();
  await page.getByLabel(/Weight \(kg/).fill("70.5");
  await page.getByText("Save entry").click();
  await expect(page.getByText(/70\.5 kg/)).toBeVisible();
  await page.getByText("Request freeze").click();
  await page.getByText("Decline", { exact: true }).click();
  await expect(page.getByText(/freeze declined/)).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("Withdraw and delete coaching data").click();
  await expect(page.getByText("Record consent")).toBeVisible();
  await expect(page.getByText(/70\.5 kg/)).toHaveCount(0);
}
