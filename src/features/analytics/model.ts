import { z } from "zod";
import Papa from "papaparse";
import { call, type Gym } from "../auth/client";
import { money } from "../finance/model";
const n = z.number(),
  s = z.string(),
  cash = s.regex(/^-?\d+$/);
export const summary = z.object({
  today: s,
  from: s,
  to: s,
  high: n,
  moderate: n,
  idle: n,
  total: n,
  active: n,
  expired: n,
  renewals: n,
  newMonth: n,
  monthCash: cash,
  monthSpend: cash,
  todayVisits: n,
  weekVisits: n,
  due: cash,
  future: cash,
  overdue: cash,
  unpaid: n,
  inactive: n,
  observed: n,
  matured: n,
  renewed: n,
  cancelled: n,
  plans: z.array(z.object({ label: s, total: n })),
  months: z.array(
    z.object({
      month: s,
      collected: cash,
      spent: cash,
      billed: cash,
      added: n,
    }),
  ),
  days: z.array(z.object({ day: s, visits: n })),
});
export const people = z.object({
  count: n,
  rows: z.array(
    z.object({
      id: s,
      name: s,
      code: s,
      days: n,
      visits: n,
      unmarked: n,
      score: n.nullable(),
      category: s,
      balance: cash,
      overdue: cash,
      renewal: s.nullable(),
    }),
  ),
});
export type Summary = z.infer<typeof summary>;
export type Range = { from?: string; to?: string };
type Request = Range &
  (
    | { action: "summary" }
    | { action: "people" | "export"; offset: number; risk: boolean }
    | { action: "settings"; high: number; moderate: number; idle: number }
  );
export function request(g: Gym, data: Request) {
  return call("gymos_analytics", {
    p_gym: g.gymId,
    p_branch: g.branchId,
    p_data: data,
  });
}
export function weekly(days: Summary["days"]) {
  const totals = new Map<string, number>();
  for (const { day, visits } of days) {
    const date = new Date(day + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const key = date.toISOString().slice(0, 10);
    totals.set(key, (totals.get(key) ?? 0) + visits);
  }
  return Array.from(totals, ([day, visits]) => ({ day, visits }));
}
export const rate = (part: number, total: number) =>
  total ? ((100 * part) / total).toFixed(1) + "%" : "—";
export function csv(rows: (string | number | null)[][]) {
  return Papa.unparse(rows, { escapeFormulae: /^\s*[=+@-]|^[\t\r\n]/ });
}
export async function report(g: Gym, range: Range, risk: boolean) {
  const page = async (offset: number) =>
    summary
      .merge(people)
      .parse(await request(g, { ...range, action: "export", risk, offset }));
  const x = await page(0);
  const rows = x.rows;
  while (rows.length < x.count) {
    const next = await page(rows.length);
    if (next.count !== x.count || !next.rows.length || next.today !== x.today)
      throw Error();
    rows.push(...next.rows);
  }
  if (new Set(rows.map((r) => r.id)).size !== x.count) throw Error();
  return csv([
    [
      "Branch",
      g.branch,
      "Currency",
      g.currency,
      "From",
      x.from,
      "To",
      x.to,
      "As of",
      x.today,
    ],
    ["Metric", "Value"],
    ...Object.entries(x)
      .filter(([, v]) => typeof v === "number" || typeof v === "string")
      .map(([k, v]) => [k, String(v)]),
    ["Cash fields above use minor units. Tables below use major units."],
    ["Month", "Billed", "Collected", "Spent", "New members"],
    ...x.months.map((m) => [
      m.month,
      money(m.billed),
      money(m.collected),
      money(m.spent),
      m.added,
    ]),
    ["Active plan", "Members"],
    ...x.plans.map((p) => [p.label, p.total]),
    ["Day", "Visits"],
    ...x.days.map((d) => [d.day, d.visits]),
    ["Week starting", "Visits"],
    ...weekly(x.days).map((d) => [d.day, d.visits]),
    [
      risk ? "At risk" : "All members",
      "Name",
      "Eligible",
      "Visits",
      "Unmarked",
      "Percent",
      "Category",
      "Outstanding",
      "Overdue",
      "Renewal",
    ],
    ...rows.map((r) => [
      r.code,
      r.name,
      r.days,
      r.visits,
      r.unmarked,
      r.score,
      r.category,
      money(r.balance),
      money(r.overdue),
      r.renewal,
    ]),
  ]);
}
