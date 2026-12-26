import { createClient } from "@supabase/supabase-js";
import { readPublicConfig } from "@/app/config";
import type { Database } from "@/shared/database.types";
import { contextSchema, type Gym } from "../../shared/identity";
export { contextSchema, type Gym, type Identity } from "../../shared/identity";
const { url, publishableKey } = readPublicConfig(import.meta.env);
export const client =
  url && publishableKey
    ? createClient(url, publishableKey, {
        auth: {
          flowType: "pkce",
          detectSessionInUrl: false,
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;
type Methods = Database["public"]["Functions"];
export async function call<N extends keyof Methods>(
  name: N,
  args: Methods[N]["Args"],
) {
  if (!client) throw Error("Missing configuration");
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data as Methods[N]["Returns"];
}
export async function current() {
  if (!client) return null;
  const {
    data: { session },
    error,
  } = await client.auth.getSession();
  if (error) throw error;
  if (!session) return null;
  const response = await client.auth.getUser();
  if (response.error) throw response.error;
  const identity = contextSchema.parse(await call("gymos_contexts", {}));
  if (response.data.user.id !== identity.userId) throw Error("Session changed");
  return {
    ...identity,
    email: response.data.user.email,
    name: String(response.data.user.user_metadata?.display_name ?? ""),
  };
}
export async function logout() {
  if (!client) return;
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw error;
}
export const home = (c: Gym) =>
  "/g/" +
  c.gymId +
  "/b/" +
  c.branchId +
  "/" +
  (["owner", "manager"].includes(c.role) ? "dashboard" : "workspace");
export function message(error: unknown) {
  const code =
    typeof error === "object" && error && "code" in error ? error.code : "";
  switch (code) {
    case "P0414":
      return "Plan limit reached. Contact the gym owner to review the subscription.";
    case "42501":
      return "Access expired or unavailable. Sign in again.";
    case "40001":
      return "Details changed. Reload before editing again.";
    case "23503":
      return "Existing plans or payments prevent this currency change.";
    case "23514":
      return "Check the phone numbers, address and timezone.";
    case "P0001":
      return "Too many new gyms. Try again in an hour.";
    case "email_not_confirmed":
      return "Check your email and confirm your account before signing in.";
    case "invalid_credentials":
      return "Check your email and password and try again.";
    case "weak_password":
      return "Choose a stronger password and try again.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Please wait before trying again.";
    default:
      return "Could not complete this request. Check your connection and try again.";
  }
}
