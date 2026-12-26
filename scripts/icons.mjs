import { chromium } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
const browser = await chromium.launch({
  channel: existsSync(
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  )
    ? "msedge"
    : undefined,
});
try {
  const page = await browser.newPage();
  for (const size of [192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      "<style>body{margin:0;background:#00875d}svg{display:block;width:86%;margin:7% auto}</style>" +
        readFileSync("public/mark.svg", "utf8"),
    );
    await page.screenshot({ path: "public/gym-" + size + ".png" });
  }
} finally {
  await browser.close();
}
