import { expect, type Page } from "@playwright/test";
export async function exercisePlans(page: Page, consent = false) {
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("link", { name: "Membership plans" }).click();
  await click("Create plan");
  await page.getByLabel("Plan name").fill("Monthly club");
  await page.getByLabel("Plan fee").fill("1250.75");
  await click("Save plan");
  await expect(page.getByText("Monthly club", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Members", exact: true }).click();
  await page.getByText("Add member").click();
  await page.getByLabel("Full name").fill("Plan Test");
  await page.getByLabel("Phone number").fill("9876543211");
  if (consent) await page.getByLabel("WhatsApp").check();
  await click("Register member");
  await page.getByText("Manage membership").click();
  await click("Assign plan");
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await click("Renew membership");
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByText("Back to profile").click();
  await expect(page.getByText("Active", { exact: true }).first()).toBeVisible();
}
