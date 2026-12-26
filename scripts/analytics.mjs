import assert from "node:assert/strict";
import console from "node:console";
export async function analytics(
  db,
  { a, b, login, gym, branch, member, other, otherBranch },
) {
  const report = async (params = {}, g = gym, br = branch) =>
    (
      await db.query("select public.gymos_analytics($1,$2,$3) r", [
        g,
        br,
        JSON.stringify({ action: "summary", ...params }),
      ])
    ).rows[0].r;
  await login(a);
  await assert.rejects(report({}, other, otherBranch));
  await assert.rejects(report({}, gym, otherBranch));
  const x = await report();
  assert.equal(x.monthCash, "9500");
  assert.equal(x.monthSpend, "0");
  assert.equal(x.due, "0");
  assert.equal(x.todayVisits, 1);
  assert.equal(x.active, 1);
  assert.equal(x.plans[0].total, 1);
  assert.equal(x.renewed, 0);
  const range = { from: x.today, to: x.today };
  const one = await report({ ...range, action: "export" });
  assert.equal(one.months[0].collected, "9500");
  assert.equal(one.months[0].billed, "9500");
  assert.equal(one.days.length, 1);
  assert.equal(one.days[0].visits, 1);
  assert.equal(one.rows.find((r) => r.id === member).score, 100);
  assert.equal(
    (await report({ action: "people", offset: 100 })).rows.length,
    0,
  );
  await assert.rejects(report({ from: "2000-01-01" }));
  await assert.rejects(
    report({ action: "settings", high: 50, moderate: 60, idle: 3 }),
  );
  await login(b);
  await assert.rejects(report());
  const empty = await report({}, other, otherBranch);
  assert.equal(empty.total, 0);
  assert.equal(empty.monthCash, "0");
  await db.exec("reset role");
  const desk = (
    await db.query(
      "select profile_id from gym_private.gym_users where gym_id=$1 and role='receptionist'",
      [gym],
    )
  ).rows[0].profile_id;
  await login(desk);
  await assert.rejects(report());
  await login(a);
  await db.exec("begin");
  const admin = async (sql) => {
    await db.exec("reset role;" + sql);
    await login(a);
  };
  await admin(
    `update gym_private.gym_users set role='manager' where profile_id='${desk}'`,
  );
  await login(desk);
  assert.equal((await report()).monthCash, "9500");
  await db.exec("savepoint denial");
  await assert.rejects(report({ action: "export" }));
  await db.exec("rollback to denial");
  await login(a);
  await report({ action: "settings", high: 90, moderate: 70, idle: 1 });
  await admin(
    `update gym_private.attendance_records set status='Not marked' where member_id='${member}' and local_date='${x.today}'`,
  );
  const missed = await report({ ...range, action: "export" });
  assert.equal(missed.inactive, 1);
  assert.equal(missed.rows.find((r) => r.id === member).unmarked, 1);
  await admin(
    `insert into gym_private.holidays(gym_id,branch_id,name,local_date) values('${gym}','${branch}','Closed','${x.today}') on conflict(gym_id,branch_id,local_date) do update set removed=false`,
  );
  assert.equal(
    (await report({ ...range, action: "export" })).rows.find(
      (r) => r.id === member,
    ).score,
    null,
  );
  await admin(`insert into gym_private.memberships(gym_id,branch_id,member_id,plan_id,label,price_minor,currency,start_date,end_date,days)
 select gym_id,branch_id,member_id,plan_id,label,price_minor,currency,start_date-37,start_date-7,30 from gym_private.memberships where member_id='${member}'`);
  const rate = await report({
    from: new Date(Date.parse(x.today) - 8 * 86400000)
      .toISOString()
      .slice(0, 10),
  });
  assert.equal(rate.matured, 1);
  assert.equal(rate.renewed, 1);
  await db.exec("rollback");
  await login(a);
  console.log(
    "Analytics scope, reconciliation, consistency, empty branch, renewal and period checks passed",
  );
}
