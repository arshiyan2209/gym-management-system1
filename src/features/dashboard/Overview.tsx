import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  UserCheck,
  IndianRupee,
  CalendarCheck,
  ArrowUpRight,
  Plus,
  Wallet,
  RefreshCw,
  Clock3,
  ChevronRight,
  CalendarDays,
  TrendingUp,
} from "lucide-react";
import { Button, Profile, Status, Loading } from "@/ui";
const Trends = lazy(() => import("./Trends"));
const metrics = [
  [
    "Total members",
    "1,284",
    "8.2%",
    Users,
    "mint",
    "0,27 7,22 13,24 21,14 29,17 36,14 43,20 52,12 59,14 68,4 75,7 82,1",
  ],
  [
    "Active memberships",
    "1,156",
    "6.4%",
    UserCheck,
    "blue",
    "0,26 9,18 15,20 23,15 31,16 37,9 46,13 53,8 62,12 70,5 76,7 82,2",
  ],
  [
    "Today’s attendance",
    "186",
    "12.5%",
    CalendarCheck,
    "violet",
    "0,28 9,20 15,24 24,11 32,16 39,12 46,19 53,10 61,13 69,4 76,9 82,2",
  ],
  [
    "Monthly revenue",
    "₹4,82,500",
    "18.6%",
    IndianRupee,
    "orange",
    "0,28 8,24 15,26 22,16 31,18 39,11 48,16 54,13 62,15 68,6 76,10 82,1",
  ],
] as const;
export function MetricCard({ metric }: { metric: (typeof metrics)[number] }) {
  const [label, value, delta, Icon, tone, points] = metric;
  return (
    <article className={"card metric " + tone}>
      <div className="metric-name">
        <span className="tile">
          <Icon />
        </span>
        {label}
      </div>
      <strong>{value}</strong>
      <div className="delta">
        <ArrowUpRight size={14} />
        {delta}
        <span>vs {tone === "violet" ? "yesterday" : "last month"}</span>
      </div>
      <svg aria-hidden="true" viewBox="0 0 82 34" className="spark">
        <defs>
          <linearGradient id={tone} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".22" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon
          points={"0,34 " + points + " 82,34"}
          fill={"url(#" + tone + ")"}
        />
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    </article>
  );
}
export function Metrics() {
  return (
    <div className="metrics">
      {metrics.map((m) => (
        <MetricCard key={m[0]} metric={m} />
      ))}
    </div>
  );
}
export function ChartPanel({ preview = false }: { preview?: boolean }) {
  return (
    <Suspense fallback={<Loading />}>
      <Trends preview={preview} />
    </Suspense>
  );
}
const actions = [
  ["Add member", "members", Plus],
  ["Mark attendance", "attendance", CalendarCheck],
  ["Record payment", "payments", Wallet],
  ["Renew membership", "memberships", RefreshCw],
  ["View pending fees", "payments?filter=pending", Clock3],
] as const;
export default function Overview() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p>Here’s what’s happening at your gym today.</p>
        </div>
        <span className="date">
          <CalendarDays />
          24 Dec 2026
        </span>
      </div>
      <div className="actions" aria-label="Demo shortcuts">
        {actions.map(([label, path, Icon], i) => (
          <Button key={label} asChild variant={i ? "outline" : "primary"}>
            <Link to={"/demo/" + path}>
              <Icon />
              {label}
            </Link>
          </Button>
        ))}
      </div>
      <Metrics />
      <div className="trends">
        <ChartPanel />
        <section className="card list">
          <h2>Important reminders</h2>
          {[
            ["Pending payments", "₹32,400", "payments"],
            ["Expiring this week", "18 memberships", "memberships"],
            ["Inactive for 14+ days", "12 members", "members"],
          ].map(([label, count, path]) => (
            <Link to={"/demo/" + path} key={label}>
              <span>
                {label}
                <small>{count}</small>
                <ChevronRight />
              </span>
            </Link>
          ))}
        </section>
      </div>
      <div className="trends">
        <section className="card list">
          <h2>Recent member activity</h2>
          {[
            ["Aarav Shah", "Checked in · 9:42 AM", "Active"],
            ["Priya Nair", "Renewed · 9:28 AM", "Active"],
            ["Kabir Rao", "Payment due · 9:10 AM", "Overdue"],
          ].map(([name, note, status]) => (
            <div className="row" key={name}>
              <Profile name={name} note={note} />
              <Status tone={status === "Active" ? "green" : "red"}>
                {status}
              </Status>
            </div>
          ))}
        </section>
        <section className="card list">
          <h2>Upcoming expirations</h2>
          {[
            ["Meera Singh", "25 Dec"],
            ["Rohan Das", "26 Dec"],
            ["Ananya Jain", "27 Dec"],
          ].map(([name, date]) => (
            <div className="row" key={name}>
              <Profile name={name} note="Monthly plan" />
              <Status tone="amber">{date}</Status>
            </div>
          ))}
        </section>
      </div>
      <p className="muted flex items-center gap-2">
        <TrendingUp />
        All figures and changes are illustrative.
      </p>
    </>
  );
}
