import type { Plugin } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
export function offlineAssets(): Plugin {
  return {
    name: "gymos-public-assets",
    apply: "build",
    writeBundle(options, bundle) {
      const assets = Object.keys(bundle)
        .filter((k) => /^assets\/[\w.-]+\.(js|css|woff2)$/.test(k))
        .sort()
        .map((k) => "/" + k);
      const dir = options.dir ?? "dist";
      const hash = createHash("sha256").update(JSON.stringify(assets));
      for (const file of [
        "offline.html",
        "gym-192.png",
        "gym-512.png",
        "mark.svg",
        "sw.js",
      ])
        hash.update(readFileSync("public/" + file));
      const source = readFileSync("public/sw.js", "utf8")
        .replace('["__ASSETS__"]', JSON.stringify(assets))
        .replace(
          "gymos-static-v1",
          "gymos-static-" + hash.digest("hex").slice(0, 16),
        );
      writeFileSync(join(dir, "sw.js"), source);
    },
  };
}
