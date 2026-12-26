import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { z } from "zod";
import { Button } from "@/ui";
import { call } from "../auth/client";
import {
  account,
  overview,
  options,
  inr,
  paise,
  type Plan,
  type Account,
} from "./model";
import "./platform.css";

type Data = Record<string, unknown>;
const rpc = (action: string, data: Data = {}) =>
  call("gymos_platform", { p_data: { ...data, action } });
const zero = "00000000-0000-0000-0000-000000000000";
async function download(gym: string) {
  const archive: Data = {};
  for (const kind of [
    "members",
    "memberships",
    "invoices",
    "payments",
    "adjustments",
    "attendance_records",
  ]) {
    const rows: Data[] = [];
    let after = zero;
    for (;;) {
      const data = await call("gymos_portability", {
        p_gym: gym,
        p_kind: kind,
        p_after: after,
      });
      const batch = z.array(z.looseObject({ id: z.uuid() })).parse(data);
      rows.push(...batch);
      if (batch.length < 500) break;
      after = batch[batch.length - 1].id;
    }
    archive[kind] = rows;
  }
  const a = document.createElement("a");
  a.download = "gym-" + gym + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(archive)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function useSave() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ action, ...data }: Data) => {
      if (data.rupees !== undefined) {
        data[action === "payment" ? "amount_minor" : "price_minor"] = paise(
          String(data.rupees),
        );
        delete data.rupees;
      }
      return rpc(String(action), data);
    },
    retry: false,
    networkMode: "always",
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["commerce"] }),
        cache.invalidateQueries({ queryKey: ["identity"] }),
      ]);
    },
  });
}
type Save = ReturnType<typeof useSave>;
function Result({ save }: { save: Save }) {
  return save.isPending ? (
    <p role="status">Saving…</p>
  ) : save.isSuccess ? (
    <p role="status">Saved</p>
  ) : save.isError ? (
    <p role="alert">
      Unable to confirm the change. Refresh and check access, current records
      and input before retrying.
    </p>
  ) : null;
}
function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
}
function Price({ value }: { value: number }) {
  return (
    <label>
      Amount (INR)
      <input
        required
        type="number"
        step="0.01"
        min="0"
        max="21474836.47"
        name="rupees"
        defaultValue={(value / 100).toFixed(2)}
      />
    </label>
  );
}
function PlanEditor({ p }: { p?: Plan }) {
  const save = useSave();
  return (
    <details>
      <summary>
        {p ? p.name + " · " + inr(p.price_minor) + " / month" : "Create plan"}
      </summary>
      <form
        key={p?.version}
        onSubmit={(e) => {
          const data = values(e);
          if (
            p &&
            !window.confirm(
              "Feature and limit changes affect existing gyms immediately. Save this plan?",
            )
          )
            return;
          save.mutate({
            ...data,
            id: p?.id,
            version: p?.version,
            action: "plan",
            qr: !!data.qr,
            analytics: !!data.analytics,
            reminders: !!data.reminders,
            trial_days: data.trial_days ?? 0,
          });
        }}
      >
        <label>
          Plan name
          <input required maxLength={60} name="name" defaultValue={p?.name} />
        </label>
        <Price value={p?.price_minor ?? 0} />
        {(["members", "branches", "staff"] as const).map((k) => (
          <label key={k}>
            Maximum {k}
            <input
              type="number"
              min={k === "staff" ? 0 : 1}
              required
              name={k}
              defaultValue={p?.[k]}
            />
          </label>
        ))}
        {(["qr", "reminders", "analytics"] as const).map((k) => (
          <label key={k}>
            <input name={k} type="checkbox" defaultChecked={p?.[k]} />{" "}
            {k === "qr" ? "QR attendance" : k}
          </label>
        ))}
        {!!p?.trial_days && (
          <label>
            New gym trial days
            <input
              type="number"
              min={1}
              max={365}
              name="trial_days"
              required
              defaultValue={p.trial_days}
            />
          </label>
        )}
        <Button type="submit" disabled={save.isPending}>
          Save plan
        </Button>
      </form>
      <Result save={save} />
    </details>
  );
}
function Reason() {
  return (
    <label>
      Audit reason
      <input
        name="reason"
        required
        maxLength={180}
        placeholder="No personal information"
      />
    </label>
  );
}
function AdminActions({ x, plans }: { x: Account; plans: Plan[] }) {
  const save = useSave();
  const key = useRef(crypto.randomUUID());
  const sub = x.subscription;
  const send = (action: string, data: Data) =>
    save.mutate({ action, gym: x.id, version: sub.version, ...data });
  return (
    <>
      <details>
        <summary>Change subscription</summary>
        <form key={sub.version} onSubmit={(e) => send("subscribe", values(e))}>
          <label>
            Plan
            <select name="plan" defaultValue={x.plan.id}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {inr(p.price_minor)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Subscription state
            <select name="state" defaultValue={sub.state}>
              <option>trial</option>
              <option>active</option>
              <option>paused</option>
            </select>
          </label>
          <label>
            Start
            <input
              required
              type="date"
              name="starts"
              defaultValue={sub.starts}
            />
          </label>
          <label>
            First day without access
            <input required type="date" name="ends" defaultValue={sub.ends} />
          </label>
          <Reason />
          <p>
            Saving uses the current plan price. Payments are recorded
            separately.
          </p>
          <Button type="submit" disabled={save.isPending}>
            Update subscription
          </Button>
        </form>
      </details>
      <details>
        <summary>Record manual subscription payment</summary>
        <p>
          Record a payment already received. No bank verification or automatic
          renewal. Never enter payment credentials.
        </p>
        <form
          onSubmit={(e) => {
            const data = values(e);
            const form = e.currentTarget;
            if (
              window.confirm(
                "Record INR " +
                  data.rupees +
                  " for " +
                  x.name +
                  "? This entry is permanent.",
              )
            )
              save.mutate(
                { ...data, gym: x.id, key: key.current, action: "payment" },
                {
                  onSuccess: () => {
                    key.current = crypto.randomUUID();
                    form.reset();
                  },
                },
              );
          }}
        >
          <Price value={sub.price_minor} />
          <label>
            Paid on
            <input
              name="paid_on"
              type="date"
              required
              defaultValue={x.today}
              max={x.today}
            />
          </label>
          <label>
            Method
            <select name="method">
              <option>cash</option>
              <option>upi</option>
              <option>transfer</option>
              <option>other</option>
            </select>
          </label>
          <Button type="submit" disabled={save.isPending}>
            Record payment
          </Button>
        </form>
      </details>
      <details>
        <summary>{x.suspended ? "Activate gym" : "Suspend gym"}</summary>
        <form
          onSubmit={(e) => {
            const data = values(e);
            if (window.confirm("Change access for " + x.name + "?"))
              send(x.suspended ? "activate" : "suspend", data);
          }}
        >
          <Reason />
          <Button type="submit" disabled={save.isPending}>
            Confirm access change
          </Button>
        </form>
      </details>
      <Result save={save} />
    </>
  );
}
function Support({ x, admin }: { x: Account; admin: boolean }) {
  const save = useSave();
  return (
    <section>
      <h3>Support requests</h3>
      <p>
        Use operational details only. Exclude member, medical and banking
        information.
      </p>
      {!admin && (
        <form
          onSubmit={(e) => {
            const data = values(e);
            const form = e.currentTarget;
            if (
              data.topic === "closure" &&
              !window.confirm(
                "Export records before closure. Request closure and loss of workspace access?",
              )
            )
              return;
            save.mutate(
              { ...data, gym: x.id, action: "request" },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          <label>
            Topic
            <select name="topic">
              {["billing", "access", "technical", "export", "closure"].map(
                (t) => (
                  <option key={t}>{t}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Details
            <textarea name="details" required maxLength={500} />
          </label>
          <Button type="submit" disabled={save.isPending}>
            Request support
          </Button>
        </form>
      )}
      {!x.cases.length && <p>No requests</p>}
      {x.cases.map((c) => (
        <details key={c.id}>
          <summary>
            {c.topic} · {c.state} · {c.created_at.slice(0, 10)}
          </summary>
          <p>{c.details}</p>
          <p>{c.reply}</p>
          {admin && c.state !== "resolved" && (
            <>
              <form
                onSubmit={(e) =>
                  save.mutate({
                    ...values(e),
                    action: "reply",
                    id: c.id,
                    version: c.version,
                    gym: x.id,
                  })
                }
              >
                <label>
                  Status
                  <select name="state">
                    <option>working</option>
                    <option>resolved</option>
                  </select>
                </label>
                <label>
                  Response
                  <textarea required name="reply" maxLength={500} />
                </label>
                <Button type="submit" disabled={save.isPending}>
                  Save response
                </Button>
              </form>
              {c.topic === "closure" && x.status !== "closed" && (
                <form
                  onSubmit={(e) => {
                    const data = values(e);
                    if (
                      window.confirm(
                        "Close " +
                          x.name +
                          " and disable access permanently? Confirm export arrangements first.",
                      )
                    )
                      save.mutate({
                        ...data,
                        action: "close",
                        gym: x.id,
                        id: c.id,
                        version: x.subscription.version,
                      });
                  }}
                >
                  <Reason />
                  <Button
                    variant="outline"
                    type="submit"
                    disabled={save.isPending}
                  >
                    Close gym account
                  </Button>
                </form>
              )}
            </>
          )}
        </details>
      ))}
      <Result save={save} />
    </section>
  );
}
function Detail({
  id,
  uid,
  plans,
}: {
  id: string;
  uid: string;
  plans?: Plan[];
}) {
  const admin = !!plans;
  const q = useQuery({
    queryKey: ["commerce", uid, admin, id],
    queryFn: async () =>
      account.parse(await rpc(admin ? "inspect" : "account", { gym: id })),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const file = useMutation({
    mutationFn: () => download(id),
    networkMode: "always",
  });
  if (q.isError)
    return <p role="alert">Account unavailable. Verify access and refresh.</p>;
  const x = q.data;
  if (!x) return <p>Loading account…</p>;
  const p = x.plan;
  return (
    <section className="card">
      <h2>{x.name}</h2>
      <p>{x.id}</p>
      <h3>
        {p.name} · {x.status}
        {x.suspended ? " · access suspended" : ""}
      </h3>
      <p>
        {inr(x.subscription.price_minor)} per month · {x.subscription.starts}{" "}
        until {x.subscription.ends} (exclusive, India time)
      </p>
      <p>
        {x.members}/{p.members} members · {x.branches}/{p.branches} branches ·{" "}
        {x.staff}/{p.staff} staff
      </p>
      <p>
        Core management{p.qr ? " · QR attendance" : ""}
        {p.reminders ? " · Reminders" : ""}
        {p.analytics ? " · Analytics" : ""}
      </p>
      <p>
        WhatsApp · {x.opened} opened · {x.sent} manually confirmed
      </p>
      {plans && x.status !== "closed" && <AdminActions x={x} plans={plans} />}
      {!admin && !x.suspended && (
        <>
          <Button
            variant="outline"
            disabled={file.isPending}
            onClick={() => {
              if (
                window.confirm(
                  "Download sensitive operational data? Keep the file private.",
                )
              )
                file.mutate();
            }}
          >
            Export gym records
          </Button>
          {file.isError && (
            <p role="alert">Could not export. Check access and reconnect.</p>
          )}
        </>
      )}
      <details>
        <summary>Manual payment history · latest 100</summary>
        {!x.payments.length && <p>No payments recorded</p>}
        {x.payments.map((r) => (
          <p key={r.id}>
            {r.paid_on} · {inr(r.amount_minor)} · {r.method} · {r.id}
          </p>
        ))}
      </details>
      <Support x={x} admin={admin} />
    </section>
  );
}
export default function Platform({
  uid,
  admin,
}: {
  uid: string;
  admin: boolean;
}) {
  const [id, select] = useState("");
  const [offset, page] = useState(0);
  const q = useQuery({
    queryKey: ["commerce", uid, admin, "list", offset],
    queryFn: async () =>
      admin
        ? overview.parse(await rpc("overview", { offset }))
        : options.parse(await rpc("accounts")),
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });
  if (q.isError)
    return (
      <section className="card editor">
        <h1>Access unavailable</h1>
        <Link to="/dashboard">Return to workspace</Link>
      </section>
    );
  const data = q.data;
  if (!data) return <p>Checking access…</p>;
  if (Array.isArray(data))
    return (
      <article className="commerce">
        <h1>Subscription & support</h1>
        {data.length ? (
          <>
            <label>
              Organization
              <select
                value={id || data[0].id}
                onChange={(e) => select(e.target.value)}
              >
                {data.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <Detail uid={uid} key={id || data[0].id} id={id || data[0].id} />
          </>
        ) : (
          <p>No owner accounts</p>
        )}
      </article>
    );
  return (
    <article className="commerce">
      <h1>Platform administration</h1>
      {id ? (
        <>
          <Button
            variant="outline"
            onClick={() => {
              select("");
              void q.refetch();
            }}
          >
            All gyms
          </Button>
          <Detail uid={uid} key={id} id={id} plans={data.plans} />
        </>
      ) : (
        <>
          <dl>
            {Object.entries({
              Organizations: data.total,
              "Access enabled": data.active,
              "New · 30 days": data.onboarded,
              Branches: data.branches,
              Members: data.members,
              "Open requests": data.pending,
              "WhatsApp opened": data.opened,
              "Confirmed sent": data.sent,
              "Database MiB": (Number(data.dbBytes) / 1048576).toFixed(1),
              "DB connections": data.connections + " / " + data.maxConnections,
            }).map(([label, v]) => (
              <div className="card" key={label}>
                <dt>{label}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <section className="card">
            <h2>Gym organizations</h2>
            {!data.gyms.length && <p>No gyms on this page</p>}
            {data.gyms.map((g) => (
              <button className="org" key={g.id} onClick={() => select(g.id)}>
                <strong>
                  {g.name} · joined {g.created_at.slice(0, 10)}
                </strong>
                <span>
                  {g.plan} · {g.suspended ? "Suspended · " : ""}
                  {g.status} · ends {g.ends} · {g.tickets} open
                </span>
              </button>
            ))}
            <div className="actions">
              <Button
                variant="outline"
                disabled={!offset}
                onClick={() => page(offset - 25)}
              >
                Previous
              </Button>
              Page {offset / 25 + 1}
              <Button
                variant="outline"
                disabled={offset + 25 >= data.total}
                onClick={() => page(offset + 25)}
              >
                Next
              </Button>
            </div>
          </section>
          <section className="card">
            <h2>Subscription plans</h2>
            {data.plans.map((p) => (
              <PlanEditor key={p.id} p={p} />
            ))}
            <PlanEditor />
          </section>
          <details className="card">
            <summary>Platform audit · latest 50 events</summary>
            {data.events.map((e, i) => (
              <p key={i}>
                {e.created_at} · {e.action} · actor {e.actor} ·{" "}
                {e.gym_id ?? e.target} {JSON.stringify(e.detail)}
              </p>
            ))}
          </details>
        </>
      )}
    </article>
  );
}
