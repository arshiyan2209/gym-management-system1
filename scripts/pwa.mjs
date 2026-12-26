/* global navigator, fetch, caches */
import { chromium } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { preview } from "vite";
import assert from "node:assert/strict";
import console from "node:console";
const edge = existsSync(
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
);
const browser = await chromium.launchPersistentContext("", {
  viewport: { width: 375, height: 800 },
  channel: edge ? "msedge" : undefined,
});
let server;
try {
  const context = browser;
  const page = await context.newPage();
  const headers = existsSync("dist/_headers")
    ? Object.fromEntries(
        readFileSync("dist/_headers", "utf8")
          .trim()
          .split("\n")
          .slice(1)
          .map((line) => {
            const i = line.indexOf(":");
            return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
          }),
      )
    : {};
  server = await preview({
    preview: { headers, host: "127.0.0.1", port: 5213, strictPort: true },
  });
  const url = "http://127.0.0.1:5213";
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  const cdp = await context.newCDPSession(page);
  const manifest = await cdp.send("Page.getAppManifest");
  assert.equal(manifest.errors.length, 0);
  assert.equal(JSON.parse(manifest.data).display, "standalone");
  for (const size of [192, 512]) {
    const data = readFileSync("dist/gym-" + size + ".png");
    assert.equal(data.readUInt32BE(16), size);
    assert.equal(data.readUInt32BE(20), size);
  }
  const checks = await cdp.send("Page.getInstallabilityErrors");
  assert.deepEqual(checks.installabilityErrors, []);
  const paths = await page.evaluate(async () => {
    await fetch("/rest/v1/members?private=1");
    await fetch("/finance", { headers: { Authorization: "Bearer synthetic" } });
    await fetch("/attendance", { method: "POST", body: "synthetic" });
    return (
      await Promise.all(
        (await caches.keys()).map(async (k) =>
          (await (await caches.open(k)).keys()).map((r) => r.url),
        ),
      )
    ).flat();
  });
  assert.ok(paths.some((p) => p.includes("/assets/")));
  assert.ok(
    paths.every((p) =>
      /^\/(offline\.html|mark\.svg|gym-\d+\.png|assets\/[\w.-]+\.(js|css|woff2))$/.test(
        p.slice(url.length),
      ),
    ),
  );
  await context.setOffline(true);
  await page.getByText("Offline", { exact: true }).waitFor();
  await page.goto(url + "/dashboard");
  await page.getByText("GymOS is offline").waitFor();
  await context.setOffline(false);
  await page.goto(url);
  console.log(
    "Passed installability, manifest, icons, cache isolation, offline alert, fallback and reconnect",
  );
} finally {
  await browser.close();
  await server?.close();
}
