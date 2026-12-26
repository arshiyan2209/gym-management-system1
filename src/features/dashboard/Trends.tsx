import { useState } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Filter, Table } from "@/ui";
const data = ["Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"].map(
  (day, i) => ({
    day,
    attendance: [87, 148, 94, 163, 124, 165, 186][i],
    revenue: [12000, 23000, 9500, 18500, 16000, 27000, 31000][i],
  }),
);
export default function Trends({ preview }: { preview: boolean }) {
  const [series, set] = useState("Attendance");
  const key = series === "Attendance" ? "attendance" : "revenue";
  return (
    <section className="card chart">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>{series} trends</h2>
        {preview ? (
          <small>Last 7 days</small>
        ) : (
          <Filter
            label="Trend metric"
            values={["Attendance", "Revenue"]}
            value={series}
            onChange={(e) => set(e.target.value)}
          />
        )}
      </div>
      {!preview && (
        <small>
          Last 7 days ·{" "}
          {key === "attendance" ? "Daily visits" : "Collections in INR"}
        </small>
      )}
      <div className="plot" aria-hidden={preview}>
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={1}
          initialDimension={{ width: 480, height: 180 }}
        >
          <AreaChart
            data={data}
            accessibilityLayer={!preview}
            margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="var(--accent)" stopOpacity=".24" />
                <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--line)"
              strokeDasharray="4 4"
            />
            <XAxis
              dataKey="day"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
            />
            <YAxis
              width={36}
              tickFormatter={(v) =>
                key === "revenue" ? v / 1000 + "k" : String(v)
              }
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
            />
            {!preview && <Tooltip />}
            <Area
              dataKey={key}
              type="monotone"
              stroke="var(--accent)"
              strokeWidth={3}
              fill="url(#area)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {!preview && (
        <details>
          <summary>View daily figures</summary>
          <Table
            caption="Weekly demo trends"
            columns={["Day", "Visits", "INR"]}
            rows={data.map((d) => [d.day, d.attendance, d.revenue])}
          />
        </details>
      )}
    </section>
  );
}
