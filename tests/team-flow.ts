import { type Page, expect } from "@playwright/test";
export async function exerciseTeam(page: Page) {
  await page.getByText("Team & branches", { exact: true }).click();
  const box = page.locator("details.team");
  const form = box.getByText("Create branch").locator("..");
  await form.getByLabel("Branch name").fill("North");
  await form.getByLabel("Branch code").fill("NORTH");
  await box.getByText("Create branch").click();
  await expect(box.getByText("Save branch")).toHaveCount(2);
  await box.getByLabel("Employee email").fill("coach@example.test");
  await box.getByText("Invite employee").click();
  await box.getByText("Revoke invite").click();
  await expect(box.getByText("Revoke invite")).toHaveCount(0);
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  });
  await box.getByLabel("Report start").fill(today);
  await box.getByLabel("Report end").fill(today);
  await box.getByText("Consolidate", { exact: true }).click();
  await expect(box.getByText(/Collections 451\.00/)).toBeVisible();
}
