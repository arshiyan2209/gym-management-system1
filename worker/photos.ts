import type { R2Bucket } from "@cloudflare/workers-types";
import jpeg from "jpeg-js";
type Env = {
  PHOTOS: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  APP_ORIGIN: string;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export default {
  async fetch(request: Request, env: Env) {
    const headers = {
      "Access-Control-Allow-Origin": env.APP_ORIGIN,
      "Access-Control-Allow-Headers":
        "authorization, content-type, x-member-version",
      "Access-Control-Allow-Methods": "GET,PUT,DELETE,OPTIONS",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": "image/jpeg",
      Vary: "Origin",
    };
    const respond = (status: number, body: BodyInit | null = null) =>
      new Response(body, { status, headers });
    if (!env.APP_ORIGIN || request.headers.get("Origin") !== env.APP_ORIGIN)
      return new Response(null, { status: 403 });
    const { method } = request;
    if (method === "OPTIONS") return respond(204);
    if (!["GET", "PUT", "DELETE"].includes(method)) return respond(405);
    const ids = new URL(request.url).pathname.slice(1).split("/");
    if (ids.length !== 3 || !ids.every((i) => uuid.test(i)))
      return respond(400);
    const [g, b, id] = ids;
    const auth = request.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return respond(401);
    const key = ids.join("/") + "/portrait.jpg";
    async function rpc(name: string, params: Record<string, unknown>) {
      return fetch(env.SUPABASE_URL + "/rest/v1/rpc/" + name, {
        method: "POST",
        redirect: "manual",
        headers: {
          apikey: env.SUPABASE_PUBLISHABLE_KEY,
          Authorization: auth!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_gym: g, p_branch: b, ...params }),
      });
    }
    try {
      const check = await rpc("gymos_directory", { p_filter: { id } });
      if (!check.ok) return respond(403);
      const { items } = (await check.json()) as {
        items: { id: string; status: string; version: number }[];
      };
      const row = items[0];
      if (!row || row.id !== id || row.status === "Archived")
        return respond(403);
      if (method === "GET") {
        const photo = await env.PHOTOS.get(key);
        return photo ? respond(200, await photo.arrayBuffer()) : respond(404);
      }
      const version = Number(request.headers.get("X-Member-Version"));
      if (version !== row.version) return respond(409);
      let image: Uint8Array | undefined;
      if (method === "PUT") {
        if (request.headers.get("Content-Type") !== "image/jpeg")
          return respond(415);
        const size = Number(request.headers.get("Content-Length"));
        if (!Number.isInteger(size) || size < 4 || size > 524288)
          return respond(413);
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (
          bytes.length !== size ||
          bytes[0] !== 255 ||
          bytes[1] !== 216 ||
          bytes.at(-2) !== 255 ||
          bytes.at(-1) !== 217
        )
          return respond(415);
        try {
          const raw = jpeg.decode(bytes, {
            useTArray: true,
            maxResolutionInMP: 0.25,
            maxMemoryUsageInMB: 16,
            tolerantDecoding: false,
          });
          if (raw.width > 480 || raw.height > 480 || !raw.width || !raw.height)
            return respond(413);
          image = new Uint8Array(jpeg.encode(raw, 85).data);
        } catch {
          return respond(415);
        }
      }
      const authorized = await rpc("gymos_members_write", {
        p_action: "photo",
        p_data: [{ id, version }],
      });
      if (!authorized.ok || (await authorized.json()) !== id)
        return respond(403);
      if (image)
        await env.PHOTOS.put(key, image, {
          httpMetadata: { contentType: "image/jpeg" },
        });
      else await env.PHOTOS.delete(key);
      return respond(204);
    } catch {
      return respond(503);
    }
  },
};
