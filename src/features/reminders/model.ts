import { z } from "zod";
import { call, type Gym } from "../auth/client";
const s = z.string(),
  n = z.number(),
  bool = z.boolean();
export const labels = {
  renew: "Renewal approaching",
  due: "Payment due today",
  overdue: "Payment overdue",
  expired: "Membership expired",
  absence3: "Consecutive absences · first alert",
  absence7: "Consecutive absences · escalation",
  inactive: "No recorded visits",
  thaw: "Planned freeze end",
};
const kind = z.enum(
  Object.keys(labels) as [keyof typeof labels, ...(keyof typeof labels)[]],
);
const task = z.object({
  id: s,
  member: s,
  kind,
  version: n,
  state: s,
  name: s,
  code: s,
  scheduled_date: s,
  wake_on: s.nullable(),
  channel: s.nullable(),
  delivery: s.nullable(),
  attempts: n.nullable(),
  whatsapp: bool,
  sms: bool,
  detail: z.object({
    days: n.optional(),
    plan: s.optional(),
    date: s.optional(),
    balance: s.optional(),
    currency: s.optional(),
    invoice: s.optional(),
  }),
});
export type Task = z.infer<typeof task>;
const inbox = z.object({
  today: s,
  items: z.array(task),
  rules: z.array(z.object({ kind, enabled: bool, threshold: n, cooldown: n })),
  runs: z.array(
    z.object({
      id: s,
      created_at: s,
      processed: n,
      error_code: s.nullable(),
      failures: n,
      next_at: s,
      more: bool,
    }),
  ),
  history: z.array(z.object({ id: s, kind, state: s, code: s, updated_at: s })),
  frozen: z.array(
    z.object({
      id: s,
      version: n,
      name: s,
      code: s,
      since: s,
      date: s.nullable(),
    }),
  ),
});
export const rpc = (gym: Gym, p_data: Record<string, unknown>) =>
  call("gymos_reminders", { p_gym: gym.gymId, p_branch: gym.branchId, p_data });
export const read = async (gym: Gym, member?: string, offset = 0) =>
  inbox.parse(await rpc(gym, { action: "read", member, offset }));
export function describe({ kind, detail: d }: Task) {
  if (d.balance)
    return (
      d.currency +
      " " +
      BigInt(d.balance) / 100n +
      "." +
      d.balance.padStart(2, "0").slice(-2) +
      " outstanding · due " +
      d.date
    );
  if (d.days !== undefined)
    return (
      d.days +
      (kind === "inactive"
        ? " eligible days without a recorded visit. Verify the register before contacting."
        : " consecutive eligible days marked absent.")
    );
  return (
    d.plan + " · " + (kind === "thaw" ? "planned resume " : "expiry ") + d.date
  );
}
