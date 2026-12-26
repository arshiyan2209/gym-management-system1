// Server-only boundary for a future Meta webhook. Never decode before verification.
export async function verifyMetaPayload(
  secret: string,
  header: string | null,
  raw: Uint8Array<ArrayBuffer>,
) {
  if (!secret || !header || !/^sha256=[a-f0-9]{64}$/i.test(header))
    return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signature = Uint8Array.from(header.slice(7).match(/../g)!, (pair) =>
    parseInt(pair, 16),
  );
  return crypto.subtle.verify("HMAC", key, signature, raw);
}
