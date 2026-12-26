import { Link } from "react-router-dom";
import Papa from "papaparse";
import { Button, Confirm, Input } from "@/ui";
import {
  consistency,
  groups,
  isoIndex,
  state,
  weekdays,
  type Entry,
  type Sheet,
} from "./model";
type Save = (p: Record<string, unknown>) => Promise<void>;
export function Settings({
  data,
  save,
  member,
}: {
  data: Sheet;
  save: Save;
  member?: string;
}) {
  const r = data.rows[0];
  return (
    <details className="card p-5">
      <summary>Schedules and holidays</summary>
      {member && r ? (
        <form
          className="editor"
          onSubmit={(e) => {
            e.preventDefault();
            const days = new FormData(e.currentTarget).getAll("days").join("");
            void save({ action: "personal", days, member });
          }}
        >
          <h2>Training days for {r.name}</h2>
          <p>Choose at least one day. Applies from {data.date} onward.</p>
          <div className="actions">
            {weekdays.map((name, i) => (
              <label key={name}>
                <input
                  type="checkbox"
                  name="days"
                  value={i + 1}
                  defaultChecked={r.days.includes(String(i + 1))}
                />{" "}
                {name}
              </label>
            ))}
          </div>
          <Button type="submit" disabled={data.date < data.today}>
            Save training days
          </Button>
        </form>
      ) : (
        <>
          <form
            className="editor"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void save({
                action: "schedule",
                open: f.get("open"),
                close: f.get("close"),
                closed: f.has("closed"),
                strict: f.has("strict"),
              });
            }}
          >
            <h2>
              Every {weekdays[isoIndex(data.date)]} from {data.date}
            </h2>
            <div className="actions">
              <label>
                Opens
                <Input
                  type="time"
                  name="open"
                  defaultValue={data.open.slice(0, 5)}
                  required
                />
              </label>
              <label>
                Closes
                <Input
                  type="time"
                  name="close"
                  defaultValue={data.close.slice(0, 5)}
                  required
                />
              </label>
            </div>
            <label>
              <input
                type="checkbox"
                name="closed"
                defaultChecked={data.closed}
              />{" "}
              Weekly closing day
            </label>
            <label>
              <input
                type="checkbox"
                name="strict"
                defaultChecked={data.strict}
              />{" "}
              Require all eligible entries before finalization
            </label>
            <p>
              Hours are informational. Choose a current or future date to change
              this weekday.
            </p>
            <Button type="submit" disabled={data.date < data.today}>
              Save weekday
            </Button>
          </form>
          <form
            className="editor"
            onSubmit={(e) => {
              e.preventDefault();
              void save({
                action: "holiday",
                name: new FormData(e.currentTarget).get("name"),
                removed: false,
              });
            }}
          >
            <label>
              Holiday on {data.date}
              <Input
                required
                maxLength={120}
                name="name"
                defaultValue={data.holiday ?? ""}
              />
            </label>
            <div className="actions">
              <Button type="submit">Save holiday</Button>
              {data.holiday && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => save({ action: "holiday", removed: true })}
                >
                  Remove holiday
                </Button>
              )}
            </div>
          </form>
        </>
      )}
    </details>
  );
}
export function Finalize({ data, save }: { data: Sheet; save: Save }) {
  return (
    <Confirm
      trigger={
        <Button variant="outline">
          {data.locked ? "Reopen day" : "Finalize day"}
        </Button>
      }
      title={(data.locked ? "Reopen " : "Finalize ") + data.date + "?"}
      message={
        data.locked
          ? "Enable changes across this branch."
          : "Lock the entire branch register, including hidden rows. " +
            (data.strict
              ? "Every eligible member must have a mark."
              : "Unmarked entries stay unmarked.")
      }
      onConfirm={() => save({ action: data.locked ? "reopen" : "finalize" })}
    />
  );
}
export function Report({
  rows,
  today,
  select,
  root,
}: {
  rows: Entry[];
  today: string;
  select: (d: string) => void;
  root: string;
}) {
  return (
    <>
      <section className="card p-5">
        <h2>Attendance consistency</h2>
        <p>
          Present days ÷ eligible scheduled days through today. Unmarked days
          are included in the denominator and shown separately. Excused days,
          rest days, holidays, closures, frozen or uncovered dates and dates
          outside the register are excluded. No eligible days displays a dash.
        </p>
      </section>
      {groups(rows).map((group) => {
        const r = group[0],
          score = consistency(group, today);
        return (
          <section className="card editor" key={r.id}>
            <div className="actions">
              <Link className="text-link" to={root + "/" + r.id}>
                {r.name} · {r.code}
              </Link>
              <strong>{score.percent}</strong>
            </div>
            <p>
              {score.present} of {score.eligible} eligible · {score.unknown} not
              marked
            </p>
            <div className="overflow-x-auto">
              <div className="grid min-w-[580px] grid-cols-7 gap-2">
                {weekdays.map((d) => (
                  <strong key={d}>{d}</strong>
                ))}
                {group.map((x, i) => (
                  <button
                    type="button"
                    key={x.date}
                    onClick={() => select(x.date)}
                    style={{
                      gridColumnStart:
                        i === 0 ? isoIndex(x.date) + 1 : undefined,
                    }}
                    className={
                      "rounded-lg border p-2 text-left text-xs " +
                      (state(x) === "Present"
                        ? "bg-emerald-50 text-emerald-900"
                        : state(x) === "Absent"
                          ? "bg-red-50 text-red-900"
                          : "")
                    }
                  >
                    <strong>{x.date.slice(5)}</strong>
                    <br />
                    {state(x)}
                  </button>
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </>
  );
}
export function exportSheet(data: Sheet, zone: string) {
  const csv = Papa.unparse(
    [
      [
        "Date",
        "Member ID",
        "Name",
        "Status",
        "Exclusion",
        "Eligible",
        "Visits (ISO timestamps)",
        "Gym timezone",
      ],
      ...data.rows.map((r) => [
        r.date,
        r.code,
        r.name,
        r.status,
        r.blocked ?? "",
        consistency([r], data.today).eligible,
        r.sessions.map((s) => s.in + " / " + (s.out ?? "")).join("; "),
        zone,
      ]),
    ],
    { escapeFormulae: /^\s*[=+@-]|^[\t\r\n]/ },
  );
  const link = document.createElement("a");
  link.download = "attendance-" + data.date + ".csv";
  link.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
