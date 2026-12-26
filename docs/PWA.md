# Installing GymOS

Run npm.cmd run build and npm.cmd run preview. Open the localhost preview in a supported browser. Use Install GymOS when offered or the browser install command. On iOS use Safari Share and Add to Home Screen. Production requires HTTPS. Serve the generated dist directory with /sw.js and /app.webmanifest at root and SPA fallback for /dashboard. Revalidate the worker on each request. Keep previous hashed assets available during rollout.

The offline page only explains reconnection. All operations require internet. Confirm the result of interrupted submissions before retrying. Save work before accepting a waiting update. Registration is production-only. scripts/offline-assets.ts fingerprints shell files and embeds the exact build asset list. Cache Storage holds only icons, a public offline page and build JS, CSS and fonts. Navigations use network and generic fallback. No API caching, mutation queue or background sync.

After building run node scripts/pwa.mjs. It uses temporary Chromium storage and Vite preview on 5213, checks eligibility, icon sizes and cache paths and simulates connection loss and recovery. Regenerate icons with node scripts/icons.mjs after changing public/mark.svg. Verify device installation and standalone launch manually before rollout.
