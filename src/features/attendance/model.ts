import { z } from "zod";
import { call, type Gym } from "../auth/client";
const text = z.string();
const session = z.object({ in: text, out: text.optional() });
const row = z.object({
  id: text,
  name: text,
  code: text,
  date: text,
  blocked: text.nullable(),
  status: text,
  version: z.number(),
  days: text,
  sessions: z.array(session),
  history: z.array(
    z.object({
      at: text,
      actor: text,
      before: text,
      status: text,
      reason: text.nullable(),
      action: text,
      sessions: z.array(session),
    }),
  ),
});
export const sheet = z.object({
  date: text,
  today: text,
  locked: z.boolean(),
  strict: z.boolean(),
  closed: z.boolean(),
  open: text,
  close: text,
  holiday: text.nullable(),
  rows: z.array(row),
});
export type Entry = z.infer<typeof row>;
export type Sheet = z.infer<typeof sheet>;
export const rpc = (gym: Gym, p_data: Record<string, unknown>) =>
  call("gymos_attendance", {
    p_gym: gym.gymId,
    p_branch: gym.branchId,
    p_data,
  });
export const state = (r: Pick<Entry, "blocked" | "status">) =>
  r.blocked ?? r.status;
export function consistency(
  rows: Pick<Entry, "blocked" | "status" | "date">[],
  today: string,
) {
  const eligible = rows.filter(
    (r) => r.date <= today && !r.blocked && r.status !== "Excused",
  );
  const present = eligible.filter((r) => r.status === "Present").length;
  const unknown = eligible.filter((r) => r.status === "Not marked").length;
  return {
    eligible: eligible.length,
    present,
    unknown,
    percent: eligible.length
      ? Math.round((1000 * present) / eligible.length) / 10 + "%"
      : "—",
  };
}
export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const isoIndex = (date: string) =>
  (new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7;
export function groups(rows: Entry[]) {
  const map = new Map<string, Entry[]>();
  for (const r of rows) {
    const group = map.get(r.id) ?? [];
    group.push(r);
    map.set(r.id, group);
  }
  return [...map.values()];
}
