import { exercisePlatform } from "./platform-flow";
import { exerciseCoach } from "./coach-flow";
import { exerciseTeam } from "./team-flow";
import { exerciseAnalytics } from "./analytics-flow";
import { exerciseCommunication } from "./communication-flow";
import { exerciseReminders } from "./reminder-flow";
import { exerciseQR } from "./qr-flow";
import { exerciseAttendance } from "./attendance-flow";
import { exerciseFinance } from "./finance-flow";
import { exercisePlans } from "./plan-flow";
import { exerciseMembers } from "./member-flow";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import process from "node:process";
test("local Supabase and Mailpit owner lifecycle", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.GYMOS_LOCAL_AUTH !== "1",
    "Requires disposable local Supabase and Mailpit",
  );
  test.setTimeout(360000);
  page.setDefaultTimeout(45000);
  const email = "gymos-" + randomUUID() + "@example.test";
  const pass = "Test!" + randomUUID();
  async function follow(kind: string) {
    let link = "";
    await expect
      .poll(
        async () => {
          const response = await request.get(
            "http://127.0.0.1:54324/api/v1/search",
            { params: { query: "to:" + email } },
          );
          const messages = await response.json();
          for (const row of messages.messages) {
            const mail = await (
              await request.get(
                "http://127.0.0.1:54324/api/v1/message/" + row.ID,
              )
            ).json();
            for (const match of mail.HTML.matchAll(/href="([^"]+)"/gi)) {
              const url = new URL(match[1].replaceAll("&amp;", "&"));
              if (
                ["http://127.0.0.1:54321", "http://localhost:54321"].includes(
                  url.origin,
                ) &&
                url.pathname === "/auth/v1/verify" &&
                url.searchParams.get("type") === kind
              ) {
                link = url.href;
                return true;
              }
            }
          }
          return false;
        },
        { timeout: 45000 },
      )
      .toBe(true);
    await page.goto(link);
  }
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Local test owner");
  await page.getByLabel("Email address").fill(email);
  await page.locator("#password").fill(pass);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText("confirmation");
  await follow("signup");
  await expect(page).toHaveURL(/\/onboard$/, { timeout: 45000 });
  await page.getByLabel("Personal phone").fill("+919999999999");
  await page.getByLabel("Gym name").fill("Local test gym");
  await page.getByLabel("Gym contact").fill("+919999999999");
  await page.getByLabel("Gym address").fill("Synthetic address");
  const reminders = process.env.GYMOS_TEST_REMINDERS === "1";
  if (reminders)
    await page
      .getByLabel("Timezone")
      .selectOption(new Date().getUTCHours() < 8 ? "Asia/Tokyo" : "UTC");
  await page.getByText("Create gym").click();
  await expect(page.locator("h1")).toHaveText("Local test gym");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Local test gym");
  await page.getByText("Log out").click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByText("Forgot password?").click();
  await page.getByLabel("Email address").fill(email);
  await page.getByText("Request reset link").click();
  await expect(page.getByRole("status")).toContainText("reset email");
  await follow("recovery");
  await page.locator("#password").fill(pass + "2");
  await page.locator("#confirm").fill(pass + "2");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByRole("status")).toContainText("Password updated");
  await page.getByText("Back to login").click();
  await page.getByLabel("Email address").fill(email);
  await page.locator("#password").fill(pass + "2");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("h1")).toHaveText("Local test gym");
  if (process.env.GYMOS_TEST_PLANS === "1")
    await exercisePlans(
      page,
      reminders || process.env.GYMOS_TEST_COMMUNICATION === "1",
    );
  if (process.env.GYMOS_TEST_COMMUNICATION === "1")
    await exerciseCommunication(page);
  if (reminders) await exerciseReminders(page);
  if (process.env.GYMOS_TEST_QR === "1") await exerciseQR(page);
  if (process.env.GYMOS_TEST_COACH === "1") await exerciseCoach(page);
  if (process.env.GYMOS_TEST_ATTENDANCE === "1") await exerciseAttendance(page);
  if (process.env.GYMOS_TEST_FINANCE === "1") await exerciseFinance(page);
  if (process.env.GYMOS_TEST_ANALYTICS === "1") await exerciseAnalytics(page);
  if (process.env.GYMOS_TEST_TEAM === "1") await exerciseTeam(page);
  if (process.env.GYMOS_TEST_MEMBERS === "1") await exerciseMembers(page);
  if (process.env.GYMOS_TEST_PLATFORM === "1") await exercisePlatform(page);
  await page.getByText("Log out").click();
});
