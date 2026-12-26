import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
const uid = randomUUID(),
  gymId = randomUUID(),
  branchId = randomUUID();
const owner = {
  gymId,
  branchId,
  gym: "Metro Fitness",
  branch: "Central",
  timezone: "Asia/Kolkata",
  currency: "INR",
  phone: "+919999999999",
  address: "Main road",
  role: "owner",
  version: 1,
};
const second = {
  ...owner,
  gymId: randomUUID(),
  branchId: randomUUID(),
  gym: "Studio B",
  role: "trainer",
};
const email = "owner@example.test",
  password = "Test-only-pass-42";
async function fixture(page: Page, contexts: (typeof owner)[] = []) {
  const user = {
    id: uid,
    email,
    user_metadata: { display_name: "Asha" },
    app_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
  };
  const state = {
    userId: uid,
    contexts,
    profile: { name: "Asha", phone: owner.phone, version: 1 },
    expired: false,
  };
  const seen: string[] = [];
  await page.route("http://127.0.0.1:54329/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/").at(-1)!;
    const body = request.postDataJSON();
    seen.push(request.method() + " " + path);
    if (path === "user" && state.expired)
      return route.fulfill({
        status: 401,
        json: { error_code: "session_not_found", msg: "Expired" },
      });
    const session = {
      access_token: "test.token.only",
      refresh_token: "test-refresh",
      expires_in: 3600,
      token_type: "bearer",
      user,
    };
    if (path === "gymos_create_gym") {
      expect(body.p_gym).toBe(owner.gym);
      expect(body.role).toBeUndefined();
      state.contexts.push(owner);
    }
    if (path === "gymos_profile") state.profile.name = body.p_name;
    if (path === "gymos_settings") state.contexts[0].gym = body.p_name;
    if (path === "logout") return route.fulfill({ status: 204 });
    await route.fulfill({
      json:
        path === "gymos_contexts"
          ? { ...state, profile: state.contexts.length ? state.profile : null }
          : path === "token"
            ? session
            : path === "signup" || path === "user"
              ? user
              : path.startsWith("gymos_")
                ? gymId
                : {},
    });
  });
  return { state, seen };
}
async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}
test("unauthenticated workspace deep links require login", async ({ page }) => {
  await page.goto("/g/" + gymId + "/b/" + branchId + "/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
test("SDK registration, verification, owner setup, reload, settings, profile and logout", async ({
  page,
}) => {
  const { seen } = await fixture(page);
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Asha");
  await page.getByLabel("Email address").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText("confirmation");
  await page.goto("/auth/callback?code=fixture");
  await expect(page).toHaveURL(/\/onboard$/);
  await page.getByLabel("Personal phone").fill(owner.phone);
  await page.getByLabel("Gym name").fill(owner.gym);
  await page.getByLabel("Gym contact").fill(owner.phone);
  await page.getByLabel("Gym address").fill(owner.address);
  await page.getByRole("button", { name: "Create gym" }).click();
  await expect(page.locator("h1")).toHaveText(owner.gym);
  await page.reload();
  await expect(page.locator("h1")).toHaveText(owner.gym);
  await page.getByText("Gym settings").click();
  await page.getByLabel("Gym name").fill("Updated");
  await page.getByText("Save changes").click();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await page.getByText("Profile", { exact: true }).click();
  await page.getByLabel("Full name").fill("Updated name");
  await page.getByText("Save changes").click();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await page.getByText("Log out").click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  expect(seen).toContain("POST logout");
});
test("login, role aware selection, forged routes, expired session", async ({
  page,
}) => {
  const { state } = await fixture(page, [owner, second]);
  await login(page);
  await page.getByText(second.gym).click();
  await expect(page.getByText("Gym settings")).toHaveCount(0);
  await page.goto("/g/" + second.gymId + "/settings");
  await expect(page.getByText("Access unavailable")).toBeVisible();
  await page.goto("/g/" + gymId + "/b/" + second.branchId + "/dashboard");
  await expect(page.getByText("Access unavailable")).toBeVisible();
  state.expired = true;
  await page.goto("/dashboard");
  await expect(page.locator("h1")).toHaveText(
    /Session unavailable|Welcome back/,
  );
});
test("password recovery requires a PKCE exchange and ends the session", async ({
  page,
}) => {
  const { seen } = await fixture(page);
  await page.goto("/reset-password");
  await expect(page.getByRole("alert")).toContainText("expired");
  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill(email);
  await page.getByText("Request reset link").click();
  await expect(page.getByRole("status")).toContainText("reset email");
  await page.goto("/auth/callback?code=recovery");
  await page.locator("#password").fill(password);
  await page.locator("#confirm").fill(password);
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByRole("status")).toContainText("Password updated");
  expect(seen).toEqual(
    expect.arrayContaining([
      "POST recover",
      "POST token",
      "PUT user",
      "POST logout",
    ]),
  );
});

test("platform requires sign-in", async ({ page }) => {
  await page.goto("/platform");
  await expect(page).toHaveURL(/\/login$/);
});
test("platform controls submit only manual payment details", async ({
  page,
}) => {
  await fixture(page, [owner]);
  const plan = {
    id: randomUUID(),
    name: "Premium",
    members: 1000,
    staff: 20,
    branches: 10,
    price_minor: 99900,
    qr: true,
    reminders: true,
    analytics: true,
    trial_days: 14,
    version: 1,
  };
  const stats = { members: 23, branches: 1, sent: 0, opened: 0 };
  const account = {
    ...stats,
    id: gymId,
    name: "Sample gym",
    staff: 1,
    suspended: false,
    plan,
    status: "active",
    today: "2026-12-25",
    subscription: {
      starts: "2026-12-01",
      ends: "2027-01-01",
      state: "active",
      price_minor: 99900,
      version: 1,
    },
    payments: [],
    cases: [],
  };
  const overview = {
    ...stats,
    total: 1,
    active: 1,
    onboarded: 1,
    pending: 0,
    dbBytes: "1000",
    connections: 2,
    maxConnections: 50,
    events: [],
    plans: [plan],
    gyms: [
      {
        id: gymId,
        name: account.name,
        suspended: false,
        created_at: "2026-12-01",
        status: "active",
        ends: "2027-01-01",
        tickets: 0,
        plan: plan.name,
      },
    ],
  };
  let payment: Record<string, unknown> | undefined;
  await page.route("**/rpc/gymos_platform", async (route) => {
    const data = route.request().postDataJSON().p_data;
    if (data.action === "payment") payment = data;
    await route.fulfill({
      json:
        data.action === "overview"
          ? overview
          : data.action === "inspect"
            ? account
            : { admin: true },
    });
  });
  await login(page);
  await page.getByRole("link", { name: "Super Admin" }).click();
  await page.getByText(/Sample gym/).click();
  await page.getByText("Record manual subscription payment").click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect
    .poll(() => payment)
    .toEqual({
      action: "payment",
      gym: gymId,
      amount_minor: 99900,
      paid_on: "2026-12-25",
      method: "cash",
      key: expect.any(String),
    });
});
