import { z } from "zod";
import { call, type Gym } from "../auth/client";
export const defaults = {
  welcome: "Welcome to {gym}, {member}! We are glad you joined us.",
  payment:
    "Hi {member}, {gym} recorded your payment of {amount} on {paymentDate}. Thank you.",
  due: "Hi {member}, your {gym} membership payment of {amount} is due on {dueDate}. Please contact the front desk if you have questions.",
  overdue:
    "Hi {member}, our records at {gym} show {amount} outstanding since {dueDate}. Please let us know if you have already paid.",
  renew:
    "Hi {member}, your membership at {gym} expires on {expiry}. Would you like to renew?",
  expired:
    "Hi {member}, your membership at {gym} expired on {expiry}. Let us know if you would like to rejoin.",
  inactive:
    "Hi {member}, we miss seeing you at {gym}. Can we help you plan your next visit?",
  thaw: "Hi {member}, your planned return to {gym} is {resumeDate}. Please confirm your plans with the front desk.",
};
export type Kind = keyof typeof defaults;
export const labels: Record<Kind, string> = {
  welcome: "Welcome",
  payment: "Payment acknowledgement",
  due: "Payment due",
  overdue: "Overdue payment",
  renew: "Upcoming renewal",
  expired: "Membership expiry",
  inactive: "Inactivity",
  thaw: "Freeze ending",
};
export const kinds = Object.keys(defaults) as [Kind, ...Kind[]];
export function render(body: string, vars: Record<string, string>) {
  return body.replace(/\{([A-Za-z]+)\}/g, (_, key: string) => {
    if (!Object.hasOwn(vars, key)) throw Error("Missing variable");
    return vars[key];
  });
}
export const statuses = {
  draft: "Draft",
  approved: "Approved",
  opened: "WhatsApp opened",
  sent: "Manually confirmed sent",
  cancelled: "Cancelled",
  reserved: "Opening requested",
};
const s = z.string();
const kind = z.enum(kinds);
const state = z.enum(["draft", "approved", "opened", "sent", "cancelled"]);
export const entry = z.object({ id: z.uuid(), version: z.number(), state });
export type Entry = z.infer<typeof entry>;
const log = entry.extend({
  kind,
  code: s,
  updated_at: s,
  history: z.array(
    z.object({ at: s, state: z.union([state, z.literal("reserved")]) }),
  ),
});
export const overview = z.object({
  templates: z.record(s, s),
  items: z.array(log),
});
export const preview = z.object({
  kind,
  context: s,
  vars: z.record(s, s),
  phone: s,
  template: s.nullable(),
});
export const errors: Record<string, string> = {
  consent:
    "A valid international phone number and current WhatsApp opt-in are required. Review the member profile.",
  pending:
    "There is already a draft or open message. Review it in communication history first.",
  cooldown:
    "Opening paused by the 24-hour contact limit. Check communication history.",
  stale:
    "The record or approval changed. Check the payment, consent and reminder status before starting again.",
};
export async function request(gym: Gym, p_data: Record<string, unknown>) {
  const response = await call("gymos_messages", {
    p_gym: gym.gymId,
    p_branch: gym.branchId,
    p_data,
  });
  if (response && typeof response === "object" && "error" in response)
    throw new MessageError(
      errors[String(response.error)] ?? "Review the current record.",
    );
  return response;
}
export class MessageError extends Error {}
export const failure = (e: unknown) =>
  e instanceof MessageError
    ? e.message
    : "Request unconfirmed. Check history and reload before trying again.";
