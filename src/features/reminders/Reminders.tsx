import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button, Confirm, Input, Loading, Status } from "@/ui";
import { home, type Gym } from "../auth/client";
import { rpc, read, labels, describe, type Task } from "./model";
type Props = { gym: Gym; userId: string; compact?: boolean; member?: string };
type Save = (p: Record<string, unknown>) => Promise<void>;
function Reminder({
  task: r,
  save,
  root,
}: {
  task: Task;
  save: Save;
  root: string;
}) {
  const [days, setDays] = useState("1");
  const act = (action: string, fields: Record<string, unknown> = {}) =>
    save({ id: r.id, version: r.version, action, ...fields });
  return (
    <section className="card editor">
      <div className="actions">
        <Status tone={r.state === "approved" ? "green" : "amber"}>
          {r.state}
        </Status>
        <small>
          {r.scheduled_date} · {r.code}
        </small>
      </div>
      <h2>{labels[r.kind]}</h2>
      <Link className="text-link" to={root + "/members/" + r.member}>
        {r.name}
      </Link>
      <p>{describe(r)}</p>
      {r.detail.invoice && <small>{r.detail.invoice}</small>}
      {r.state === "open" && (
        <div className="actions">
          {(["whatsapp", "sms"] as const).map(
            (channel) =>
              r[channel] && (
                <Confirm
                  key={channel}
                  title={"Approve " + channel + " follow-up?"}
                  message={
                    "Make this reminder eligible for manual contact with " +
                    r.name +
                    ". No message will be sent."
                  }
                  trigger={
                    <Button>
                      Approve {channel === "sms" ? "SMS" : "WhatsApp"}
                    </Button>
                  }
                  onConfirm={() => act("approve", { channel })}
                />
              ),
          )}
          {!r.sms && !r.whatsapp && (
            <p>Communication paused. No current opt-in.</p>
          )}
        </div>
      )}
      {r.state === "snoozed" && <p>Snoozed until {r.wake_on}</p>}
      {r.state === "approved" && (
        <>
          <p>
            Manual follow-up · {r.channel} · {r.delivery} · {r.attempts}{" "}
            recorded attempts
          </p>
          {r.delivery === "ready" && r.channel === "whatsapp" && (
            <Link
              className="text-link"
              to={root + "/messages/reminder/" + r.id}
            >
              Prepare WhatsApp
            </Link>
          )}
          {r.delivery === "ready" ? (
            <div className="actions">
              <Confirm
                trigger={<Button>Record contact</Button>}
                title="Record completed contact?"
                message="Confirm you contacted the member manually using the approved channel."
                onConfirm={() => act("contacted")}
              />
              <Button variant="outline" onClick={() => act("failed")}>
                Record failed attempt
              </Button>
            </div>
          ) : r.attempts !== null && r.attempts < 3 ? (
            <Button onClick={() => act("retry")}>Prepare manual retry</Button>
          ) : (
            <p>Retry limit reached. Review the member record.</p>
          )}
        </>
      )}
      <div className="actions">
        <label>
          Snooze days
          <Input
            type="number"
            min={1}
            max={90}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
        <Button
          variant="outline"
          disabled={!Number.isInteger(+days) || +days < 1 || +days > 90}
          onClick={() => act("snooze", { days })}
        >
          Snooze
        </Button>
        <Confirm
          trigger={<Button variant="ghost">Dismiss</Button>}
          title="Dismiss this reminder?"
          message="This cancels approval and starts the configured cooldown."
          onConfirm={() => act("dismiss")}
        />
      </div>
    </section>
  );
}
export default function Reminders({ gym, userId, compact, member }: Props) {
  const root = "/g/" + gym.gymId + "/b/" + gym.branchId;
  const [offset, setOffset] = useState(0);
  const [tab, setTab] = useState("Inbox");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { data, isError, isPending, refetch } = useQuery({
    queryKey: ["reminders", userId, gym.gymId, gym.branchId, member, offset],
    queryFn: () => read(gym, member, offset),
    retry: false,
    refetchInterval: 60000,
    gcTime: 0,
  });
  if (isPending) return <Loading />;
  if (isError || !data)
    return (
      <p role="alert">Reminder queue unavailable. Check access and reload.</p>
    );
  const tasks = data.items.filter((r) => r.state !== "snoozed");
  const last = data.runs[0];
  const local = (v: string) =>
    new Date(v).toLocaleString("en-IN", { timeZone: gym.timezone });
  if (compact)
    return (
      <section className="card editor">
        <div className="actions">
          <h2>Reminders</h2>
          <Status tone={tasks.length ? "amber" : "neutral"}>
            {tasks.length} active
          </Status>
        </div>
        {last?.error_code && (
          <p role="alert">Last batch failed. Review processing history.</p>
        )}
        {tasks.slice(0, 3).map((r) => (
          <p key={r.id}>
            {r.name} · {labels[r.kind]}
          </p>
        ))}
        {!tasks.length && (
          <p>
            {last
              ? "No active reminders in this batch."
              : "Waiting for the first scheduled check."}
          </p>
        )}
        <Link className="text-link" to={root + "/reminders"}>
          Review reminders
        </Link>
      </section>
    );
  const save: Save = async (payload) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const res = (await rpc(gym, payload)) as { result: string };
      setMessage(
        res.result === "changed"
          ? "The reminder changed. Review the updated queue."
          : res.result === "failed"
            ? "Batch failed. See processing history."
            : payload.action === "run"
              ? "Batch processed."
              : "Changes saved.",
      );
    } catch {
      setMessage(
        "Could not confirm this action. Check access, thresholds, consent and the latest status.",
      );
    } finally {
      await refetch();
      setBusy(false);
    }
  };
  const visible = data.items.filter((r) =>
    tab === "Inbox" ? r.state !== "snoozed" : r.state === "snoozed",
  );
  return (
    <div className="grid gap-4 [overflow-wrap:anywhere]">
      <div className="actions">
        <Link className="text-link" to={home(gym)}>
          Branch workspace
        </Link>
        {member && (
          <Link className="text-link" to={root + "/reminders"}>
            All reminders
          </Link>
        )}
      </div>
      <div>
        <small>
          {gym.branch} · {data.today} · {gym.timezone}
        </small>
        <h1>{member ? "Member reminders" : "Reminders"}</h1>
        <p>
          Review consent before manual follow-up. Approval sends no messages.
        </p>
      </div>
      {message && (
        <p role="status" className="card p-4">
          {message}
        </p>
      )}
      <fieldset className="grid gap-4 min-w-0" disabled={busy}>
        <div className="actions">
          {(member
            ? ["Inbox", "Snoozed", "History"]
            : ["Inbox", "Snoozed", "History", "Rules", "Freezes", "Processing"]
          ).map((t) => (
            <Button
              key={t}
              variant={tab === t ? "primary" : "outline"}
              onClick={() => {
                setMessage("");
                setTab(t);
              }}
            >
              {t}
            </Button>
          ))}
        </div>
        {!member && (
          <div className="actions">
            <Button variant="outline" onClick={() => save({ action: "run" })}>
              {last?.error_code
                ? "Retry batch"
                : last?.more
                  ? "Run next batch"
                  : "Run now"}
            </Button>
            <small>
              {last
                ? "Last batch " +
                  local(last.created_at) +
                  " · " +
                  last.processed +
                  " members"
                : "First run pending"}
            </small>
          </div>
        )}
        {last?.error_code && (
          <p role="alert">
            Processing failed · {last.error_code}. Retry scheduled for{" "}
            {local(last.next_at)}.
          </p>
        )}
        {["Inbox", "Snoozed"].includes(tab) && (
          <>
            {!visible.length && <p>No reminders here.</p>}
            {(offset > 0 || data.items.length === 50) && (
              <div className="actions">
                <Button
                  variant="outline"
                  disabled={!offset}
                  onClick={() => setOffset(offset - 50)}
                >
                  Previous
                </Button>
                <span>
                  Page {1 + offset / 50} · All active and snoozed tasks
                </span>
                <Button
                  variant="outline"
                  disabled={data.items.length < 50}
                  onClick={() => setOffset(offset + 50)}
                >
                  Next
                </Button>
              </div>
            )}
            {visible.map((r) => (
              <Reminder key={r.id} task={r} save={save} root={root} />
            ))}
          </>
        )}
        {tab === "History" && (
          <>
            <h2>Recent outcomes</h2>
            {data.history.length === 0 && <p>No completed reminders.</p>}
            {data.history.map((r) => (
              <p key={r.id} className="card p-4">
                {local(r.updated_at)} · {r.code} · {labels[r.kind]} ·{" "}
                {r.state === "done" ? "Contact recorded" : r.state}
              </p>
            ))}
          </>
        )}
        {tab === "Processing" && (
          <>
            <p>
              Local checks begin at 08:00. Each batch processes up to 25
              members. Failed batches retry automatically.
            </p>
            {data.runs.map((r) => (
              <section className="card editor" key={r.id}>
                <strong>
                  {local(r.created_at)} ·{" "}
                  {r.error_code ? "Failed" : "Completed"}
                </strong>
                <p>
                  {r.processed} members · {r.failures} consecutive failures{" "}
                  {r.error_code} · Next eligible {local(r.next_at)}
                </p>
              </section>
            ))}
          </>
        )}
        {tab === "Rules" && (
          <>
            <p>
              These settings apply across {gym.gym}. Changes apply on
              evaluation. Cooldown starts on dismissal or recorded contact.
              Unmarked days break absence streaks and can contribute to a gap in
              recorded visits.
            </p>
            {data.rules.map((r) => (
              <form
                key={JSON.stringify(r)}
                className="card editor"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void save({
                    action: "rule",
                    kind: r.kind,
                    enabled: f.has("enabled"),
                    threshold: f.get("threshold") ?? 0,
                    cooldown: f.get("cooldown"),
                  });
                }}
              >
                <h2>{labels[r.kind]}</h2>
                <label>
                  <input
                    type="checkbox"
                    name="enabled"
                    defaultChecked={r.enabled}
                  />{" "}
                  Enabled
                </label>
                <div className="actions">
                  {r.kind !== "due" && (
                    <label>
                      {["renew", "thaw"].includes(r.kind)
                        ? "Days before"
                        : r.kind === "overdue" || r.kind === "expired"
                          ? "Days after"
                          : "Eligible days"}
                      <Input
                        type="number"
                        name="threshold"
                        min={["expired", "thaw"].includes(r.kind) ? 0 : 1}
                        max={90}
                        required
                        defaultValue={r.threshold}
                      />
                    </label>
                  )}
                  <label>
                    Cooldown days
                    <Input
                      name="cooldown"
                      type="number"
                      required
                      min={1}
                      max={365}
                      defaultValue={r.cooldown}
                    />
                  </label>
                </div>
                <Button type="submit">Save rule</Button>
              </form>
            ))}
          </>
        )}
        {tab === "Freezes" && (
          <>
            <p>
              Planned dates generate alerts only. Resume memberships from the
              member profile.
            </p>
            {!data.frozen.length && <p>No frozen memberships.</p>}
            {data.frozen.map((f) => (
              <form
                key={f.id + f.version}
                className="card editor"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save({
                    action: "plan",
                    id: f.id,
                    version: f.version,
                    date: new FormData(e.currentTarget).get("date") || null,
                  });
                }}
              >
                <h2>
                  {f.name} · {f.code}
                </h2>
                <p>Frozen since {f.since}</p>
                <label>
                  Planned resume date
                  <Input
                    type="date"
                    name="date"
                    min={data.today}
                    defaultValue={f.date ?? ""}
                  />
                </label>
                <Button type="submit">Save planned date</Button>
              </form>
            ))}
          </>
        )}
      </fieldset>
    </div>
  );
}
