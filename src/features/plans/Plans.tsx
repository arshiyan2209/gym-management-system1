import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button, Input, Confirm, Status, Loading } from "@/ui";
import { home, type Gym } from "../auth/client";
import {
  timeline,
  decimal,
  minor,
  read,
  request,
  nextStart,
  type Plan,
  type Term,
} from "./model";
type Props = { gym: Gym; branches: Gym[]; member?: string; userId: string };
type Save = (data: Record<string, unknown>) => Promise<void>;
const presets = [1, 3, 6, 12];
function Offer({
  plan: p,
  gym,
  branches,
  save,
  close,
}: {
  plan?: Plan;
  gym: Gym;
  branches: Gym[];
  save: Save;
  close: () => void;
}) {
  const [trial, setTrial] = useState(p?.trial ?? false);
  const [period, setPeriod] = useState(
    !p
      ? "1"
      : p.months && presets.includes(p.months)
        ? String(p.months)
        : "custom",
  );
  const [unit, setUnit] = useState(p?.months ? "months" : "days");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const field = (key: string) => String(data.get(key) ?? "").trim();
    void save({
      action: "save",
      plan: p?.id,
      version: p?.version,
      name: field("name"),
      description: field("description"),
      active: data.has("active"),
      trial,
      duration: period === "custom" ? field("duration") : period,
      unit: period === "custom" ? unit : "months",
      fee: trial ? "0" : minor(field("fee")),
      joining: trial ? "0" : minor(field("joining") || "0"),
      discount: trial ? 0 : field("discount") || 0,
      also: data.getAll("also"),
    });
  }
  return (
    <form className="card editor" onSubmit={submit}>
      <h2>{p ? "Edit plan" : "New plan"}</h2>
      <label>
        Plan name
        <Input
          name="name"
          required
          maxLength={120}
          pattern={".*\\S.*"}
          defaultValue={p?.name}
        />
      </label>
      <label>
        Description
        <Input
          name="description"
          maxLength={500}
          defaultValue={p?.description}
        />
      </label>
      <label>
        Duration
        <select
          className="field"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          {["Monthly", "Quarterly", "Half-yearly", "Annual"].map((name, i) => (
            <option key={name} value={presets[i]}>
              {name}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>
      </label>
      {period === "custom" && (
        <div className="actions">
          <label>
            Length
            <Input
              type="number"
              name="duration"
              min={1}
              max={unit === "days" ? 36500 : 120}
              required
              defaultValue={p?.months ?? p?.days ?? 7}
            />
          </label>
          <label>
            Unit
            <select
              className="field"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            >
              <option>days</option>
              <option>months</option>
            </select>
          </label>
        </div>
      )}
      <label>
        <input
          type="checkbox"
          checked={trial}
          onChange={(e) => setTrial(e.target.checked)}
        />{" "}
        Free trial
      </label>
      {!trial && (
        <>
          <label>
            Plan fee ({gym.currency})
            <Input
              name="fee"
              inputMode="decimal"
              required
              pattern={"[0-9]{1,9}([.][0-9]{1,2})?"}
              defaultValue={p && decimal(p.fee)}
            />
          </label>
          <label>
            Joining fee ({gym.currency}, first term only)
            <Input
              name="joining"
              inputMode="decimal"
              pattern={"[0-9]{1,9}([.][0-9]{1,2})?"}
              defaultValue={p && decimal(p.joining)}
            />
          </label>
          <label>
            Discount on each term (%)
            <Input
              name="discount"
              type="number"
              min={0}
              max={99}
              defaultValue={p?.discount ?? 0}
            />
          </label>
        </>
      )}
      <label>
        <input
          name="active"
          type="checkbox"
          defaultChecked={p?.active ?? true}
        />{" "}
        Active in {gym.branch}
      </label>
      {!p &&
        branches
          .filter(
            (b) =>
              b.gymId === gym.gymId &&
              b.branchId !== gym.branchId &&
              b.role !== "receptionist" &&
              ["owner", "manager"].includes(b.role),
          )
          .map((b) => (
            <label key={b.branchId}>
              <input name="also" type="checkbox" value={b.branchId} /> Also
              create an independent plan in {b.branch}
            </label>
          ))}
      <div className="actions">
        <Button type="submit">Save plan</Button>
        <Button type="button" variant="outline" onClick={close}>
          Discard
        </Button>
      </div>
    </form>
  );
}

function Enroll({
  plans,
  last,
  today,
  admin,
  save,
  gym,
}: {
  plans: Plan[];
  last?: Term;
  today: string;
  admin: boolean;
  save: Save;
  gym: Gym;
}) {
  const choices = plans.filter(
    (p) => p.active && (!last || admin || last.plan === p.id),
  );
  const [id, setId] = useState(last?.plan);
  const plan = choices.find((p) => p.id === id) ?? choices[0];
  if (last?.status === "Frozen")
    return <p>Resume or cancel the frozen term before renewing.</p>;
  if (!plan)
    return (
      <p>
        No eligible active plan. Contact a manager or review the plan catalogue.
      </p>
    );
  const min = nextStart(today, last);
  const change = last && last.plan !== plan.id;
  return (
    <form
      className="card editor"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = new FormData(e.currentTarget);
        void save({
          action: change ? fields.get("change") : last ? "renew" : "assign",
          plan: plan.id,
          version: plan.version,
          term: last?.id,
          start: fields.get("start"),
        });
      }}
    >
      <h2>{last ? "Renew or change plan" : "Assign membership"}</h2>
      <label>
        Membership plan
        <select
          className="field"
          value={plan.id}
          onChange={(e) => setId(e.target.value)}
        >
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <p>{plan.description}</p>
      <p>
        {plan.months ? plan.months + " months" : plan.days + " days"} ·{" "}
        {plan.trial
          ? "Free trial"
          : gym.currency +
            " " +
            decimal(plan.fee) +
            " less " +
            plan.discount +
            "%" +
            (last ? "" : " + " + decimal(plan.joining) + " joining fee")}
      </p>
      {change && (
        <label>
          Plan change
          <select className="field" name="change">
            <option value="upgrade">Upgrade</option>
            <option value="downgrade">Downgrade</option>
          </select>
        </label>
      )}
      <label>
        Start date
        <Input type="date" name="start" min={min} defaultValue={min} required />
      </label>
      <p>
        Paid terms are due on the start date. Expiry is the first day without
        coverage. A later start leaves a gap.
      </p>
      <Button type="submit">
        {change ? "Schedule change" : last ? "Renew membership" : "Assign plan"}
      </Button>
    </form>
  );
}
export default function Plans({ gym, branches, member, userId }: Props) {
  const [edit, setEdit] = useState<Plan | null>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["terms", userId, gym.gymId, gym.branchId, member],
    queryFn: () => read(gym, member),
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  });
  if (isPending) return <Loading />;
  if (isError || !data)
    return (
      <p role="alert">
        Membership records unavailable. Check branch access and reload.
      </p>
    );
  const save: Save = async (payload) => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await request(gym, { ...payload, member });
      setEdit(undefined);
      await refetch();
      setNotice("Changes saved.");
    } catch {
      setNotice(
        "Unable to save. Check plan name, fees and dates, then refresh to verify the latest record before retrying.",
      );
    } finally {
      setBusy(false);
    }
  };
  const admin = ["owner", "manager"].includes(gym.role);
  const root = "/g/" + gym.gymId + "/b/" + gym.branchId;
  const last = data.terms.find((t) => t.status !== "Cancelled");
  const money = (v: string) => gym.currency + " " + decimal(v);
  return (
    <div className="grid gap-5 [overflow-wrap:anywhere]">
      <div className="actions">
        <Link
          className="text-link"
          to={member ? root + "/members/" + member : home(gym)}
        >
          {member ? "Back to profile" : "Branch workspace"}
        </Link>
        <Link
          className="text-link"
          to={member ? root + "/plans" : root + "/members"}
        >
          {member ? "Membership plans" : "Members"}
        </Link>
      </div>
      <div>
        <small>
          {gym.branch} · {data.today} · {gym.timezone}
        </small>
        <h1>{member ? data.name : "Membership plans"}</h1>
        {member && <p>Joined {data.joined} · Membership history</p>}
      </div>
      {notice && (
        <p role="status" className="card p-4">
          {notice}
        </p>
      )}
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        {!member ? (
          <>
            {admin &&
              (edit === undefined ? (
                <Button
                  onClick={() => {
                    setNotice("");
                    setEdit(null);
                  }}
                >
                  Create plan
                </Button>
              ) : (
                <Offer
                  key={edit?.id ?? "new"}
                  plan={edit ?? undefined}
                  gym={gym}
                  branches={branches}
                  save={save}
                  close={() => setEdit(undefined)}
                />
              ))}
            {!data.plans.length && <p>No plans in this branch yet.</p>}
            {data.plans.map((p) => (
              <section key={p.id} className="card editor">
                <div className="actions">
                  <h2>{p.name}</h2>
                  <Status tone={p.active ? "green" : "neutral"}>
                    {p.active ? "Active" : "Inactive"}
                  </Status>
                </div>
                <p>{p.description}</p>
                <strong>
                  {p.trial ? "Free trial" : money(p.fee)} ·{" "}
                  {p.months ? p.months + " months" : p.days + " days"}
                </strong>
                <p>
                  {p.discount}% discount · {money(p.joining)} joining fee
                </p>
                {admin && edit === undefined && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEdit(p);
                      setNotice("");
                      window.scrollTo(0, 0);
                    }}
                  >
                    Edit plan
                  </Button>
                )}
              </section>
            ))}
          </>
        ) : (
          <>
            {!data.archived && (
              <Enroll
                key={last?.id + data.today + last?.version}
                plans={data.plans}
                last={last}
                today={data.today}
                gym={gym}
                admin={admin}
                save={save}
              />
            )}
            {!data.terms.length && <p>No membership history yet.</p>}
            {data.terms.map((t) => {
              const frozen = t.status === "Frozen";
              const current = ["Active", "Expiring soon"].includes(t.status);
              const s = t.snapshot;
              const actions = frozen
                ? ["resume", "cancel"]
                : current && last?.id === t.id
                  ? ["freeze", "cancel"]
                  : current || t.status === "Pending"
                    ? ["cancel"]
                    : [];
              return (
                <section key={t.id} className="card editor">
                  <div className="actions">
                    <h2>{t.name}</h2>
                    <Status tone={current ? "green" : "neutral"}>
                      {t.status}
                    </Status>
                  </div>
                  <strong>
                    {money(t.fee)} ·{" "}
                    {t.due ? "Payment due " + t.due : "No payment due"}
                  </strong>
                  <p>
                    Starts {t.start} ·{" "}
                    {frozen
                      ? "Expiry paused since freeze, previously"
                      : "Expires"}{" "}
                    {t.expiry}
                  </p>
                  {s.fee && (
                    <p>
                      {s.duration} {s.unit} · {money(s.fee)} less {s.discount}%
                      + {money(s.joining ?? "0")} joining fee. {s.description}
                    </p>
                  )}
                  <details>
                    <summary>Term history</summary>
                    {timeline(t, data.today).map((e, i) => (
                      <p key={i}>
                        {e.date} · {e.label}
                      </p>
                    ))}
                  </details>
                  {current && last?.id !== t.id && (
                    <p>Cancel queued terms before freezing this membership.</p>
                  )}
                  {admin && !data.archived && (
                    <div className="actions">
                      {actions.map((action) => (
                        <Confirm
                          key={action}
                          title={action + " membership?"}
                          message={
                            action === "cancel"
                              ? "End this term immediately. Other terms and financial records stay unchanged."
                              : action === "freeze"
                                ? "Pause access today until resumed."
                                : "Restore access today and extend expiry by frozen days."
                          }
                          trigger={
                            <Button variant="outline" className="capitalize">
                              {action}
                            </Button>
                          }
                          onConfirm={() =>
                            save({ action, term: t.id, version: t.version })
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </>
        )}
      </fieldset>
    </div>
  );
}
