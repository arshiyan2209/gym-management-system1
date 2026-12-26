import assert from "node:assert/strict";
import console from "node:console";
import { randomUUID } from "node:crypto";
export async function reminders(
  db,
  { a, b, gym, branch, login, member, other, otherBranch, id },
) {
  const rpc = async (data, g = gym, br = branch) =>
    (
      await db.query("select public.gymos_reminders($1,$2,$3) r", [
        g,
        br,
        JSON.stringify(data),
      ])
    ).rows[0].r;
  const read = () => rpc({ action: "read" });
  const find = async (kind) =>
    (await read()).items.find((r) => r.kind === kind);
  const run = async () => {
    const status = await rpc({ action: "run" });
    if (status.result !== "ok")
      throw Error("job failed " + JSON.stringify((await read()).runs));
  };
  const act = (r, action, opts = {}) =>
    rpc({ action, id: r.id, version: r.version, ...opts });
  await assert.rejects(rpc({ action: "read" }, other, otherBranch));
  await assert.rejects(db.query("select gym_private.reminder_tick()"));
  await login(b);
  await assert.rejects(read());
  await login(a);
  await db.exec("begin");
  const admin = async (sql) => {
    await db.exec("reset role;" + sql);
    await login(a);
  };
  const today = (await read()).today;
  await admin(`update gym_private.members set whatsapp=true,consent_at=now() where id='${member}';
 update gym_private.memberships set start_date='${today}'::date-20,end_date='${today}'::date+2,days=22 where id='${id}'`);
  await admin(
    `update gym_private.gyms set timezone=case when (now() at time zone 'UTC')::time<time '08:00' then 'Asia/Tokyo' else 'UTC' end where id='${gym}';select gym_private.reminder_tick();update gym_private.gyms set timezone='Asia/Kolkata' where id='${gym}'`,
  );
  assert.equal((await read()).runs[0].failures, 0);
  await run();
  const due = await find("due");
  assert.equal(due.detail.balance, "9500");
  assert(await find("renew"));
  assert(await find("inactive"));
  assert.equal(await find("absence3"), undefined);
  await run();
  assert.equal((await find("due")).id, due.id);
  await act(due, "snooze", { days: 2 });
  assert.equal((await find("due")).state, "snoozed");
  await admin(
    `update gym_private.reminders set wake_on='${today}' where id='${due.id}'`,
  );
  await act(await find("due"), "approve", { channel: "whatsapp" });
  assert.equal((await find("due")).delivery, "ready");
  await act(await find("due"), "failed");
  assert.equal((await find("due")).delivery, "failed");
  await act(await find("due"), "retry");
  await admin(
    `update gym_private.members set whatsapp=false,consent_at=null where id='${member}'`,
  );
  assert.equal((await find("due")).state, "open");
  await db.exec("savepoint denied");
  await assert.rejects(
    act(await find("due"), "approve", { channel: "whatsapp" }),
  );
  await db.exec("rollback to denied");
  await admin(
    `update gym_private.members set whatsapp=true,consent_at=now() where id='${member}'`,
  );
  await act(await find("due"), "approve", { channel: "whatsapp" });
  const bill = (
    await db.query(
      'select public.gymos_finance($1,$2,\'{"action":"read"}\') r',
      [gym, branch],
    )
  ).rows[0].r.bills.find((r) => r.member === member);
  await db.query("select public.gymos_finance($1,$2,$3)", [
    gym,
    branch,
    JSON.stringify({
      action: "pay",
      amount: bill.amount,
      version: bill.version,
      target: bill.id,
      key: randomUUID(),
      method: "cash",
    }),
  ]);
  assert.equal(await find("due"), undefined);
  await act(await find("renew"), "dismiss");
  await admin(`insert into gym_private.attendance_records(gym_id,branch_id,member_id,membership_id,local_date,source,status)
 select '${gym}','${branch}','${member}','${id}','${today}'::date-i,'manual','Absent' from generate_series(1,7) i`);
  await run();
  assert.equal(await find("renew"), undefined);
  assert(await find("absence7"));
  await admin(
    `insert into gym_private.holidays(gym_id,branch_id,local_date,name) values ('${gym}','${branch}','${today}'::date-2,'Closed')`,
  );
  await run();
  assert.equal(await find("absence7"), undefined);
  assert.equal((await find("absence3")).detail.days, 6);
  await admin(
    `update gym_private.attendance_records set status='Present' where member_id='${member}' and local_date='${today}'::date-1`,
  );
  assert.equal(await find("absence3"), undefined);
  assert.equal(await find("inactive"), undefined);
  await admin(
    `update gym_private.memberships set frozen_on='${today}',planned_resume='${today}'::date+1 where id='${id}'`,
  );
  await run();
  assert(await find("thaw"));
  await admin(
    `update gym_private.memberships set frozen_on=null,end_date='${today}'::date-1,days=19 where id='${id}'`,
  );
  await admin(
    `update gym_private.invoices set due_date='${today}'::date-4 where membership_id='${id}';update gym_private.payments set amount_minor=100 where invoice_id in(select id from gym_private.invoices where membership_id='${id}')`,
  );
  await run();
  assert(await find("overdue"));
  assert(await find("expired"));
  assert.equal(await find("thaw"), undefined);
  await act(await find("overdue"), "approve", { channel: "whatsapp" });
  await act(await find("overdue"), "contacted");
  assert.equal(await find("overdue"), undefined);
  await rpc({
    action: "rule",
    kind: "expired",
    threshold: 5,
    cooldown: 3,
    enabled: true,
  });
  assert.equal(await find("expired"), undefined);
  await db.exec("reset role");
  await db.exec(`create function gym_private.test_failure() returns trigger language plpgsql as $$ begin if new.failures=0 then raise exception 'synthetic'; end if; return new; end $$;
 create trigger synthetic_failure before insert on gym_private.reminder_runs for each row execute function gym_private.test_failure()`);
  const step = async (manual) =>
    (
      await db.query(
        "select gym_private.reminder_step($1,$2,'Asia/Kolkata',$3) r",
        [gym, branch, manual],
      )
    ).rows[0].r;
  assert.equal(await step(true), "failed");
  assert.equal(await step(false), "waiting");
  await db.exec("drop trigger synthetic_failure on gym_private.reminder_runs");
  assert.equal(await step(true), "ok");
  await login(a);
  assert((await read()).runs.some((r) => r.failures === 1));
  await db.exec("rollback");
  await login(a);
  console.log(
    "Reminder rules, consent, outbox, cooldown, payment and attendance resolution passed",
  );
}
