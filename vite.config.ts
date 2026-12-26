import { offlineAssets } from "./scripts/offline-assets.ts";
import { readPublicConfig } from "./src/app/config.ts";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
export default defineConfig(({ mode }) => {
  readPublicConfig(
    loadEnv(mode, fileURLToPath(new URL("./", import.meta.url))),
  );
  return {
    cacheDir: mode === "fixture" ? "node_modules/.vite-fixture" : undefined,
    plugins: [react(), tailwindcss(), offlineAssets()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    test: { include: ["src/**/*.test.ts"] },
  };
});
