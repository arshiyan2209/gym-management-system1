import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
export async function exerciseMembers(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  const heading = (name: string) => expect(page.locator("h1")).toHaveText(name);
  const fits = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  const register = async (name: string) => {
    await link("Add member").click();
    await page.getByLabel("Full name").fill(name);
    await page.getByLabel("Phone number").fill("9876543210");
    await page.getByLabel("Private notes").fill("Internal only");
    await page.getByLabel("WhatsApp").check();
    await button("Register member").click();
  };
  let bearer = "";
  page.on("request", (r) => {
    if (r.url().endsWith("/rpc/gymos_directory"))
      bearer = r.headers().authorization;
  });
  await link("Members").click();
  await heading("Members");
  await register("Mira Shah");
  await heading("Mira Shah");
  const profile = page.url();
  const [, g, , b, , id] = new URL(profile).pathname.slice(1).split("/");
  const path = "http://127.0.0.1:8787/" + [g, b, id].join("/");
  const origin = "http://127.0.0.1:5173";
  const headers = { origin, authorization: bearer, "X-Member-Version": "1" };
  const http = page.request;
  expect((await http.get(path, { headers: { origin } })).status()).toBe(401);
  expect(
    (await http.get(path.replace(g, randomUUID()), { headers })).status(),
  ).toBe(403);
  expect(
    (
      await http.put(path, {
        headers: { ...headers, "Content-Type": "image/jpeg" },
        data: Buffer.from([255, 216, 0, 255, 217]),
      })
    ).status(),
  ).toBe(415);
  const file = page.locator("input[type=file]");
  const image = await page.locator("h1").screenshot();
  await file.setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: image,
  });
  await expect(page.locator(".photo img")).toBeVisible({ timeout: 15000 });
  const original = await (await http.get(path, { headers })).body();
  await file.setInputFiles({
    name: "new.png",
    mimeType: "image/png",
    buffer: await page.locator("header").first().screenshot(),
  });
  await expect
    .poll(
      async () =>
        !(await (await http.get(path, { headers })).body()).equals(original),
    )
    .toBe(true);
  await button("Delete photo").click();
  await button("Confirm").click();
  await expect(page.locator(".photo img")).toHaveCount(0);
  expect((await http.get(path, { headers })).status()).toBe(404);
  await link("Edit member").click();
  await page.getByLabel("Full name").fill("Mira Test");
  await button("Save member").click();
  await heading("Mira Test");
  await button("Archive").click();
  await button("Confirm").click();
  await button("Restore").click();
  await button("Confirm").click();
  await expect(button("Archive")).toBeVisible();
  await link("Members").click();
  await register("Family member");
  await button("Confirm shared contact").click();
  await heading("Family member");
  await link("Members").click();
  await link("Import CSV").click();
  const upload = async (text: string) =>
    page.getByLabel("Choose CSV").setInputFiles({
      name: "list.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("name,phone,joined\n" + text),
    });
  await upload("Invalid,12,2025-02-31");
  await expect(button("Import validated members")).toBeDisabled();
  await upload(
    Array.from(
      { length: 11 },
      (_, i) => "Test " + i + ",99999999" + (10 + i) + ",2024-05-01",
    ).join("\n"),
  );
  await button("Import validated members").click();
  await expect(page.getByRole("status")).toContainText("11 members imported");
  await link("Members").click();
  await expect(page.getByText("13 results")).toBeVisible();
  await fits();
  await page.screenshot({ path: "test-results/registry.png" });
  await button("Next page").click();
  await expect(page.locator("tbody tr")).toHaveCount(3);
  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await fits();
  }
  await button("Filters").click();
  await page.getByLabel("Joined from").fill("2024-05-01");
  await page.getByLabel("Joined through").fill("2024-05-01");
  await button("Search").click();
  await expect(page.getByText("11 results")).toBeVisible();
  await link("Clear").click();
  await expect(page.getByText("13 results")).toBeVisible();
  await page.getByLabel("Search members").fill("Mira");
  await button("Search").click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await fits();
  await page.screenshot({
    path: "test-results/registry-mobile.png",
    fullPage: true,
  });
  const download = page.waitForEvent("download");
  await button("Export CSV").click();
  const csv = await (await download).createReadStream();
  let output = "";
  for await (const chunk of csv) output += chunk.toString();
  expect(output).toContain("Mira Test");
  expect(output).not.toContain("Internal only");
  await link("Mira Test").click();
  await heading("Mira Test");
  await fits();
}
