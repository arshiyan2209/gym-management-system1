import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
export async function exerciseQR(page: Page) {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const profile = page.url();
  const scan = profile.replace(/\/members\/[^/]+$/, "/attendance/scan");
  const code = (
    await page
      .locator(".member-person small")
      .filter({ hasText: /^M-/ })
      .innerText()
  ).split(" ")[0];
  await click("Generate QR card");
  const card = page.getByAltText("GymOS member QR card");
  await expect(card).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download card" }).click();
  const png = await readFile(await (await download).path());
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  await page.emulateMedia({ media: "print" });
  await expect(card).toBeVisible();
  await expect(page.locator("h1")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.goto(scan);
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        throw new DOMException("Denied", "NotAllowedError");
      },
    });
  });
  await click("Start camera");
  await expect(page.getByRole("alert")).toContainText("Camera unavailable");
  const manual = async () => {
    await page.getByLabel("Manual member ID").fill(code);
    await click("Find member");
  };
  await manual();
  await click("Cancel");
  const fakeCamera = async () => {
    await page.evaluate(
      async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 720;
        canvas.height = 880;
        const ctx = canvas.getContext("2d")!;
        Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
          configurable: true,
          value: async () => {
            let frame = 0;
            const stream = canvas.captureStream(12);
            const timer = setInterval(() => {
              if (!stream.active) clearInterval(timer);
              else {
                const scale = [1, 0.75, 0.5][Math.floor(frame++ / 12) % 3];
                ctx.fillStyle = "white";
                ctx.fillRect(0, 0, 720, 880);
                ctx.drawImage(
                  img,
                  360 * (1 - scale),
                  440 * (1 - scale),
                  720 * scale,
                  880 * scale,
                );
              }
            }, 80);
            return stream;
          },
        });
      },
      "data:image/png;base64," + png.toString("base64"),
    );
    await click("Start camera");
  };
  await fakeCamera();
  await click("Confirm check-in");
  await expect(
    page.getByText("Check-in recorded.", { exact: false }),
  ).toBeVisible();
  await manual();
  await expect(
    page.getByText("Already checked in today.", { exact: false }),
  ).toBeVisible();
  await page.goto(profile);
  await click("Revoke card");
  await click("Confirm");
  await expect(page.getByText("Card revoked.")).toBeVisible();
  await page.goto(scan);
  await fakeCamera();
  await expect(
    page.getByText("Unknown, expired or revoked credential for this branch."),
  ).toBeVisible({ timeout: 12000 });
  await click("Scan history");
  await expect(
    page.getByText("QR · Check-in recorded", { exact: false }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
