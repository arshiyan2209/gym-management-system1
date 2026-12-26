import { z } from "zod";
import { call, type Gym } from "../auth/client";
import { response } from "./contract";
export { results, type Reply, type Credential } from "./contract";
export async function request(gym: Gym, p_data: Record<string, unknown>) {
  return response.parse(
    await call("gymos_qr", {
      p_gym: gym.gymId,
      p_branch: gym.branchId,
      p_data,
    }),
  );
}
const history = z.array(
  z.object({
    id: z.uuid(),
    at: z.string(),
    actor: z.uuid(),
    event: z.string(),
    code: z.string().nullable(),
  }),
);
export const readHistory = async (gym: Gym) =>
  history.parse(
    await call("gymos_scan_history", {
      p_gym: gym.gymId,
      p_branch: gym.branchId,
    }),
  );

export function eventLabel(event: string) {
  const parts = event.split(".");
  const channel = parts[1] === "manual" ? "Manual ID" : "QR";
  const outcome: Record<string, string> = {
    checked: "Check-in recorded",
    duplicate: "Already present",
    ready: "Awaiting confirmation",
    invalid: "Invalid credential",
    ineligible: "Ineligible today",
    locked: "Register locked",
    marked: "Existing mark",
    issued: "Card issued",
    revoked: "Card revoked",
    confirm: "Identity mismatch",
  };
  return channel + " · " + (outcome[parts.at(-1) ?? ""] ?? "Card activity");
}
