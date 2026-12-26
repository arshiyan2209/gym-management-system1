import { useState, type ReactNode } from "react";
import {
  useQueries,
  useQuery,
  useQueryClient,
  useMutation,
} from "@tanstack/react-query";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";
import { Button } from "@/ui";
import type { Gym, Identity } from "../auth/client";
import { money } from "../finance/model";
import {
  summary,
  people,
  request,
  weekly,
  report,
  rate,
  type Summary,
  type Range,
} from "./model";
import "./analytics.css";

function Cards({ items }: { items: Record<string, string | number> }) {
  return (
    <dl>
      {Object.entries(items).map(([label, value]) => (
        <div className="card" key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Plot({
  title,
  data,
  series,
}: {
  title: string;
  data: Record<string, string | number>[];
  series: string[];
}) {
  return (
    <section className="card">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 12, right: 12 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="label" minTickGap={18} fontSize={11} />
          <YAxis
            width={55}
            allowDecimals={false}
            fontSize={11}
            tickFormatter={(v) =>
              Intl.NumberFormat("en", { notation: "compact" }).format(v)
            }
          />
          <Tooltip />
          <Legend />
          {series.map((key, i) => (
            <Bar
              key={key}
              dataKey={key}
              fill={["#00845e", "#5365bf", "#c57123"][i]}
              radius={[3, 3, 0, 0]}
              maxBarSize={36}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <details>
        <summary>View values</summary>
        <Grid labels={["Period", ...series]}>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              {series.map((k) => (
                <td key={k}>{d[k]}</td>
              ))}
            </tr>
          ))}
        </Grid>
      </details>
    </section>
  );
}
function Grid({ labels, children }: { labels: string[]; children: ReactNode }) {
  return (
    <div className="a-scroll" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {labels.map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
const total = (x: Summary, key: "collected" | "spent" | "billed") =>
  money(x.months.reduce((sum, m) => sum + BigInt(m[key]), 0n));
function Metrics({ x, currency }: { x: Summary; currency: string }) {
  return (
    <>
      <h3>
        Current position · {x.today} · {currency}
      </h3>
      <Cards
        items={{
          Registered: x.total,
          Active: x.active,
          Expired: x.expired,
          "Renewals in 7 days": x.renewals,
          "New this month": x.newMonth,
          "Visits today": x.todayVisits,
          "Visits since Monday": x.weekVisits,
          "Collected this month": money(x.monthCash),
          "Expenses this month": money(x.monthSpend),
          "Net cash flow this month": money(
            BigInt(x.monthCash) - BigInt(x.monthSpend),
          ),
          ["Pending · " + x.unpaid + " due invoices"]: money(x.due),
          "Of which overdue": money(x.overdue),
          "Future dues": money(x.future),
        }}
      />
      <section className="card">
        <h3>Active members by plan</h3>
        {!x.plans.length
          ? "No active memberships"
          : x.plans.map((p) => (
              <div className="a-plan" key={p.label}>
                <span>{p.label}</span>
                <progress max={x.active} value={p.total} aria-label={p.label} />
                <b>{p.total}</b>
              </div>
            ))}
      </section>
      <h3>
        Period performance · {x.from} to {x.to}
      </h3>
      <Cards
        items={{
          Invoiced: total(x, "billed"),
          "Net collections": total(x, "collected"),
          Expenses: total(x, "spent"),
          "Renewal rate": rate(x.renewed, x.matured),
          "Lapsed terms": x.matured - x.renewed,
          "Cancelled terms": x.cancelled,
          "Inactive members": x.inactive,
          "Inactivity rate": rate(x.inactive, x.observed),
        }}
      />
      <p>
        {x.renewed} of {x.matured} eligible terms renewed. {x.inactive} of{" "}
        {x.observed} observed members had no recorded visits.
      </p>
      <div className="a-plots">
        <Plot
          title={"Monthly revenue & expenses · " + currency}
          data={x.months.map((m) => ({
            label: m.month,
            Billed: Number(m.billed) / 100,
            Collected: Number(m.collected) / 100,
            Expenses: Number(m.spent) / 100,
          }))}
          series={["Billed", "Collected", "Expenses"]}
        />
        <Plot
          title="Member growth"
          data={x.months.map((m) => ({
            label: m.month,
            Registrations: m.added,
          }))}
          series={["Registrations"]}
        />
        {[x.days, weekly(x.days)].map((days, i) => (
          <Plot
            key={i}
            title={i ? "Visits by week · Monday start" : "Daily attendance"}
            data={days.map((d) => ({ label: d.day, Visits: d.visits }))}
            series={["Visits"]}
          />
        ))}
      </div>
    </>
  );
}
export default function Analytics({ gym, user }: { gym: Gym; user: Identity }) {
  const branches = user.contexts.filter(
    (b) => b.gymId === gym.gymId && ["owner", "manager"].includes(b.role),
  );
  const [id, select] = useState(gym.branchId);
  const g = branches.find((b) => b.branchId === id) ?? gym;
  const [range, filter] = useState<Range>({});
  const [page, move] = useState(0);
  const [risk, toggle] = useState(false);
  const [compare, show] = useState(false);
  const cache = useQueryClient();
  const root = ["analytics", user.userId, g.gymId];
  const key = (b: Gym) => [...root, b.branchId, b.role, range];
  const summaries = useQueries({
    queries: branches.map((b) => ({
      queryKey: [...key(b), "summary"],
      enabled: compare || b.branchId === g.branchId,
      queryFn: async () =>
        summary.parse(await request(b, { ...range, action: "summary" })),
      staleTime: 0,
      refetchInterval: 60000,
    })),
  });
  const current = summaries[branches.indexOf(g)];
  const x = current.data;
  const list = useQuery({
    queryKey: [...key(g), "people", page, risk],
    queryFn: async () =>
      people.parse(
        await request(g, {
          ...range,
          action: "people",
          risk,
          offset: page * 20,
        }),
      ),
    staleTime: 0,
    refetchInterval: 60000,
  });
  const settings = useMutation({
    mutationFn: async (f: FormData) =>
      request(g, {
        action: "settings",
        high: Number(f.get("high")),
        moderate: Number(f.get("moderate")),
        idle: Number(f.get("idle")),
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: root }),
  });
  const download = useMutation({
    mutationFn: async () => {
      const content = await report(g, range, risk);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([content], { type: "text/csv;charset=utf-8" }),
      );
      a.download = "analytics-" + g.branchId + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
  });
  return (
    <article className="analytics">
      <h2>Business overview</h2>
      <form
        key={JSON.stringify(range) + x?.today}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          filter({ from: String(f.get("from")), to: String(f.get("to")) });
          move(0);
        }}
      >
        <label>
          Report branch
          <select
            value={g.branchId}
            onChange={(e) => {
              select(e.target.value);
              move(0);
            }}
          >
            {branches.map((b) => (
              <option value={b.branchId} key={b.branchId}>
                {b.branch}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            name="from"
            required
            defaultValue={range.from ?? x?.from}
            max={x?.today}
          />
        </label>
        <label>
          Through
          <input
            type="date"
            name="to"
            required
            defaultValue={range.to ?? x?.to}
            max={x?.today}
          />
        </label>
        <Button type="submit">Apply range</Button>
        <Button
          variant="outline"
          type="button"
          onClick={() => {
            filter({});
            move(0);
            void cache.invalidateQueries({ queryKey: root });
          }}
        >
          Reset & refresh
        </Button>
      </form>
      <p>
        {g.timezone} · Up to 366 days. Dates filter period performance and
        consistency. Current position always reflects today.
      </p>
      {current.isError ? (
        <p role="alert">
          Report unavailable. Check the date range and branch access, then
          retry.
        </p>
      ) : !x ? (
        <p role="status">Loading branch totals…</p>
      ) : (
        <>
          {!x.total && <p>No registered members in this branch.</p>}
          <Metrics x={x} currency={g.currency} />
          {branches.length > 1 && (
            <details
              className="card"
              onToggle={(e) => show(e.currentTarget.open)}
            >
              <summary>Compare branches</summary>
              <Grid
                labels={[
                  "Branch",
                  "Active now",
                  "Period collected",
                  "Period expenses",
                  "Visits",
                  "Inactive",
                ]}
              >
                {branches.map((b, i) => {
                  const r = summaries[i].data;
                  return (
                    <tr key={b.branchId}>
                      <td>{b.branch}</td>
                      {!r || summaries[i].isError ? (
                        <td colSpan={5}>
                          {summaries[i].isError ? "Unavailable" : "Loading…"}
                        </td>
                      ) : (
                        <>
                          <td>{r.active}</td>
                          <td>{total(r, "collected")}</td>
                          <td>{total(r, "spent")}</td>
                          <td>{r.days.reduce((a, d) => a + d.visits, 0)}</td>
                          <td>{r.inactive}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </Grid>
            </details>
          )}
          <section className="card">
            <h3>Member consistency</h3>
            <details>
              <summary>How scores and retention work</summary>
              <p>
                Visits divided by eligible membership days. Closed days,
                holidays, off-schedule dates, freezes and excused days are
                excluded. Unmarked days stay in the denominator and are unknown.
                Scores describe attendance only.
              </p>
              <p>
                High ≥ {x.high}%, moderate ≥ {x.moderate}%, otherwise low.
                Inactive takes priority for zero recorded visits across at least{" "}
                {x.idle} eligible days. The inactivity rate uses members with
                that much coverage. Check missing marks before outreach.
              </p>
              <p>
                Renewal counts non-cancelled terms ending in range at least
                seven days ago with a successor starting within seven days of
                expiry. Remaining terms are lapses. Cancellations use their
                actual cancellation date. A dash means no eligible sample.
              </p>
              <p>
                Collections subtract refunds and corrections on their posting
                dates. Cash flow also subtracts net expenses. Billed revenue
                uses issuance dates.
              </p>
              {g.role === "owner" && (
                <form
                  key={[x.high, x.moderate, x.idle].join()}
                  onSubmit={(e) => {
                    e.preventDefault();
                    settings.mutate(new FormData(e.currentTarget));
                  }}
                >
                  <label>
                    High %
                    <input
                      name="high"
                      type="number"
                      min={2}
                      max={100}
                      required
                      defaultValue={x.high}
                    />
                  </label>
                  <label>
                    Moderate %
                    <input
                      name="moderate"
                      type="number"
                      min={1}
                      max={99}
                      required
                      defaultValue={x.moderate}
                    />
                  </label>
                  <label>
                    Minimum days
                    <input
                      name="idle"
                      type="number"
                      min={1}
                      max={90}
                      required
                      defaultValue={x.idle}
                    />
                  </label>
                  <Button type="submit" disabled={settings.isPending}>
                    Save for all branches
                  </Button>
                  {settings.isError && (
                    <p role="alert">Save failed. High must exceed moderate.</p>
                  )}
                  {settings.isSuccess && <p role="status">Thresholds saved</p>}
                </form>
              )}
            </details>
            <div className="a-controls">
              <label>
                <input
                  type="checkbox"
                  checked={risk}
                  onChange={(e) => {
                    toggle(e.target.checked);
                    move(0);
                  }}
                />{" "}
                At risk only · low, inactive, overdue or renewing soon
              </label>
              {g.role === "owner" && (
                <Button
                  variant="outline"
                  disabled={download.isPending}
                  onClick={() => download.mutate()}
                >
                  Export report CSV
                </Button>
              )}
            </div>
            {download.isError && (
              <p role="alert">Export failed. Refresh and try again.</p>
            )}
            {list.isError ? (
              <p role="alert">Member report unavailable</p>
            ) : !list.data ? (
              <p>Loading members…</p>
            ) : (
              <>
                {list.data.rows.length ? (
                  <Grid
                    labels={[
                      "Member",
                      "Visits / eligible",
                      "Unmarked",
                      "Score",
                      "Category",
                      "Outstanding",
                      "Overdue",
                      "Renewal due",
                    ]}
                  >
                    {list.data.rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.name} · {r.code}
                        </td>
                        <td>
                          {r.visits} / {r.days}
                        </td>
                        <td>{r.unmarked}</td>
                        <td>{r.score === null ? "—" : r.score + "%"}</td>
                        <td>{r.category}</td>
                        <td>{money(r.balance)}</td>
                        <td>{money(r.overdue)}</td>
                        <td>{r.renewal ?? "—"}</td>
                      </tr>
                    ))}
                  </Grid>
                ) : (
                  <p>No matching members</p>
                )}
                <div className="a-controls">
                  <Button
                    variant="outline"
                    disabled={!page}
                    onClick={() => move(page - 1)}
                  >
                    Previous
                  </Button>
                  {list.data.count} members · Page {page + 1}
                  <Button
                    variant="outline"
                    disabled={(page + 1) * 20 >= list.data.count}
                    onClick={() => move(page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </article>
  );
}
