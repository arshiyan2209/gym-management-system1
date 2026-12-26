import { useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { call, type Gym } from "../auth/client";
import { Button } from "@/ui";
import { money } from "../finance/model";
import "./team.css";

const s = z.string(),
  slot = z.object({
    specialty: s.nullable(),
    days: s.nullable(),
    start: s.nullable(),
    end: s.nullable(),
  });
const session = z.object({
  id: s,
  name: s,
  start: s,
  end: s,
  trainer: s.optional(),
});
const view = z.object({
  branches: z.array(z.object({ id: s, name: s, code: s })),
  invites: z.array(z.object({ id: s, email: s, branch: s, role: s })),
  staff: z.array(
    z.object({
      id: s,
      name: s,
      role: s,
      active: z.boolean(),
      collect: z.boolean(),
      grants: z.array(slot.extend({ id: s, branch: s })),
    }),
  ),
  sessions: z.array(session),
});
const inbox = z.array(
  z.object({ id: s, role: s, gym: s, branch: s, expires: s }),
);
const training = z.array(slot.extend({ sessions: z.array(session) }));
const totals = z.object({ cash: s, spend: s, due: s });
type Data = Record<string, unknown>;
function rpc(action: string, g?: Gym, data: Data = {}) {
  return call("gymos_team", {
    p_data: { ...data, action, gym: g?.gymId, branch: g?.branchId },
  });
}
function Roles({ role = "trainer" }: { role?: string }) {
  return (
    <label>
      Role
      <select name="role" defaultValue={role}>
        {["trainer", "manager", "receptionist", "authorized"].map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
    </label>
  );
}
function useChange(g?: Gym) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ action, ...data }: Data) => rpc(String(action), g, data),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["identity"] });
      await cache.invalidateQueries({ queryKey: ["team"] });
    },
  });
}
function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}
export function Invitations({ userId }: { userId: string }) {
  const q = useQuery({
    queryKey: ["team", userId, "inbox"],
    queryFn: async () => inbox.parse(await rpc("inbox")),
    retry: false,
    staleTime: 0,
  });
  const save = useChange();
  return (
    <>
      {q.data?.map((i) => (
        <form
          className="card editor team"
          key={i.id}
          onSubmit={(e) =>
            save.mutate({
              action: "accept",
              id: i.id,
              name: fields(e).get("name"),
            })
          }
        >
          <h2>
            Join {i.gym} · {i.branch}
          </h2>
          <p>
            Role {i.role} · expires {new Date(i.expires).toLocaleString()}. Only
            accept an invitation you recognize.
          </p>
          <label>
            Your staff name
            <input name="name" required maxLength={120} />
          </label>
          <Button type="submit" disabled={save.isPending}>
            Accept invitation
          </Button>
          {save.isError && (
            <p role="alert">
              Unable to accept. Check your invitation with the gym owner.
            </p>
          )}
        </form>
      ))}
      {save.isSuccess && (
        <a className="text-link" href="/select">
          Open assigned branches
        </a>
      )}
    </>
  );
}
function Calendar({
  sessions,
  cancel,
}: {
  sessions: z.infer<typeof session>[];
  cancel?: (id: string) => void;
}) {
  return sessions.length ? (
    sessions.map((item) => (
      <p key={item.id}>
        {item.start.replace("T", " ")} – {item.end.slice(11)} · {item.name}{" "}
        {cancel && (
          <Button variant="outline" onClick={() => cancel(item.id)}>
            Cancel session
          </Button>
        )}
      </p>
    ))
  ) : (
    <p>No upcoming sessions</p>
  );
}
export default function Team({ gym: g, userId }: { gym: Gym; userId: string }) {
  const [open, setOpen] = useState(false);
  const key = ["team", userId, g.gymId, g.branchId, g.role];
  const owner = g.role === "owner";
  const q = useQuery({
    queryKey: [...key, "read"],
    enabled: open && owner,
    queryFn: async () => view.parse(await rpc("read", g)),
    staleTime: 0,
  });
  const agenda = useQuery({
    queryKey: [...key, "training"],
    enabled: open && !owner,
    queryFn: async () => training.parse(await rpc("training", g)),
    staleTime: 0,
  });
  const save = useChange(g);
  const report = useMutation({
    mutationFn: async (data: Data) =>
      totals.parse(await rpc("report", g, data)),
  });
  const x = q.data;
  function submit(action: string, id?: string) {
    return (event: FormEvent<HTMLFormElement>) => {
      const f = fields(event);
      save.mutate({
        ...Object.fromEntries(f),
        action,
        id,
        branches: f.getAll("branches"),
        collect: f.has("collect"),
        active: f.has("active"),
      });
    };
  }
  return (
    <details
      className="team card"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>{owner ? "Team & branches" : "My training schedule"}</summary>
      {q.isError || agenda.isError ? (
        <p role="alert">Unable to verify branch access.</p>
      ) : (
        <>
          {agenda.data?.map((a) => (
            <section key="availability">
              <h3>{a.specialty ?? "Trainer"}</h3>
              <p>
                {a.days
                  ? "Days (Mon 1 to Sun 7) " +
                    a.days +
                    " · " +
                    a.start +
                    " – " +
                    a.end
                  : "Availability pending"}{" "}
                · {g.timezone}
              </p>
              <Calendar sessions={a.sessions} />
            </section>
          ))}
          {x && (
            <>
              {g.analytics !== false && (
                <>
                  <h3>All branches · {g.currency}</h3>
                  <form
                    onSubmit={(e) =>
                      report.mutate(Object.fromEntries(fields(e)))
                    }
                  >
                    <label>
                      Report start
                      <input type="date" name="from" required />
                    </label>
                    <label>
                      Report end
                      <input type="date" name="to" required />
                    </label>
                    <Button type="submit" disabled={report.isPending}>
                      Consolidate
                    </Button>
                  </form>
                  {report.data && (
                    <p>
                      Collections {money(report.data.cash)} · expenses{" "}
                      {money(report.data.spend)} · net{" "}
                      {money(
                        BigInt(report.data.cash) - BigInt(report.data.spend),
                      )}{" "}
                      · currently due {money(report.data.due)}
                    </p>
                  )}
                  {report.isError && (
                    <p>Check dates. Maximum 366 days through today.</p>
                  )}
                </>
              )}
              <h3>Branches</h3>
              <p>
                Use Switch gym to open a branch. Set operating hours in its
                Attendance page.
              </p>
              {[...x.branches, { id: "", name: "", code: "" }].map((b) => (
                <form
                  key={b.id + b.name + b.code}
                  onSubmit={submit("branch", b.id || undefined)}
                >
                  <label>
                    Branch name
                    <input
                      required
                      name="name"
                      maxLength={120}
                      defaultValue={b.name}
                    />
                  </label>
                  <label>
                    Branch code
                    <input
                      required
                      name="code"
                      maxLength={32}
                      defaultValue={b.code}
                    />
                  </label>
                  <Button type="submit" variant="outline">
                    {b.id ? "Save branch" : "Create branch"}
                  </Button>
                </form>
              ))}
              <h3>Invite to {g.branch}</h3>
              <p>
                Ask the employee to sign in with this verified email within 72
                hours. Invitations appear in the app. Payment recording starts
                disabled.
              </p>
              <form onSubmit={submit("invite")}>
                <label>
                  Employee email
                  <input type="email" name="email" required />
                </label>
                <Roles />
                <Button type="submit">Invite employee</Button>
              </form>
              {x.invites.map((i) => (
                <p key={i.id}>
                  {i.email} · {i.role} ·{" "}
                  {x.branches.find((b) => b.id === i.branch)?.name}{" "}
                  <Button
                    variant="outline"
                    onClick={() => save.mutate({ action: "revoke", id: i.id })}
                  >
                    Revoke invite
                  </Button>
                </p>
              ))}
              <h3>Staff access</h3>
              <p>
                Roles apply across assigned branches. Removing trainer access
                clears affected member assignments. Keep at least one branch
                selected.
              </p>
              {x.staff.map((u) => {
                const t = u.grants.find((a) => a.branch === g.branchId);
                return (
                  <details key={JSON.stringify(u)}>
                    <summary>
                      {u.name} · {u.role} ·{" "}
                      {u.active ? "Active" : "Deactivated"}
                    </summary>
                    <form onSubmit={submit("staff", u.id)}>
                      <Roles role={u.role} />
                      <label>
                        <input
                          name="active"
                          type="checkbox"
                          defaultChecked={u.active}
                        />{" "}
                        Active account
                      </label>
                      <label>
                        <input
                          name="collect"
                          type="checkbox"
                          defaultChecked={u.collect}
                        />{" "}
                        Record payments (manager or receptionist)
                      </label>
                      <fieldset>
                        <legend>Allowed branches</legend>
                        {x.branches.map((b) => (
                          <label key={b.id}>
                            <input
                              type="checkbox"
                              name="branches"
                              value={b.id}
                              defaultChecked={u.grants.some(
                                (a) => a.branch === b.id,
                              )}
                            />{" "}
                            {b.name}
                          </label>
                        ))}
                      </fieldset>
                      <Button type="submit">Save access</Button>
                    </form>
                    {t && u.role === "trainer" && u.active && (
                      <>
                        <h3>Trainer profile · {g.branch}</h3>
                        <form onSubmit={submit("availability", t.id)}>
                          <label>
                            Specializations
                            <input
                              name="specialty"
                              required
                              maxLength={160}
                              defaultValue={t.specialty ?? ""}
                            />
                          </label>
                          <label>
                            Workdays (Mon 1 to Sun 7)
                            <input
                              name="days"
                              required
                              pattern="[1-7]{1,7}"
                              defaultValue={t.days ?? "12345"}
                            />
                          </label>
                          <label>
                            Available from
                            <input
                              type="time"
                              name="start"
                              required
                              defaultValue={t.start ?? "09:00"}
                            />
                          </label>
                          <label>
                            Available until
                            <input
                              type="time"
                              name="end"
                              required
                              defaultValue={t.end ?? "17:00"}
                            />
                          </label>
                          <Button type="submit">Save availability</Button>
                        </form>
                        <p>
                          Assign this trainer in the member editor before
                          booking. Times use {g.timezone}.
                        </p>
                        <form onSubmit={submit("book", t.id)}>
                          <label>
                            Assigned member ID
                            <input name="code" required />
                          </label>
                          <label>
                            Session start
                            <input
                              type="datetime-local"
                              name="start"
                              required
                            />
                          </label>
                          <label>
                            Minutes
                            <input
                              type="number"
                              min={1}
                              max={240}
                              required
                              name="minutes"
                              defaultValue={60}
                            />
                          </label>
                          <Button
                            type="submit"
                            disabled={!t.days || save.isPending}
                          >
                            Book session
                          </Button>
                        </form>
                      </>
                    )}
                  </details>
                );
              })}
              <h3>Upcoming sessions · {g.branch}</h3>
              <Calendar
                sessions={x.sessions}
                cancel={(id) => save.mutate({ action: "cancel", id })}
              />
              {save.isError && (
                <p role="alert">
                  Change rejected. Check branch codes, access, member assignment
                  and available hours.
                </p>
              )}
              {save.isSuccess && <p role="status">Team changes saved</p>}
            </>
          )}
          {(q.isLoading || agenda.isLoading) && <p>Loading…</p>}
        </>
      )}
    </details>
  );
}
