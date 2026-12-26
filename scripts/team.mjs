import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import console from "node:console";
export async function team(
  db,
  { a, b, gym, branch, member, login, otherBranch },
) {
  const user = randomUUID(),
    email = "coach@example.test";
  const rpc = async (action, data = {}) =>
    (
      await db.query("select public.gymos_team($1) r", [
        JSON.stringify({ gym, branch, action, ...data }),
      ])
    ).rows[0].r;
  async function deny(fn) {
    await db.exec("savepoint rejection");
    await assert.rejects(fn);
    await db.exec("rollback to rejection");
  }
  await db.exec(
    `begin;reset role; insert into auth.users(id,email) values('${user}','${email}')`,
  );
  await login(a);
  const second = (await rpc("branch", { name: "West", code: "WEST" })).id;
  assert.equal((await rpc("report")).cash, "9500");
  await deny(() => rpc("invite", { email, role: "owner" }));
  const expired = await rpc("invite", { email, role: "trainer" });
  await db.exec(
    `reset role;update gym_private.invitations set expires=now()-interval '1 hour' where id='${expired.id}'`,
  );
  await login(user);
  await deny(() => rpc("accept", expired));
  await login(a);
  const old = await rpc("invite", { email, role: "trainer" });
  await rpc("revoke", old);
  const invite = await rpc("invite", { email, role: "trainer" });
  await login(b);
  await deny(() => rpc("accept", invite));
  await login(user);
  assert.equal((await rpc("inbox")).length, 1);
  await deny(() => rpc("accept", old));
  await rpc("accept", { ...invite, name: "Coach", role: "owner" });
  await deny(() => rpc("accept", invite));
  await deny(() => rpc("read"));
  await deny(() => rpc("report"));
  await deny(() => rpc("training", { branch: second }));
  await login(a);
  const coach = (await rpc("read")).staff.find((s) => s.name === "Coach");
  const id = coach.grants[0].id;
  const edit = {
    id: coach.id,
    role: "trainer",
    branches: [branch],
    active: true,
  };
  await deny(() => rpc("staff", { ...edit, role: "owner" }));
  await deny(() => rpc("staff", { ...edit, branches: [otherBranch] }));
  await rpc("availability", {
    id,
    specialty: "Strength",
    days: "1234567",
    start: "07:00",
    end: "18:00",
  });
  await db.exec("reset role");
  const { code } = (
    await db.query(
      "update gym_private.members set trainer_grant_id=$1 where id=$2 returning code",
      [id, member],
    )
  ).rows[0];
  await login(a);
  const booking = {
    id,
    code,
    start:
      new Date(Date.now() + 86400000 * 21).toISOString().slice(0, 10) +
      "T11:00",
    minutes: 45,
  };
  await rpc("book", booking);
  await deny(() => rpc("book", booking));
  await login(user);
  assert.equal((await rpc("training"))[0].sessions.length, 1);
  const directory = async () =>
    (
      await db.query("select public.gymos_directory($1,$2,'{}') d", [
        gym,
        branch,
      ])
    ).rows[0].d.items;
  const assigned = await directory();
  assert.deepEqual(
    assigned.map((i) => i.code),
    [code],
  );
  assert.equal("phone" in assigned[0], false);
  const coachCall = async (action, extra = {}) =>
    (
      await db.query("select public.gymos_coach($1,$2,$3) r", [
        gym,
        branch,
        JSON.stringify({ action, code, ...extra }),
      ])
    ).rows[0].r;
  await deny(() => coachCall("consent", { confirmed: true }));
  await deny(() => coachCall("progress", { kg: 65 }));
  await deny(() => coachCall("read", { code: "unassigned" }));
  await coachCall("request");
  await login(a);
  await coachCall("consent", { confirmed: true });
  const pending = (await coachCall("read")).records.find(
    (r) => r.kind === "freeze",
  );
  await deny(() => coachCall("diet", { body: "Sample" }));
  await login(user);
  await deny(() => coachCall("approve", pending));
  await deny(() => coachCall("progress", { kg: -1 }));
  await coachCall("progress", { kg: 60, waist: 80 });
  await coachCall("diet", { body: "Member supplied meal schedule" });
  await coachCall("workout", { body: "Session A" });
  assert.equal((await coachCall("read")).records.length, 5);
  await login(a);
  await coachCall("approve", pending);
  await deny(() => coachCall("approve", pending));
  await coachCall("withdraw");
  await login(user);
  assert.equal((await coachCall("read")).records.length, 1);
  await deny(() => coachCall("workout", { body: "X" }));
  await deny(() => rpc("staff", edit));
  await login(a);
  await rpc("staff", { ...edit, branches: [branch, second] });
  await login(user);
  assert.equal((await rpc("training", { branch: second })).length, 1);
  await login(a);
  await rpc("staff", { ...edit, active: false });
  await login(user);
  await deny(() => rpc("training"));
  assert.equal(
    (await db.query("select public.gymos_contexts() c")).rows[0].c.contexts
      .length,
    0,
  );
  await deny(directory);
  for (const collect of [false, true]) {
    await login(a);
    await rpc("staff", { ...edit, role: "receptionist", collect });
    await login(user);
    assert.equal(
      (await db.query("select public.gymos_contexts() c")).rows[0].c.contexts[0]
        .collect,
      collect,
    );
    await db.exec("reset role");
    assert.equal(
      (
        await db.query(
          "select gym_private.actor($1,$2,'finance.collect') is not null ok",
          [gym, branch],
        )
      ).rows[0].ok,
      collect,
    );
  }
  await db.exec("rollback");
  await login(a);
  console.log(
    "Team invitations, branch grants, booking, reports and revocation passed",
  );
}
