import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { modules } from "../src/app/modules";
async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBe(0);
}
for (const width of [360, 390, 768, 1024, 1440])
  test("layout " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page.locator(".recharts-area-curve")).toBeVisible();
    await fits(page);
    await page.screenshot({
      path: "test-results/home-" + width + ".png",
      fullPage: false,
    });
    await page.getByText("View demo", { exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Overview", level: 1 }),
    ).toBeVisible();
    await page.screenshot({ path: "test-results/overview-" + width + ".png" });
    await page.getByLabel("Trend metric").selectOption("Revenue");
    await expect(page.getByText("Revenue trends")).toBeVisible();
    await page.locator("summary").click();
    await fits(page);
    await page.screenshot({
      path: "test-results/dash-" + width + ".png",
      fullPage: false,
    });
    if (width < 1001) {
      await page.getByLabel("Open navigation").click();
      await page
        .getByRole("dialog")
        .getByText("Members", { exact: true })
        .click();
    } else {
      await page.getByLabel("Toggle sidebar").click();
      await page.getByRole("link", { name: "Members", exact: true }).click();
    }
    await expect(
      page.getByRole("heading", { name: "Members", exact: true }),
    ).toBeVisible();
    await fits(page);
    if (width >= 1001)
      await expect(page.getByLabel("Toggle sidebar")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    await page.goto("/register");
    await page.getByRole("button", { name: /Create account/ }).click();
    await expect(page.getByRole("alert")).toHaveCount(3);
    await fits(page);
    expect(errors).toEqual([]);
  });
test("landing links and mobile menu", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByLabel("Navigation", { exact: true }).click();
  await page.getByRole("menuitem", { name: "FAQ" }).click();
  await expect(page.locator("#faq")).toBeInViewport();
  await page.locator("#faq summary").first().click();
  await expect(page.locator("#faq details").first()).toHaveAttribute(
    "open",
    "",
  );
});
test("routes", async ({ page }) => {
  test.setTimeout(120000);
  for (const path of [
    ...modules.map((m) => "demo/" + m[0]),
    "g/gym/b/branch/dashboard",
    "g/gym/settings",
    "auth/login",
    "login",
    "register",
    "reset-password",
    "forgot-password",
    "onboard",
    "invite",
  ]) {
    await page.goto("/" + path.replace(":id", "demo"));
    await expect(page.locator("h1")).toBeVisible();
    await fits(page);
  }
});
test("keyboard and login failure", async ({ page }) => {
  await page.route("**/auth/v1/token**", (route) =>
    route.fulfill({
      status: 400,
      json: {
        code: 400,
        error_code: "invalid_credentials",
        msg: "Invalid credentials",
      },
    }),
  );
  await page.goto("/login");
  await page.getByLabel("Email address").fill("example@example.com");
  await page.locator("#password").fill("sample-pass");
  await page.getByLabel("Show password").click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await page.keyboard.press("Tab");
  await page.getByRole("button", { name: /Log in/ }).click();
  await expect(page.getByRole("alert")).toContainText("Check your email");
  await page.goto("/");
  await page.getByText("View demo").click();
  await page.getByLabel("Profile menu").focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Exit demo" }).click();
  await expect(page.locator(".hero")).toBeVisible();
});
for (const path of ["/", "/demo/dashboard", "/login", "/demo/members"])
  test("accessibility " + path, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    if (path === "/" || path === "/demo/dashboard")
      await expect(page.locator(".recharts-area-curve")).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
      [],
    );
  });
