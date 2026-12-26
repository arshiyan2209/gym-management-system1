import { call, message, type Gym } from "../auth/client";
import { directory } from "./model";
const scope = (g: Gym) => ({ p_gym: g.gymId, p_branch: g.branchId });
export const list = async (g: Gym, filter: Record<string, unknown>) =>
  directory.parse(
    await call("gymos_directory", { ...scope(g), p_filter: filter }),
  );
export const write = (g: Gym, action: string, data: unknown[]) =>
  call("gymos_members_write", { ...scope(g), p_action: action, p_data: data });
export const manage = (g: Gym) => ["owner", "manager"].includes(g.role);
export const complete = (g: Gym) => manage(g) || g.role === "receptionist";
export const base = (g: Gym) =>
  "/g/" + g.gymId + "/b/" + g.branchId + "/members";
export const duplicate = (e: unknown) =>
  !!e && typeof e === "object" && "code" in e && e.code === "P0401";
export function failure(e: unknown) {
  if (e && typeof e === "object" && "code" in e && e.code === "P0429")
    return "Too many changes. Wait one minute and try again.";
  if (duplicate(e))
    return "A phone or email is already registered in this branch. Review the contact and try again.";
  if (e && typeof e === "object" && "code" in e && e.code === "23514")
    return "Check the dates and contact details. No member changes were saved.";
  return message(e);
}
