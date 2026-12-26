import process from "node:process";
const live = process.env.GYMOS_LOCAL_AUTH === "1";
import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const port = live ? 5173 : Number(process.env.GYMOS_FIXTURE_PORT ?? 5174);
const baseURL = "http://127.0.0.1:" + port;
export default defineConfig({
  testMatch: live ? "**/stack.spec.ts" : "**/{frontend,auth}.spec.ts",
  testDir: "tests",
  workers: 1,
  expect: { timeout: live ? 30000 : 5000 },
  use: {
    baseURL,
    channel: existsSync(
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    )
      ? "msedge"
      : undefined,
  },
  webServer: {
    reuseExistingServer: live && process.env.GYMOS_REUSE_LOCAL === "1",
    env: live
      ? { VITE_SUPABASE_URL: "http://127.0.0.1:54321" }
      : {
          VITE_SUPABASE_URL: "http://127.0.0.1:54329",
          VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_browser_fixture",
        },
    command:
      "npm run dev -- --host 127.0.0.1 --strictPort --port " +
      port +
      (live ? " --bypass-lock" : " --mode fixture --bypass-lock"),
    url: baseURL,
    timeout: 60000,
  },
});
