import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button, Confirm, Input, Loading, Status } from "@/ui";
import { home, type Gym } from "../auth/client";
import { rpc, sheet, state, type Entry } from "./model";
import { Settings, Finalize, Report, exportSheet } from "./Reports";

const marks = ["Present", "Absent", "Excused", "Not marked"];
type Props = { gym: Gym; member?: string; userId: string };
export default function Attendance({ gym, member, userId }: Props) {
  const manager = ["owner", "manager"].includes(gym.role);
  const lookup = gym.role === "authorized";
  const trainer = gym.role === "trainer";
  const root = "/g/" + gym.gymId + "/b/" + gym.branchId + "/attendance";
  const [date, setDate] = useState("");
  const [mode, setMode] = useState(member ? "month" : "daily");
  const [q, search] = useState("");
  const [filter, setFilter] = useState("All");
  const [code, setCode] = useState("");
  const [selected, choose] = useState<Entry[]>([]);
  const [reason, setReason] = useState("");
  const [time, setTime] = useState("");
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const params = { member, mode, date: date || undefined, code };
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["attendance", userId, gym.gymId, gym.branchId, gym.role, params],
    queryFn: async () =>
      sheet.parse(await rpc(gym, { ...params, action: "read" })),
    enabled: !lookup || !!code,
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  });
  const clock = (instant: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: gym.timezone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(instant));
  function reset() {
    choose([]);
    setReason("");
    setTime("");
    notify("");
    setFilter("All");
  }
  function focus(d: string) {
    reset();
    setDate(d);
    setMode("daily");
  }
  async function save(values: Record<string, unknown>) {
    if (!data || lock.current) return;
    lock.current = true;
    setBusy(true);
    notify("");
    try {
      const result = await rpc(gym, { ...params, date: data.date, ...values });
      if (values.action === "export")
        exportSheet(sheet.parse(result), gym.timezone);
      else {
        choose([]);
        setReason("");
        setTime("");
        await refetch();
        notify("Attendance saved.");
      }
    } catch (e) {
      notify(
        (e as { code?: string })?.code === "P0701"
          ? "Mark all eligible members before finalizing."
          : "Could not confirm changes. Review the latest register, permissions, dates and required fields.",
      );
      choose([]);
      await refetch();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function post(rows: Entry[], status: string, action = "mark") {
    return save({
      action,
      status,
      reason,
      time: time || undefined,
      items: rows.map(({ id, version }) => ({ id, version })),
    });
  }
  const daily = mode === "daily";
  const rows = (data?.rows ?? []).filter(
    (r) =>
      (lookup ||
        [r.name, r.code]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase().trim())) &&
      (!daily || filter === "All" || filter === state(r)),
  );
  const editable =
    data &&
    daily &&
    !data.locked &&
    !trainer &&
    data.date <= data.today &&
    (manager || data.date === data.today);
  const past = data && data.date < data.today;
  const ready = !!reason.trim();
  const choices = rows.filter((r) => !r.blocked && r.status === "Not marked");
  return (
    <div className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
      <div className="actions">
        {gym.qr !== false && !trainer && (
          <Link className="text-link" to={root + "/scan"}>
            Scan QR
          </Link>
        )}
        <Link className="text-link" to={home(gym)}>
          Branch workspace
        </Link>
        {member && (
          <Link className="text-link" to={root}>
            All attendance
          </Link>
        )}
      </div>
      <div>
        <small>
          {gym.branch} · {gym.timezone}
        </small>
        <h1>{member ? "Attendance history" : "Attendance"}</h1>
      </div>
      {lookup ? (
        <form
          className="card editor"
          onSubmit={(e) => {
            e.preventDefault();
            reset();
            setCode(q.trim());
          }}
        >
          <label>
            Exact member code
            <Input
              required
              value={q}
              onChange={(e) => {
                search(e.target.value);
                setCode("");
              }}
            />
          </label>
          <Button type="submit">Look up today</Button>
        </form>
      ) : (
        <div className="card editor">
          <div className="actions">
            {["daily", "week", "month"].map((m) => (
              <Button
                key={m}
                disabled={busy}
                className="capitalize"
                variant={mode === m ? "primary" : "outline"}
                onClick={() => {
                  reset();
                  setMode(m);
                }}
              >
                {m}
              </Button>
            ))}
          </div>
          <div className="actions">
            <label>
              Attendance date
              <Input
                type="date"
                min="1900-01-01"
                max="9998-12-31"
                disabled={busy}
                value={date || data?.date || ""}
                onChange={(e) => {
                  reset();
                  setDate(e.target.value);
                }}
              />
            </label>
            <Button variant="outline" disabled={busy} onClick={() => focus("")}>
              Today
            </Button>
          </div>
          {!member && (
            <label>
              Find a member
              <Input
                placeholder="Name or member code"
                value={q}
                onChange={(e) => {
                  choose([]);
                  search(e.target.value);
                }}
              />
            </label>
          )}
          {daily && (
            <label>
              Attendance status
              <select
                className="field"
                value={filter}
                onChange={(e) => {
                  choose([]);
                  setFilter(e.target.value);
                }}
              >
                {[
                  "All",
                  ...marks,
                  "Holiday",
                  "Gym closed",
                  "Rest day",
                  "No eligible membership",
                  "Outside register",
                ].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="card p-4">
          {notice}
        </p>
      )}
      {isError ? (
        <p role="alert">
          Attendance unavailable. Check your branch access and date.
        </p>
      ) : isPending ? (
        !lookup || code ? (
          <Loading />
        ) : null
      ) : (
        <fieldset className="grid min-w-0 gap-4" disabled={busy}>
          <div className="actions">
            <strong>{data.date}</strong>
            {daily && (
              <Status>{data.locked ? "Finalized" : "Open register"}</Status>
            )}
            {daily && (
              <span>
                {data.holiday ||
                  (data.closed
                    ? "Gym closed"
                    : data.open.slice(0, 5) + " – " + data.close.slice(0, 5))}
              </span>
            )}
            {gym.role === "owner" && (
              <Button
                variant="outline"
                onClick={() => save({ action: "export" })}
              >
                Export full {mode} CSV
              </Button>
            )}
            {daily && manager && !member && data.date <= data.today && (
              <Finalize data={data} save={save} />
            )}
          </div>
          {daily && manager && !data.locked && (
            <Settings
              key={JSON.stringify([
                data.date,
                data.holiday,
                data.open,
                data.close,
                data.strict,
                data.closed,
                member && rows[0]?.days,
              ])}
              data={data}
              member={member}
              save={save}
            />
          )}
          {!rows.length && <p>No matching members.</p>}
          {!daily ? (
            <Report rows={rows} today={data.today} select={focus} root={root} />
          ) : (
            <>
              {editable && manager && (
                <div className="card editor">
                  <label>
                    Reason for edits, leave or historical entries
                    <Input
                      value={reason}
                      maxLength={200}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  {past && (
                    <label>
                      Actual check-in time for past visits
                      <Input
                        type="time"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                      />
                    </label>
                  )}
                </div>
              )}
              {editable && !lookup && !member && choices.length > 0 && (
                <div className="actions">
                  <Button
                    variant="outline"
                    onClick={() =>
                      choose(selected.length ? [] : choices.slice(0, 100))
                    }
                  >
                    {selected.length
                      ? "Clear selection"
                      : "Select unmarked (up to 100)"}
                  </Button>
                  {selected.length > 0 &&
                    ["Present", "Absent"].map((s) => (
                      <Confirm
                        key={s}
                        trigger={
                          <Button
                            disabled={
                              !!past && (!ready || (s === "Present" && !time))
                            }
                          >
                            Bulk {s}
                          </Button>
                        }
                        title={"Mark " + selected.length + " " + s + "?"}
                        message={
                          "Apply to the selected members on " +
                          data.date +
                          " only."
                        }
                        onConfirm={() => post(selected, s)}
                      />
                    ))}
                </div>
              )}
              {rows.map((r) => {
                const last = r.sessions.at(-1);
                const active = editable && !r.blocked;
                const current = r.status === "Not marked";
                return (
                  <section className="card editor" key={r.id}>
                    <div className="actions">
                      {active && current && !lookup && !member && (
                        <input
                          aria-label={"Select " + r.name}
                          type="checkbox"
                          checked={selected.some((s) => s.id === r.id)}
                          onChange={(e) =>
                            choose(
                              e.target.checked
                                ? [...selected, r].slice(0, 100)
                                : selected.filter((x) => x.id !== r.id),
                            )
                          }
                        />
                      )}
                      <h2>{r.name}</h2>
                      <Status
                        tone={
                          state(r) === "Present"
                            ? "green"
                            : state(r) === "Absent"
                              ? "red"
                              : "neutral"
                        }
                      >
                        {state(r)}
                      </Status>
                    </div>
                    <small>
                      {r.code}
                      {r.blocked && r.status !== "Not marked"
                        ? " · Recorded " + r.status
                        : ""}
                    </small>
                    {r.sessions.map((s, i) => (
                      <p key={i}>
                        In {clock(s.in)} ·{" "}
                        {s.out ? "Out " + clock(s.out) : "No check-out"}
                      </p>
                    ))}
                    <div className="actions">
                      {active &&
                        (current || manager) &&
                        marks
                          .filter(
                            (s) =>
                              s !== r.status &&
                              (manager ||
                                s === "Present" ||
                                (!lookup && s === "Absent")),
                          )
                          .map((s) => (
                            <Button
                              key={s}
                              disabled={
                                !!(
                                  ((past || !current || s === "Excused") &&
                                    !ready) ||
                                  (past && s === "Present" && !time)
                                )
                              }
                              variant={s === "Present" ? "primary" : "outline"}
                              onClick={() => post([r], s)}
                            >
                              {s}
                            </Button>
                          ))}
                      {active && last && !past && !lookup && (
                        <Button
                          onClick={() =>
                            post(
                              [r],
                              "Present",
                              last.out ? "again" : "checkout",
                            )
                          }
                        >
                          {last.out ? "Check in again" : "Check out"}
                        </Button>
                      )}
                      {!lookup && (
                        <Link className="text-link" to={root + "/" + r.id}>
                          View history
                        </Link>
                      )}
                    </div>
                    {manager && r.history.length > 0 && (
                      <details>
                        <summary>Edit history</summary>
                        {r.history.map((h, i) => (
                          <p key={i}>
                            {h.at} · {h.actor} · {h.action} · {h.before} →{" "}
                            {h.status} {h.reason}
                          </p>
                        ))}
                      </details>
                    )}
                  </section>
                );
              })}
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
