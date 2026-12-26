import { expect, type Page } from "@playwright/test";
export async function exerciseCommunication(page: Page) {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).click();
  const profile = page.url();
  await link("Welcome message");
  await expect(page.getByLabel("Message preview")).toHaveValue(
    /Welcome to Local test gym, Plan Test/,
  );
  const text = "Updated ₹50 & 25%?\nनमस्ते";
  await page.getByLabel("Message preview").fill(text);
  await click("Save draft");
  await click("Approve message");
  await page.evaluate(() => {
    window.open = () => null;
  });
  await click("Open WhatsApp");
  await expect(page.getByRole("alert")).toContainText("Pop-up blocked");
  await page.evaluate(() => {
    Object.defineProperty(window, "open", {
      configurable: true,
      value: () => ({
        document: document.implementation.createHTMLDocument("mock"),
        location: {
          replace: (url: string) => {
            document.documentElement.dataset.destination = url;
          },
        },
      }),
    });
  });
  await click("Open WhatsApp");
  await expect(
    page.getByText("WhatsApp opened", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.dataset.destination),
  ).toEqual("https://wa.me/919876543211?text=" + encodeURIComponent(text));
  await click("I pressed Send");
  await click("Confirm");
  await expect(
    page.getByText("Manually confirmed sent", { exact: true }),
  ).toBeVisible();
  await link("Communication history");
  await click("Templates");
  await page.getByLabel("Template text").fill("Welcome {member} to {gym}!");
  await click("Save template");
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await page.goto(profile);
  await link("Welcome message");
  await expect(page.getByLabel("Message preview")).toHaveValue(
    "Welcome Plan Test to Local test gym!",
  );
  await page.goto(profile);
  await link("Invoices and payments");
  await page
    .getByRole("button", { name: "Record payment", exact: true })
    .first()
    .click();
  await page.getByLabel("Amount (").fill("71.50");
  await click("Confirm entry");
  await link("Payment acknowledgement");
  await expect(page.getByLabel("Message preview")).toHaveValue(/INR 71.50/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
