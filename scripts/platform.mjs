import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import console from "node:console";
export async function platform(db, { a, b, login, gym, other, branch }) {
  const admin = randomUUID();
  const run = async (action, data = {}) =>
    (
      await db.query("select public.gymos_platform($1) r", [
        JSON.stringify({ action, gym, ...data }),
      ])
    ).rows[0].r;
  const exportRows = (id = gym) =>
    db.query("select public.gymos_portability($1,'members',null) r", [id]);
  const contexts = async () =>
    (await db.query("select public.gymos_contexts() c")).rows[0].c.contexts;
  const analytics = () =>
    db.query('select public.gymos_analytics($1,$2,\'{"action":"summary"}\')', [
      gym,
      branch,
    ]);
  const deny = async (fn, code = "42501") => {
    await db.exec("savepoint must_fail");
    await assert.rejects(fn, (e) => e.code === code);
    await db.exec("rollback to must_fail");
  };
  await db.exec(
    `begin;reset role;insert into auth.users(id) values('${admin}');insert into gym_private.platform_admins(user_id) values('${admin}')`,
  );
  await login(a);
  await deny(() => run("overview"));
  await deny(() => run("activate"));
  await deny(() =>
    db.exec(`insert into gym_private.platform_admins(user_id) values('${a}')`),
  );
  await deny(() => run("account", { gym: other }));
  await deny(() => exportRows(other));
  const account = await run("account");
  assert.equal(account.status, "trial");
  assert.equal(account.plan.analytics, true);
  const ticket = await run("request", {
    topic: "billing",
    details: "Review plan",
  });
  await login(admin);
  assert.equal((await contexts()).length, 0);
  await deny(() => exportRows());
  await deny(analytics);
  const summary = await run("overview");
  assert.ok(summary.gyms.some((r) => r.id === gym));
  assert.ok(Number(summary.dbBytes) > 0);
  assert.equal(summary.plans.length, 3);
  const basic = summary.plans.find((p) => p.name === "Basic");
  await run("reply", {
    ...ticket,
    state: "resolved",
    reply: "Reviewed",
    version: 1,
  });
  const plan = await run("plan", {
    ...basic,
    id: undefined,
    name: "Small",
    members: 1,
    staff: 0,
    price_minor: 12345,
  });
  const inspect = () => run("inspect");
  const change = async (action, data = {}) =>
    run(action, {
      version: (await inspect()).subscription.version,
      reason: "Local test",
      ...data,
    });
  const period = {
    starts: account.subscription.starts,
    ends: account.subscription.ends,
    plan: plan.id,
    state: "active",
  };
  await change("subscribe", period);
  const payment = {
    key: randomUUID(),
    amount_minor: 12345,
    paid_on: account.today,
    method: "transfer",
  };
  assert.deepEqual(
    await run("payment", payment),
    await run("payment", payment),
  );
  await deny(() => run("payment", { ...payment, amount_minor: 1 }), "P0002");
  assert.equal((await inspect()).payments.length, 1);
  await run("plan", {
    ...basic,
    id: plan.id,
    name: "Small",
    members: 1,
    staff: 0,
    price_minor: 55500,
    version: 1,
  });
  assert.equal((await inspect()).subscription.price_minor, 12345);
  await login(a);
  assert.equal((await run("account")).cases[0].reply, "Reviewed");
  await deny(analytics);
  for (const name of ["qr", "reminders"])
    await deny(() =>
      db.query(
        "select public.gymos_" + name + '($1,$2,\'{"action":"read"}\')',
        [gym, branch],
      ),
    );
  await deny(
    () =>
      db.query("select public.gymos_team($1)", [
        JSON.stringify({
          action: "branch",
          name: "Other",
          code: "OTHER14",
          gym,
          branch,
        }),
      ]),
    "P0414",
  );
  await db.exec("reset role");
  await deny(
    () =>
      db.query(
        "insert into gym_private.members(gym_id,branch_id,name,code) values($1,$2,'Fixture','MAX')",
        [gym, branch],
      ),
    "P0414",
  );
  await deny(
    () =>
      db.query(
        "insert into gym_private.gym_users(gym_id,profile_id,role) values($1,$2,'trainer')",
        [gym, b],
      ),
    "P0414",
  );
  await login(admin);
  await change("subscribe", {
    ...period,
    starts: "2020-01-01",
    ends: "2020-02-01",
  });
  assert.equal((await inspect()).status, "expired");
  await login(a);
  assert.ok(!(await contexts()).some((c) => c.gymId === gym));
  assert.ok((await exportRows()).rows[0].r.length);
  await login(admin);
  await change("subscribe", { ...period, plan: account.plan.id });
  await change("suspend");
  await login(a);
  await deny(() => exportRows());
  await deny(analytics);
  assert.ok(!(await contexts()).some((c) => c.gymId === gym));
  await login(admin);
  await change("activate");
  await login(a);
  await analytics();
  const closure = await run("request", { topic: "closure", details: "Close" });
  await login(admin);
  await change("close", closure);
  assert.equal((await inspect()).status, "closed");
  assert.ok((await run("overview")).events.some((e) => e.action === "close"));
  await db.exec("rollback");
  await login(a);
  console.log(
    "Platform permission, price snapshot, idempotency, expiry, export, suspension, closure and quota checks passed",
  );
}
