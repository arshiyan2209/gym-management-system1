import { expect, type Page } from "@playwright/test";
export async function exerciseReminders(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const click = async (name: string) => button(name).click();
  await page.getByText("Member reminders", { exact: true }).click();
  // No manual run here. Wait for the actual pg_cron worker to create the task.
  await expect(async () => {
    await page.reload();
    await expect(
      page.getByText("Payment due today", { exact: true }),
    ).toBeVisible({ timeout: 3000 });
  }).toPass({ intervals: [4000], timeout: 90000 });
  await click("Approve WhatsApp");
  await click("Confirm");
  await click("Record failed attempt");
  await click("Prepare manual retry");
  await expect(button("Record contact")).toBeVisible();
  await click("Snooze");
  await expect(page.getByText("No reminders here.")).toBeVisible();
  await click("Snoozed");
  await expect(page.getByText(/Snoozed until/)).toBeVisible();
  await click("Dismiss");
  await click("Confirm");
  await click("History");
  await expect(page.getByText(/dismissed/)).toBeVisible();
  await page.getByRole("link", { name: "All reminders" }).click();
  await click("Processing");
  await expect(page.getByText(/· Completed/).first()).toBeVisible();
  await click("Rules");
  await click("Inbox");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
