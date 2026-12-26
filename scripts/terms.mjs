import { team } from "./team.mjs";
import { analytics } from "./analytics.mjs";
import { communication } from "./communication.mjs";
import { reminders } from "./reminders.mjs";
import { qr } from "./qr.mjs";
import { attendance } from "./attendance.mjs";
import { finance } from "./finance.mjs";
import assert from "node:assert/strict";
import console from "node:console";
export async function terms(
  db,
  { a, b, gym, branch, other, otherBranch, login },
) {
  await login(a);
  const rpc = async (data, br = branch) =>
    (
      await db.query("select public.gymos_terms($1,$2,$3) result", [
        gym,
        br,
        JSON.stringify(data),
      ])
    ).rows[0].result;
  const member = (
    await db.query("select public.gymos_members_write($1,$2,'create',$3) id", [
      gym,
      branch,
      JSON.stringify([
        { name: "Renewal test", joined: "2024-01-01", phone: "+919876500000" },
      ]),
    ])
  ).rows[0].id;
  const read = () => rpc({ action: "read", member });
  const save = {
    action: "save",
    name: "Calendar",
    duration: 1,
    unit: "months",
    fee: "10000",
    discount: 10,
    joining: "500",
    active: true,
    trial: false,
  };
  await assert.rejects(rpc({ ...save, also: [otherBranch] }));
  assert.equal((await read()).plans.length, 0);
  await rpc(save);
  const {
    today,
    plans: [p],
  } = await read();
  const assign = { action: "assign", member, plan: p.id, version: p.version };
  await assert.rejects(rpc({ ...assign, start: "2024-02-30" }));
  const id = (await rpc(assign)).id;
  await communication(db, {
    a,
    b,
    gym,
    branch,
    login,
    member,
    other,
    otherBranch,
  });
  await reminders(db, {
    a,
    b,
    gym,
    branch,
    login,
    member,
    other,
    otherBranch,
    id,
  });
  await attendance(db, {
    a,
    b,
    gym,
    branch,
    login,
    member,
    other,
    otherBranch,
    id,
  });
  await qr(db, { a, b, gym, branch, login, member, other, otherBranch });
  await finance(db, { a, b, gym, branch, login, member, other, otherBranch });
  await team(db, { a, b, gym, branch, member, login, otherBranch });
  await analytics(db, { a, b, login, gym, branch, member, other, otherBranch });
  const change = async (action, t = id) =>
    rpc({
      action,
      member,
      term: t,
      version: (await read()).terms.find((x) => x.id === t).version,
    });
  await change("freeze");
  assert.equal((await read()).terms[0].status, "Frozen");
  await assert.rejects(rpc({ ...assign, term: id, action: "renew" }));
  await db.exec(
    `reset role;update gym_private.memberships set start_date=start_date-3,days=days+3,frozen_on=frozen_on-3 where id='${id}'`,
  );
  await login(a);
  const end = (await read()).terms[0].expiry;
  await change("resume");
  assert.equal(
    Date.parse((await read()).terms[0].expiry) - Date.parse(end),
    3 * 86400000,
  );
  await rpc({ ...save, fee: "20000", plan: p.id, version: p.version });
  const old = (await read()).terms[0];
  assert.equal(old.fee, "9500");
  assert.equal(old.due, old.start);
  assert.equal(old.history.length, 5);
  const renew = {
    ...assign,
    action: "renew",
    term: id,
    version: p.version + 1,
  };
  const next = (await rpc(renew)).id;
  await assert.rejects(rpc(renew));
  await assert.rejects(change("freeze"));
  const future = (await read()).terms[0];
  assert.equal(future.start, old.expiry);
  assert.equal(future.fee, "18000");
  assert.equal(future.status, "Pending");
  await change("cancel", next);
  await db.exec(
    `reset role;update gym_private.memberships set start_date=start_date-50,end_date=end_date-50 where id='${id}'`,
  );
  await login(a);
  assert.equal((await read()).terms.find((x) => x.id === id).status, "Expired");
  const late = (await rpc(renew)).id;
  assert.equal((await read()).terms.find((x) => x.id === late).start, today);
  await change("cancel", late);
  await db.exec(
    `reset role;update gym_private.memberships set cancelled_at=now() where id='${id}'`,
  );
  await login(a);
  for (const [start, end] of [
    ["2028-01-31", "2028-02-29"],
    ["2029-01-31", "2029-02-28"],
    ["2028-12-31", "2029-01-31"],
  ]) {
    const t = (await rpc({ ...assign, version: renew.version, start })).id;
    assert.equal((await read()).terms.find((x) => x.id === t).expiry, end);
    await change("cancel", t);
  }
  await rpc({
    ...save,
    name: "Trial",
    trial: true,
    fee: "0",
    joining: "0",
    discount: 0,
    unit: "days",
    duration: 5,
  });
  const trial = (await read()).plans.find((x) => x.trial);
  const free = (await rpc({ ...assign, plan: trial.id })).id;
  assert.equal(
    (await read()).terms.find((x) => x.id === free).status,
    "Expiring soon",
  );
  const up = (await rpc({ ...renew, action: "upgrade", term: free })).id;
  await rpc({ ...assign, action: "downgrade", plan: trial.id, term: up });
  await assert.rejects(
    db.query("select public.gymos_terms($1,$2,$3)", [
      other,
      otherBranch,
      JSON.stringify({ action: "read" }),
    ]),
    (e) => e.code === "42501",
  );
  await login(b);
  await assert.rejects(
    db.query("select public.gymos_terms($1,$2,$3)", [
      other,
      otherBranch,
      JSON.stringify(assign),
    ]),
  );
  await assert.rejects(read(), (e) => e.code === "42501");
  await assert.rejects(rpc(save), (e) => e.code === "42501");
  await assert.rejects(rpc(assign, otherBranch));
  await login(a);
  await db.exec("reset role");
  const original = (
    await db.query("select timezone from gym_private.gyms where id=$1", [gym])
  ).rows[0].timezone;
  for (const zone of ["Pacific/Kiritimati", "Pacific/Pago_Pago", original]) {
    await db.query("update gym_private.gyms set timezone=$1 where id=$2", [
      zone,
      gym,
    ]);
    await login(a);
    assert.equal(
      (await read()).today,
      (
        await db.query(
          "select (statement_timestamp() at time zone $1)::date::text d",
          [zone],
        )
      ).rows[0].d,
    );
    await db.exec("reset role");
  }
  await login(a);
  console.log("Membership lifecycle and isolation passed");
}
