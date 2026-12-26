import { z } from "zod";
const id = z.uuid(),
  s = z.string(),
  n = z.number(),
  flag = z.boolean();
export const options = z.array(z.object({ id, name: s }));
const plan = z.object({
  id,
  name: s,
  price_minor: n,
  members: n,
  branches: n,
  staff: n,
  trial_days: n,
  qr: flag,
  analytics: flag,
  reminders: flag,
  version: n,
});
export type Plan = z.infer<typeof plan>;
export const overview = z.object({
  total: n,
  onboarded: n,
  active: n,
  members: n,
  branches: n,
  opened: n,
  sent: n,
  pending: n,
  dbBytes: s,
  connections: n,
  maxConnections: n,
  plans: z.array(plan),
  gyms: z.array(
    z.object({
      id,
      name: s,
      created_at: s,
      suspended: flag,
      plan: s,
      ends: s,
      status: s,
      tickets: n,
    }),
  ),
  events: z.array(
    z.object({
      actor: id,
      action: s,
      gym_id: id.nullable(),
      created_at: s,
      target: id.nullable(),
      detail: z.record(s, z.unknown()),
    }),
  ),
});
export const account = z.object({
  id,
  name: s,
  suspended: flag,
  today: s,
  status: s,
  plan,
  subscription: z.object({
    state: s,
    version: n,
    price_minor: n,
    starts: s,
    ends: s,
  }),
  members: n,
  branches: n,
  staff: n,
  opened: n,
  sent: n,
  payments: z.array(z.object({ id, amount_minor: n, method: s, paid_on: s })),
  cases: z.array(
    z.object({
      id,
      topic: s,
      details: s,
      state: s,
      reply: s.nullable(),
      version: n,
      created_at: s,
    }),
  ),
});
export type Account = z.infer<typeof account>;
export function paise(input: string) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(input)) throw Error("Check INR amount");
  const [rupees, fraction = ""] = input.split(".");
  const amount = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  if (amount > 2147483647) throw Error("Amount too large");
  return amount;
}
export function inr(value: number) {
  return (
    "₹" + Math.floor(value / 100) + "." + String(value % 100).padStart(2, "0")
  );
}
export interface SubscriptionGateway {
  createOrder(input: {
    gym: string;
    plan: string;
    requestId: string;
  }): Promise<{ orderId: string }>;
  verifyWebhook(
    raw: Uint8Array,
    signature: string,
  ): Promise<{
    orderId: string;
    amountMinor: number;
    currency: "INR";
    eventId: string;
  }>;
}
export const gateway: SubscriptionGateway | null = null;
