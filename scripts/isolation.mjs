import assert from "node:assert/strict";
import console from "node:console";
import { randomUUID } from "node:crypto";

// Only disposable test databases receive this Auth scaffold and synthetic data.
export async function exercise(db) {
  const run = (sql) => db.exec(sql);
  const scalar = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
  const fails = async (sql, code) =>
    assert.rejects(run(sql), (err) => err.code === code);
  const id = () => "'" + randomUUID() + "'";
  const make = () =>
    Object.fromEntries(
      "owner gym branch sibling staff member plan term invoice"
        .split(" ")
        .map((k) => [k, id()]),
    );
  const a = make(),
    b = make();
  const identity = async (uid, role = "authenticated") => {
    await run(
      `reset role; set request.jwt.claim.sub = ${uid}; set role ${role}`,
    );
  };
  const user = async (uid, role, branch = a.branch) => {
    const staff = id();
    await run(`insert into auth.users values (${uid});
 insert into profiles(id,display_name) values (${uid},'Fixture');
 insert into gym_users(id,gym_id,profile_id,role) values (${staff},${a.gym},${uid},'${role}');
 insert into branch_grants(gym_id,branch_id,gym_user_id) values (${a.gym},${branch},${staff});`);
  };
  await run("set search_path=gym_private,public");
  for (const x of [a, b]) {
    const { owner, gym, branch, sibling, staff, member, plan, term, invoice } =
      x;
    const scope = gym + "," + branch;
    await run(`insert into auth.users values (${owner});
insert into profiles(id,display_name) values (${owner},'Test Owner');
insert into gyms(id,name) values (${gym},'Test Gym');
insert into branches(id,gym_id,code,name) values (${branch},${gym},'A','Main'),(${sibling},${gym},'B','Other');
insert into gym_users(id,gym_id,profile_id,role) values (${staff},${gym},${owner},'owner');
insert into members(id,gym_id,branch_id,code,name) values (${member},${scope},'001','Test Member'),(gen_random_uuid(),${gym},${sibling},'001','Sibling');
insert into membership_plans(id,gym_id,branch_id,name,days,price_minor,currency) values (${plan},${scope},'Monthly',30,10000,'INR');
insert into memberships(id,gym_id,branch_id,member_id,plan_id,label,days,price_minor,currency,start_date,end_date)
values (${term},${scope},${member},${plan},'Monthly',30,10000,'INR',current_date,current_date+30);
insert into invoices(id,gym_id,branch_id,membership_id,number,amount_minor,currency,due_date)
values (${invoice},${scope},${term},'INV1',10000,'INR',current_date);
insert into gym_schedules(gym_id,branch_id,iso_weekday,opens_at,closes_at) values (${scope},1,'06:00','22:00');
insert into holidays(gym_id,branch_id,name,local_date) values (${scope},'Closed',current_date+7);
insert into attendance_records(gym_id,branch_id,member_id,membership_id,source,local_date) values (${scope},${member},${term},'manual',current_date);`);
  }
  const desk = id(),
    trainer = id(),
    manager = id(),
    limited = id(),
    stranger = id();
  await user(desk, "receptionist");
  await user(trainer, "trainer");
  await user(manager, "manager");
  await user(limited, "authorized");
  await run(`insert into auth.users values(${stranger});
insert into gym_users(gym_id,profile_id,role) values (${b.gym},${a.owner},'trainer')`);
  await fails(
    `insert into members(gym_id,branch_id,name,code) values (${a.gym},${b.branch},'X','002')`,
    "23503",
  );
  await fails(
    `insert into branch_grants(gym_id,branch_id,gym_user_id) values (${a.gym},${a.branch},${b.staff})`,
    "23503",
  );
  await fails(
    `insert into memberships(gym_id,branch_id,member_id,plan_id,label,days,price_minor,currency,start_date,end_date)
select gym_id,branch_id,member_id,plan_id,label,days,price_minor,currency,start_date+1,end_date+1 from memberships where id=${a.term}`,
    "23P01",
  );
  const visit = (
    m,
    t,
  ) => `insert into attendance_records(gym_id,branch_id,member_id,membership_id,source,local_date)
values (${a.gym},${a.branch},${m},${t},'manual',current_date)`;
  await fails(visit(b.member, b.term), "23503");
  await fails(visit(a.member, a.term), "23505");
  await fails(`update gyms set timezone='Bad/Zone'`, "23514");
  await fails(`update invoices set amount_minor=-1`, "23514");
  await fails(`update memberships set end_date=start_date`, "23514");
  const member = (x) =>
    `select public.gymos_member_name(${x.gym},${x.branch},${x.member})`;
  const pay = (x, key, amount = 4000) =>
    `select gym_private.record_payment(${x.gym},${x.branch},${x.invoice},${amount},'upi',${key})`;
  await identity("''", "anon");
  await fails(member(a), "42501");
  await fails("select * from gym_private.members", "42501");
  for (const uid of [stranger, trainer, limited, "''"]) {
    await identity(uid);
    assert.equal(await scalar(member(a)), null);
    await identity(uid, "gymos_api");
    assert.equal(await scalar("select count(*)::int from invoices"), 0);
    await fails(pay(a, id()), "42501");
  }
  for (const uid of [a.owner, manager, desk]) {
    await identity(uid);
    assert.equal(await scalar(member(a)), "Test Member");
    assert.equal(await scalar(member(b)), null);
    await fails("select * from gym_private.payments", "42501");
    await fails(pay(a, id()), "42501");
    await fails("update gym_private.gym_users set role='owner'", "42501");
    await fails(
      "insert into gym_private.role_permissions(role,permission) values ('trainer','finance.read')",
      "42501",
    );
    await fails(
      `update gym_private.members set name='Changed' where gym_id=${b.gym}`,
      "42501",
    );
    await identity(uid, "gymos_api");
    assert.equal(
      await scalar("select count(*)::int from members"),
      uid === a.owner ? 2 : 1,
    );
    for (const table of [
      "membership_plans",
      "memberships",
      "attendance_records",
      "gym_schedules",
      "holidays",
      "invoices",
    ]) {
      assert.equal(await scalar("select count(*)::int from " + table), 1);
      assert.equal(
        await scalar("select gym_id from " + table),
        a.gym.slice(1, -1),
      );
    }
    await fails(pay(b, id()), "42501");
    await fails(pay({ ...a, invoice: b.invoice }, id()), "42501");
  }
  await run(`update invoices set version=version+1 where gym_id=${b.gym}`);
  // Force the last write to fail. Neither the ledger nor the version may advance.
  await run(
    "reset role; alter table audit_logs add constraint test_reject check(false)",
  );
  await identity(desk, "gymos_api");
  await fails(pay(a, id()), "23514");
  assert.equal(await scalar("select count(*)::int from payments"), 0);
  assert.equal(await scalar("select version from invoices"), 1);
  await run("reset role; alter table audit_logs drop constraint test_reject");
  await identity(desk, "gymos_api");
  const key = id();
  const result = await scalar(pay(a, key));
  assert.equal(await scalar(pay(a, key)), result);
  await fails(pay(a, key, 1000), "23505");
  await fails(pay(a, id(), 6001), "23514");
  await fails(pay(a, id(), 0), "23514");
  assert.equal(await scalar("select count(*)::int from audit_logs"), 0);
  await identity(b.owner, "gymos_api");
  assert.equal(await scalar("select count(*)::int from payments"), 0);
  assert.equal(await scalar(member(b)), "Test Member");
  await identity(a.owner, "gymos_api");
  assert.equal(await scalar("select count(*)::int from payments"), 1);
  assert.equal(await scalar("select target_id from audit_logs"), result);
  await fails("delete from payments", "42501");
  await run(
    `reset role; update branch_grants set archived_at=now() where gym_user_id in (select id from gym_users where profile_id=${desk})`,
  );
  await identity(desk);
  assert.equal(await scalar(member(a)), null);
  await run(`reset role; update gyms set suspended_at=now() where id=${a.gym}`);
  await identity(a.owner);
  assert.equal(await scalar(member(a)), null);
  await run("reset role");
  assert.equal(
    await scalar(`select version from invoices where id=${b.invoice}`),
    1,
  );
  assert.equal(await scalar("select count(*)::int from payments"), 1);
  console.log(
    "Passed two gyms, sibling branches, role denial, scoped reads, forged keys, revocation, suspension, ledger and audit",
  );
}
