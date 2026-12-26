import assert from "node:assert/strict";
import console from "node:console";
export async function qr(
  db,
  { a, b, gym, branch, login, member, other, otherBranch },
) {
  const run = async (data, g = gym, br = branch) =>
    (
      await db.query("select public.gymos_qr($1,$2,$3) result", [
        g,
        br,
        JSON.stringify(data),
      ])
    ).rows[0].result;
  const attendance = async (data) =>
    (
      await db.query("select public.gymos_attendance($1,$2,$3) result", [
        gym,
        branch,
        JSON.stringify(data),
      ])
    ).rows[0].result;
  const row = async () =>
    (await attendance({ action: "read", member })).rows[0];
  const history = async () =>
    (
      await db.query("select public.gymos_scan_history($1,$2) result", [
        gym,
        branch,
      ])
    ).rows[0].result;
  const first = await row();
  await attendance({
    action: "mark",
    items: [{ id: member, version: first.version }],
    status: "Not marked",
    reason: "Scan test",
  });
  const issue = { action: "issue", member };
  const one = await run(issue);
  assert.match(one.token, /^GYMOS:1:[0-9a-f]{64}$/);
  assert.equal((await run(issue)).result, "stale");
  const preview = { action: "preview", token: one.token };
  assert.equal((await run(preview)).result, "ready");
  assert.equal(
    (await run({ action: "preview", token: first.code })).result,
    "invalid",
  );
  await assert.rejects(run(preview, other, otherBranch));
  await login(b);
  await assert.rejects(history());
  await assert.rejects(run(preview));
  assert.equal((await run(preview, other, otherBranch)).result, "invalid");
  await login(a);
  const two = await run({ ...issue, previous: one.id });
  assert.notEqual(two.token, one.token);
  assert.equal((await run(preview)).result, "invalid");
  const scan = { action: "checkin", token: two.token, confirmed: first.code };
  assert.equal((await run({ ...scan, confirmed: "wrong" })).result, "confirm");
  await attendance({ action: "holiday", name: "Closed", removed: false });
  assert.equal((await run(scan)).result, "ineligible");
  await attendance({ action: "holiday", removed: true });
  assert.equal((await run(scan)).result, "checked");
  assert.equal((await run(scan)).result, "duplicate");
  assert.equal(
    (await run({ action: "checkin", code: first.code, confirmed: first.code }))
      .result,
    "duplicate",
  );
  assert.equal((await row()).sessions.length, 1);
  const events = await history();
  assert(
    events.some(
      (e) => e.event === "qr.qr.checkin.checked" && e.code === first.code,
    ),
  );
  assert(!JSON.stringify(events).includes(two.token));
  await run({ action: "revoke", member, previous: two.id });
  assert.equal((await run(scan)).result, "invalid");
  await db.exec("reset role");
  assert.equal(
    (
      await db.query(
        "select source from gym_private.attendance_records where member_id=$1 order by local_date desc limit 1",
        [member],
      )
    ).rows[0].source,
    "qr",
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from gym_private.audit_logs where action='qr.qr.checkin.checked' and target_id=$1",
        [member],
      )
    ).rows[0].n,
    1,
  );
  await login(a);
  const expiring = await run(issue);
  await db.exec("reset role");
  await db.query(
    "update gym_private.qr_tokens set expires_at=created_at+interval '1 microsecond' where id=$1",
    [expiring.id],
  );
  await login(a);
  assert.equal(
    (await run({ action: "preview", token: expiring.token })).result,
    "invalid",
  );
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
  await assert.rejects(run(issue));
  await assert.rejects(history());
  assert.equal(
    (await run({ action: "preview", code: first.code })).result,
    "duplicate",
  );
  await db.exec(
    `reset role;update gym_private.gym_users set role='manager' where profile_id='${desk}'`,
  );
  await login(a);
  console.log(
    "QR rotation, identity, audit, isolation and duplicate checks passed",
  );
}
