import { URL } from "node:url";
import { loadEnv } from "vite";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import process from "node:process";
import console from "node:console";
import assert from "node:assert/strict";
const config = loadEnv("production", process.cwd());
const release = process.argv.includes("--release");
const allowed = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_MEMBER_PHOTO_URL",
];
for (const key of Object.keys(config))
  assert(allowed.includes(key), "Unreviewed public environment variable");
function origin(raw) {
  const url = new URL(raw);
  assert.equal(
    url.origin,
    raw,
    "Use a bare origin without path, query or credentials",
  );
  assert.equal(url.protocol, "https:", "Release endpoints require HTTPS");
  assert(
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    "Release endpoints cannot use localhost",
  );
  return url.origin;
}
let endpoints = [];
if (release) {
  assert(
    /^sb_publishable_[\w-]{20,}$/.test(config.VITE_SUPABASE_PUBLISHABLE_KEY),
    "Configure a public Supabase key",
  );
  endpoints = [
    origin(config.VITE_SUPABASE_URL),
    origin(config.VITE_MEMBER_PHOTO_URL),
  ];
  assert.notEqual(endpoints[0], endpoints[1]);
}
const policy = [
  "default-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "form-action 'self'",
  ["connect-src 'self'", ...endpoints].join(" "),
].join("; ");
const headers = `/*
  Content-Security-Policy: ${policy}
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()
  Strict-Transport-Security: max-age=86400
  Cache-Control: no-cache
`;
for (const file of [
  "index.html",
  "sw.js",
  "app.webmanifest",
  "offline.html",
  "gym-192.png",
  "gym-512.png",
])
  assert(readFileSync("dist/" + file).length);
let bytes = 0,
  compressed = 0,
  count = 0;
for (const name of readdirSync("dist/assets")) {
  assert(!name.endsWith(".map"), "Unexpected source map");
  if (!name.endsWith(".js")) continue;
  const file = readFileSync("dist/assets/" + name);
  const js = file.toString();
  assert(
    !/sb_secret_[A-Za-z0-9_-]+|-----BEGIN (?:RSA |EC )?PRIVATE KEY|eyJ[\w-]{20,}\.[\w-]{20,}\.[\w-]{15,}/.test(
      js,
    ),
    "Potential sensitive value in build",
  );
  if (release)
    assert(
      !/http:\/\/(localhost|127\.0\.0\.1):(54321|8787)/.test(js),
      "Local endpoint in release",
    );
  bytes += file.length;
  compressed += gzipSync(file).length;
  count++;
}
assert(count > 0);
writeFileSync("dist/_headers", headers);
console.log(
  "Verified Pages files, JS chunks/bytes/gzip",
  count,
  bytes,
  compressed,
  release ? "release configuration" : "offline CI configuration only",
);
