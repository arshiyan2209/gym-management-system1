import { loadEnv } from "vite";
import { spawn } from "node:child_process";
import process from "node:process";
const key = loadEnv("development", process.cwd()).VITE_SUPABASE_PUBLISHABLE_KEY;
if (!key?.startsWith("sb_publishable_"))
  throw Error("Configure the local Supabase publishable key in .env.local");
const child = spawn(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "dev",
    "--config",
    "worker/wrangler.toml",
    "--local",
    "--ip",
    "127.0.0.1",
    "--port",
    "8787",
    "--var",
    "APP_ORIGIN:http://127.0.0.1:5173",
    "--var",
    "SUPABASE_URL:http://127.0.0.1:54321",
    "--var",
    "SUPABASE_PUBLISHABLE_KEY:" + key,
  ],
  { stdio: "inherit", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
