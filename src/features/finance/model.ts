import { z } from "zod";
import { call, type Gym } from "../auth/client";
const str = z.string();
const amount = str.regex(/^\d+$/);
const bill = z.object({
  id: str,
  number: str,
  issued: str,
  version: z.number(),
  member: str,
  code: str,
  name: str,
  plan: str,
  due: str,
  amount,
  cancelled: z.boolean(),
  joining: amount,
  discount: str,
});
const payment = z.object({
  id: str,
  invoice: str,
  amount,
  method: str,
  date: str,
  reference: str.nullable(),
});
const adjustment = z.object({
  id: str,
  kind: z.enum(["expense", "voidExpense", "reverse", "refund"]),
  amount,
  payment: str.nullable(),
  expense: str.nullable(),
  date: str,
  reason: str.nullable(),
  category: str.nullable(),
});
export const receipt = z.object({
  number: str,
  gym: str,
  address: str.nullable(),
  phone: str.nullable(),
  branch: str,
  name: str,
  code: str,
  invoice: str,
  plan: str,
  start: str,
  expiry: str,
  amount,
  currency: str,
  date: str,
  method: str,
  reference: str.nullable(),
  total: amount,
  joining: amount,
  discount: str,
  refunded: amount,
  reversed: z.boolean(),
});
export const book = z.object({
  today: str,
  currency: str,
  bills: z.array(bill),
  payments: z.array(payment),
  changes: z.array(adjustment),
});
export type Book = z.infer<typeof book>;
export const rpc = (gym: Gym, p_data: Record<string, unknown>) =>
  call("gymos_finance", { p_gym: gym.gymId, p_branch: gym.branchId, p_data });
export const methods = {
  cash: "Cash",
  upi: "UPI",
  bank: "Bank transfer",
  card: "Card (manual)",
  other: "Other",
};
export function money(n: bigint | string) {
  const value = BigInt(n);
  const digits = (value < 0n ? -value : value).toString().padStart(3, "0");
  return (value < 0n ? "-" : "") + digits.slice(0, -2) + "." + digits.slice(-2);
}
export function ledger(data: Book) {
  const deductions = new Map<string, bigint>();
  const reversed = new Set<string>();
  const voids = new Set<string>();
  for (const a of data.changes) {
    if (a.payment)
      deductions.set(
        a.payment,
        (deductions.get(a.payment) ?? 0n) + BigInt(a.amount),
      );
    if (a.kind === "reverse" && a.payment) reversed.add(a.payment);
    if (a.expense) voids.add(a.expense);
  }
  const net = new Map<string, bigint>();
  const payments = data.payments.map((p) => {
    const remaining = BigInt(p.amount) - (deductions.get(p.id) ?? 0n);
    net.set(p.invoice, (net.get(p.invoice) ?? 0n) + remaining);
    return { ...p, remaining, reversed: reversed.has(p.id) };
  });
  const invoices = data.bills.map((b) => {
    const paid = net.get(b.id) ?? 0n;
    const balance = b.cancelled ? 0n : BigInt(b.amount) - paid;
    return {
      ...b,
      paid,
      balance,
      status: b.cancelled
        ? "Cancelled"
        : !balance
          ? "Paid"
          : b.due < data.today
            ? "Overdue"
            : "Pending",
    };
  });
  return { payments, invoices, voids };
}
export function summary(data: Book, period: string) {
  let invoiced = 0n,
    collections = 0n,
    refunds = 0n,
    corrections = 0n,
    expenses = 0n;
  for (const b of data.bills)
    if (b.issued.startsWith(period)) invoiced += BigInt(b.amount);
  for (const p of data.payments)
    if (p.date.startsWith(period)) collections += BigInt(p.amount);
  for (const a of data.changes)
    if (a.date.startsWith(period)) {
      if (a.kind === "refund") refunds += BigInt(a.amount);
      else if (a.kind === "reverse") corrections += BigInt(a.amount);
      else expenses += BigInt(a.amount) * (a.kind === "expense" ? 1n : -1n);
    }
  const received = collections - corrections - refunds;
  return {
    "Gross invoiced": invoiced,
    "Recorded collections": collections,
    Corrections: corrections,
    Refunds: refunds,
    "Net collections": received,
    Expenses: expenses,
    "Net cash flow": received - expenses,
  };
}
