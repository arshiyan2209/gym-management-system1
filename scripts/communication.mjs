import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import console from "node:console";
export async function communication(
  db,
  { gym, branch, member, a, b, login, other, otherBranch },
) {
  const call = async (payload, g = gym, br = branch) =>
    (
      await db.query("select public.gymos_messages($1,$2,$3) r", [
        g,
        br,
        JSON.stringify(payload),
      ])
    ).rows[0].r;
  const preview = { action: "preview", source: "member", target: member };
  await assert.rejects(call(preview, other, otherBranch));
  await login(b);
  await assert.rejects(call(preview));
  await assert.rejects(call(preview, other, otherBranch));
  await login(a);
  assert.equal((await call(preview)).error, "consent");
  await db.exec("begin");
  const consent = async (flag) => {
    await db.exec(
      `reset role;update gym_private.members set whatsapp=${flag},consent_at=case when ${flag} then clock_timestamp() end where id='${member}'`,
    );
    await login(a);
  };
  await consent(true);
  const update = {
    action: "template",
    kind: "due",
    body: "{gym} • {member}: {amount} by {dueDate}",
  };
  await call(update);
  const reminders = async (payload) =>
    (
      await db.query("select public.gymos_reminders($1,$2,$3) r", [
        gym,
        branch,
        JSON.stringify(payload),
      ])
    ).rows[0].r;
  await reminders({ action: "run" });
  const due = (await reminders({ action: "read" })).items.find(
    (r) => r.kind === "due",
  );
  const input = { action: "preview", source: "reminder", target: due.id };
  assert.equal((await call(input)).error, "stale");
  await reminders({
    action: "approve",
    id: due.id,
    version: due.version,
    channel: "whatsapp",
  });
  const view = await call(input);
  assert.equal(view.template, update.body);
  assert.equal(view.vars.amount, "INR 95.00");
  assert.equal(view.vars.member, "Renewal test");
  const body = "Hello & thanks";
  const draft = await call({
    ...input,
    action: "draft",
    context: view.context,
    body,
  });
  const approved = await call({ ...draft, action: "approve", body });
  await db.exec("savepoint changed");
  await assert.rejects(
    call({ ...approved, action: "launch", body: "changed" }),
  );
  await db.exec("rollback to changed");
  const launch = await call({ ...approved, action: "launch", body });
  assert.equal(launch.phone, view.phone);
  assert.equal(
    (await call({ ...launch, action: "launch", body })).error,
    "cooldown",
  );
  const opened = await call({ ...launch, action: "opened" });
  assert.equal(opened.state, "opened");
  assert.equal(
    (await reminders({ action: "read" })).items.find((r) => r.id === due.id)
      .delivery,
    "ready",
  );
  const sent = await call({ ...opened, action: "sent" });
  assert.equal(sent.state, "sent");
  assert(
    !(await reminders({ action: "read" })).items.some((r) => r.id === due.id),
  );
  const welcome = await call(preview);
  const item = await call({
    ...preview,
    action: "draft",
    context: welcome.context,
    body,
  });
  await consent(false);
  assert.equal(
    (await call({ ...item, action: "approve", body })).error,
    "consent",
  );
  assert.equal((await call({ ...item, action: "cancel" })).state, "cancelled");
  const history = await call({ action: "read" });
  assert(!JSON.stringify(history.items).includes(view.phone));
  assert(!JSON.stringify(history.items).includes(body));
  const bill = (
    await db.query(
      'select public.gymos_finance($1,$2,\'{"action":"read"}\') r',
      [gym, branch],
    )
  ).rows[0].r.bills.find((r) => r.member === member);
  const payment = async (data) =>
    (
      await db.query("select public.gymos_finance($1,$2,$3) r", [
        gym,
        branch,
        JSON.stringify({ ...data, key: randomUUID() }),
      ])
    ).rows[0].r;
  const pid = await payment({
    action: "pay",
    target: bill.id,
    version: bill.version,
    amount: "1251",
    method: "upi",
  });
  const ack = { action: "preview", source: "payment", target: pid };
  assert.equal((await call(ack)).error, "consent");
  await consent(true);
  const paid = await call(ack);
  assert.equal(paid.vars.amount, "INR 12.51");
  assert.equal(paid.vars.member, view.vars.member);
  await payment({ action: "reverse", target: pid, reason: "Test correction" });
  assert.equal((await call(ack)).error, "stale");
  await db.exec("rollback");
  await login(a);
  console.log(
    "Consent, branch checks, templates, approval, cooldown, handoff, confirmation passed",
  );
}
