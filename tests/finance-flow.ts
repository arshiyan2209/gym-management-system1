import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
export async function exerciseFinance(page: Page) {
  const auth = page.waitForRequest(
    (r) => r.url().endsWith("/rpc/gymos_finance") && r.method() === "POST",
  );
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const amount = async (value: string) =>
    page.getByLabel("Amount (").fill(value);
  const submit = async () => {
    await click("Confirm entry");
    await expect(page.getByText("Entry recorded.")).toBeVisible();
  };
  await page.getByText("Invoices and payments").click();
  await click("Record payment");
  await amount("500");
  await page.getByLabel("Payment method").selectOption("upi");
  await page.getByLabel("Transaction reference").fill("UPI-test123");
  await submit();
  const download = async (label: string) => {
    const promise = page.waitForEvent("download");
    await click(label);
    return readFile(await (await promise).path());
  };
  const pdf = await download("Download receipt");
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.length).toBeGreaterThan(15000);
  await click("Record refund");
  await amount("50");
  await page.getByLabel("Reason").fill("Partial refund");
  await submit();
  await expect(page.getByText("Net collected INR 450.00")).toBeVisible();
  await page.getByText("Branch workspace").click();
  await page.getByRole("link", { name: "Finance", exact: true }).click();
  await click("Expenses");
  await click("Add expense");
  await page.getByLabel("Category").fill("Supplies");
  await page.getByLabel("Description").fill("Paper");
  await amount("120");
  await submit();
  await click("Reports");
  await expect(page.getByText("INR 330.00", { exact: true })).toBeVisible();
  const csv = await download("Export CSV");
  expect(csv.toString()).toContain("UPI-test123");
  expect(csv.toString()).toContain("Paper");
  // Send simultaneous retries against the same disposable local invoice.
  const req = await auth;
  expect(new URL(req.url()).hostname).toBe("127.0.0.1");
  const { authorization, apikey } = req.headers();
  const send = async (p_data: Record<string, unknown>) =>
    page.request.post(req.url(), {
      headers: { authorization, apikey },
      data: { ...req.postDataJSON(), p_data },
    });
  const bills = (await (await send({ action: "read" })).json()).bills;
  const payload = {
    action: "pay",
    amount: "100",
    version: bills[0].version,
    target: bills[0].id,
    key: crypto.randomUUID(),
    method: "other",
  };
  const [first, second] = await Promise.all([send(payload), send(payload)]);
  expect(first.ok()).toBe(true);
  expect(second.ok()).toBe(true);
  expect(await first.json()).toEqual(await second.json());
  expect((await (await send({ action: "read" })).json()).payments).toHaveLength(
    2,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
