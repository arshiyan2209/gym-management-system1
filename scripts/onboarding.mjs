import { platform } from "./platform.mjs";
import { terms } from "./terms.mjs";
import { registry } from "./registry.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import console from "node:console";
export async function onboarding(db) {
  const run = (sql) => db.exec(sql);
  const value = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
  const denied = (sql, code = "42501") =>
    assert.rejects(run(sql), (e) => e.code === code);
  const a = randomUUID(),
    b = randomUUID(),
    key = randomUUID();
  const login = (uid) =>
    run(`reset role;set request.jwt.claim.sub='${uid}';set role authenticated`);
  const create = (id, branch = "Centre") =>
    `select public.gymos_create_gym('${id}','Owner','+919999999999','Test','+919999999999','Road','${branch}','Asia/Kolkata','INR')`;
  const contexts = "select public.gymos_contexts()";
  const edit = (g) =>
    `select public.gymos_settings('${g}','Updated','+919999999999','Street','Asia/Kolkata','INR',1)`;
  await run(
    `insert into auth.users(id) values ('${a}'),('${b}');update auth.users set email_confirmed_at=null where id='${a}'; set role anon`,
  );
  await denied(contexts);
  await login(a);
  await denied(create(key));
  await run(
    `reset role;update auth.users set email_confirmed_at=now() where id='${a}'`,
  );
  await login(a);
  await denied(create(key, ""), "23514");
  assert.equal((await value(contexts)).profile, null);
  const gym = await value(create(key));
  assert.equal(await value(create(key)), gym);
  const data = await value(contexts);
  assert.equal(data.contexts.length, 1);
  assert.equal(data.contexts[0].role, "owner");
  assert.equal(await value(edit(gym)), gym);
  await denied(edit(gym), "40001");
  assert.equal(
    await value("select public.gymos_profile('New name','+919999999999',1)"),
    a,
  );
  assert.equal((await value(contexts)).profile.name, "New name");
  await login(b);
  assert.deepEqual((await value(contexts)).contexts, []);
  await denied(edit(gym));
  const other = await value(create(key));
  assert.notEqual(other, gym);
  await run(
    `reset role;insert into gym_private.gym_users(gym_id,profile_id,role) values('${gym}','${b}','trainer')`,
  );
  await login(b);
  assert.equal((await value(contexts)).contexts.length, 1);
  await run(`reset role;insert into gym_private.branch_grants(gym_id,branch_id,gym_user_id)
select gym_id,'${data.contexts[0].branchId}',id from gym_private.gym_users where profile_id='${b}' and gym_id='${gym}'`);
  await login(b);
  const list = (await value(contexts)).contexts;
  assert.equal(list.length, 2);
  assert.equal(list.find((x) => x.gymId === gym).address, null);
  await denied(edit(gym));
  await registry(db, {
    a,
    b,
    gym,
    other,
    branch: data.contexts[0].branchId,
    otherBranch: list.find((x) => x.gymId === other).branchId,
    login,
  });
  await terms(db, {
    a,
    b,
    gym,
    other,
    branch: data.contexts[0].branchId,
    otherBranch: list.find((x) => x.gymId === other).branchId,
    login,
  });
  await platform(db, {
    a,
    b,
    gym,
    other,
    branch: data.contexts[0].branchId,
    login,
  });
  await run(`reset role;delete from auth.sessions where user_id='${b}'`);
  await login(b);
  await denied(contexts);
  await denied(create(randomUUID()));
  await run("reset role");
  console.log(
    "Passed verified setup, rollback, replay, profile, settings, multi-gym role and session revocation",
  );
}
