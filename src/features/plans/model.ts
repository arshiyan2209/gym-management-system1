import { z } from "zod";
import { call, type Gym } from "../auth/client";
const amount = z.string().regex(/^\d+$/);
const plan = z.object({
  id: z.uuid(),
  version: z.number(),
  name: z.string(),
  description: z.string(),
  trial: z.boolean(),
  active: z.boolean(),
  months: z.number().nullable(),
  days: z.number().nullable(),
  fee: amount,
  joining: amount,
  discount: z.number(),
});
export type Plan = z.infer<typeof plan>;
const term = z.object({
  id: z.uuid(),
  version: z.number(),
  plan: z.uuid(),
  name: z.string(),
  status: z.enum([
    "Pending",
    "Active",
    "Expiring soon",
    "Expired",
    "Frozen",
    "Cancelled",
  ]),
  start: z.string(),
  expiry: z.string(),
  due: z.string().nullable(),
  fee: amount,
  snapshot: z.object({
    fee: amount.optional(),
    joining: amount.optional(),
    discount: z.number().optional(),
    description: z.string().optional(),
    duration: z.number().optional(),
    unit: z.string().optional(),
    trial: z.boolean().optional(),
  }),
  history: z.array(
    z.object({ date: z.string(), action: z.string(), expiry: z.string() }),
  ),
});
export type Term = z.infer<typeof term>;
const book = z.object({
  today: z.string(),
  joined: z.string().nullable(),
  name: z.string().nullable(),
  archived: z.boolean().nullable(),
  plans: z.array(plan),
  terms: z.array(term),
});
export const request = (g: Gym, data: Record<string, unknown>) =>
  call("gymos_terms", { p_gym: g.gymId, p_branch: g.branchId, p_data: data });
export const read = async (g: Gym, member?: string) =>
  book.parse(await request(g, { action: "read", member }));
export function minor(value: string) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) throw new Error("Invalid fee");
  const [whole, fraction = ""] = value.split(".");
  return String(Number(whole + fraction.padEnd(2, "0")));
}
export const decimal = (value: string) =>
  value.padStart(3, "0").slice(0, -2) + "." + value.padStart(3, "0").slice(-2);
export const nextStart = (today: string, last?: Term) =>
  last && last.expiry > today ? last.expiry : today;

// Replay manual events in order, filling in date-driven status boundaries.
export function timeline(t: Pick<Term, "history" | "start">, today: string) {
  const rows: { date: string; label: string }[] = [];
  t.history.forEach((event, i) => {
    const end = t.history[i + 1]?.date ?? today;
    const add = (date: string, label: string) => rows.push({ date, label });
    add(event.date, event.action + " · expiry " + event.expiry);
    if (event.action === "cancel" || event.action === "freeze") {
      add(event.date, event.action === "cancel" ? "Cancelled" : "Frozen");
      return;
    }
    if (event.date < t.start) add(event.date, "Pending");
    const start = event.date > t.start ? event.date : t.start;
    const soon = new Date(Date.parse(event.expiry) - 7 * 86400000)
      .toISOString()
      .slice(0, 10);
    if (start <= end && start < soon) add(start, "Active");
    if (soon <= end && start <= end)
      add(soon > start ? soon : start, "Expiring soon");
    if (event.expiry <= end) add(event.expiry, "Expired");
  });
  return rows;
}
