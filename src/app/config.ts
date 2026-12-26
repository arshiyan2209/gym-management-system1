export function readPublicConfig(env: Record<string, unknown>) {
  const url = env.VITE_SUPABASE_URL || undefined;
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || undefined;
  if (
    url !== undefined &&
    (typeof url !== "string" ||
      !URL.canParse(url) ||
      !(
        new URL(url).protocol === "https:" ||
        (new URL(url).protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(new URL(url).hostname))
      ))
  )
    throw new Error("Invalid public Supabase URL");
  if (
    publishableKey !== undefined &&
    (typeof publishableKey !== "string" ||
      !publishableKey.startsWith("sb_publishable_"))
  )
    throw new Error("Invalid publishable key");
  return { url, publishableKey };
}
