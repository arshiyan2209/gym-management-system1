/* global self, caches, URL, fetch, Response */
const buildAssets = ["__ASSETS__"];
const cacheName = "gymos-static-v1";
const files = ["/offline.html", "/gym-192.png", "/gym-512.png", "/mark.svg"];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(files))),
);
self.addEventListener("message", (e) => {
  if (e.data === "apply-update") e.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("gymos-static-") && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const r = e.request,
    u = new URL(r.url);
  if (
    r.method !== "GET" ||
    u.origin !== self.location.origin ||
    r.headers.has("authorization")
  )
    return;
  if (r.mode === "navigate") {
    e.respondWith(
      fetch(r).catch(
        async () =>
          (await caches.match("/offline.html", { cacheName })) ||
          Response.error(),
      ),
    );
    return;
  }
  if (
    u.search ||
    (!files.includes(u.pathname) && !buildAssets.includes(u.pathname))
  )
    return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(r);
      if (hit) return hit;
      const res = await fetch(r, { credentials: "omit" });
      if (
        res.status === 200 &&
        !res.redirected &&
        /^(text\/css|(?:text|application)\/javascript|font\/woff2)\b/.test(
          res.headers.get("Content-Type") || "",
        ) &&
        !/private|no-store/i.test(res.headers.get("cache-control") || "")
      ) {
        await cache.put(r, res.clone()).catch(() => {});
      }
      return res;
    })(),
  );
});
