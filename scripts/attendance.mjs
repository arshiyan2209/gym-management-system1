import assert from "node:assert/strict";
import console from "node:console";
import { randomUUID } from "node:crypto";
export async function attendance(
  db,
  { a, b, gym, branch, login, member, other, otherBranch, id },
) {
  const rpc = async (data, g = gym, br = branch) =>
    (
      await db.query("select public.gymos_attendance($1,$2,$3) result", [
        g,
        br,
        JSON.stringify(data),
      ])
    ).rows[0].result;
  const read = (mode = "daily") => rpc({ action: "read", mode, member });
  const row = async () => (await read()).rows[0];
  const { today } = await read();
  const item = async () => ({ id: member, version: (await row()).version });
  const mark = async (status, reason) =>
    rpc({ action: "mark", status, reason, items: [await item()] });
  assert.equal((await row()).status, "Not marked");
  assert.equal((await row()).blocked, null);
  assert.equal((await read("week")).rows.length, 7);
  assert.equal(
    (await read("month")).rows.length,
    new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)).getUTCDate(),
  );
  const schedule = {
    action: "schedule",
    open: "06:00",
    close: "22:00",
    closed: true,
    strict: true,
  };
  await rpc(schedule);
  assert.equal((await row()).blocked, "Gym closed");
  await assert.rejects(mark("Present"));
  await rpc({ ...schedule, closed: false });
  await rpc({ action: "holiday", name: "Break", removed: false });
  assert.equal((await row()).blocked, "Holiday");
  await rpc({ action: "holiday", removed: true });
  await rpc({
    action: "personal",
    member,
    days: new Date(today).getUTCDay() === 1 ? "2" : "1",
  });
  assert.equal((await row()).blocked, "Rest day");
  await rpc({ action: "personal", member, days: "1234567" });
  await assert.rejects(rpc({ action: "finalize" }), (e) => e.code === "P0701");
  await rpc({ ...schedule, closed: false, strict: false });
  await rpc({ action: "finalize" });
  assert.equal((await row()).status, "Not marked");
  await assert.rejects(mark("Present"));
  await rpc({ action: "reopen" });
  const first = { action: "mark", items: [await item()], status: "Present" };
  await assert.rejects(
    rpc({
      ...first,
      items: [...first.items, { id: randomUUID(), version: 0 }],
    }),
  );
  assert.equal((await row()).version, 0);
  await rpc(first);
  await assert.rejects(rpc(first));
  for (const action of ["checkout", "again", "checkout"])
    await rpc({ action, items: [await item()] });
  assert.equal((await row()).sessions.length, 2);
  await assert.rejects(mark("Absent"));
  await mark("Absent", "Correction");
  await mark("Excused", "Approved leave");
  assert.equal((await row()).history.length, 6);
  assert.equal((await row()).status, "Excused");
  await mark("Not marked", "Reset");
  await rpc({ action: "export", mode: "week" });
  await assert.rejects(rpc({ action: "read" }, other, otherBranch));
  const code = (await row()).code;
  await db.exec("reset role");
  const desk = (
    await db.query(
      "select profile_id from gym_private.gym_users where gym_id=$1 and role='manager'",
      [gym],
    )
  ).rows[0].profile_id;
  await db.exec(
    `update gym_private.gym_users set role='authorized' where profile_id='${desk}'`,
  );
  await login(desk);
  const exact = { code, mode: "daily", action: "read" };
  await assert.rejects(read());
  await assert.rejects(rpc({ ...exact, mode: "week" }));
  const found = (await rpc(exact)).rows[0];
  assert.equal(found.id, member);
  assert.equal(found.history.length, 0);
  await assert.rejects(
    rpc({
      ...exact,
      action: "mark",
      items: [{ id: member, version: found.version }],
      status: "Absent",
    }),
  );
  await rpc({
    ...exact,
    action: "mark",
    items: [{ id: member, version: found.version }],
    status: "Present",
  });
  await db.exec(
    `reset role;update gym_private.gym_users set role='manager' where profile_id='${desk}'`,
  );
  await login(b);
  assert.equal((await read()).rows.length, 0);
  await assert.rejects(rpc({ action: "read", member }, other, branch));
  await assert.rejects(rpc(first));
  await assert.rejects(rpc({ action: "export" }));
  await login(a);
  const change = async (action) => {
    const args = [gym, branch];
    const terms = async (data) =>
      (
        await db.query("select public.gymos_terms($1,$2,$3) r", [
          ...args,
          JSON.stringify({ ...data, member }),
        ])
      ).rows[0].r;
    const term = (await terms({ action: "read" })).terms[0];
    await terms({ action, version: term.version, term: id });
  };
  await change("freeze");
  assert.equal((await row()).blocked, "No eligible membership");
  await change("resume");
  assert.equal((await row()).blocked, null);
  await db.exec("reset role");
  const old = (
    await db.query("select history from gym_private.memberships where id=$1", [
      id,
    ])
  ).rows[0].history;
  await db.query(
    `update gym_private.memberships set start_date=start_date-5,days=days+5,
 history=jsonb_build_array(jsonb_build_object('action','freeze','date',start_date-3),jsonb_build_object('action','resume','date',start_date-1)) where id=$1`,
    [id],
  );
  await login(a);
  for (const [days, eligible] of [
    [4, true],
    [3, false],
    [2, false],
    [1, true],
  ]) {
    const date = new Date(Date.parse(today) - days * 86400000)
      .toISOString()
      .slice(0, 10);
    const r = (await rpc({ action: "read", date, member })).rows[0];
    assert.equal(r.blocked === null, eligible);
    if (days === 4)
      await rpc({
        action: "mark",
        date,
        status: "Present",
        items: [{ id: member, version: 0 }],
        time: "09:00",
        reason: "Historical visit",
      });
  }
  await db.exec("reset role");
  await db.query(
    "update gym_private.memberships set start_date=start_date+5,days=days-5,history=$2 where id=$1",
    [id, JSON.stringify(old)],
  );
  await login(a);
  console.log("Attendance checks passed");
}
