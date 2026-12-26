import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import console from "node:console";
export async function finance(
  db,
  { a, b, gym, branch, login, member, other, otherBranch },
) {
  const call = async (data, g = gym, br = branch) =>
    (
      await db.query("select public.gymos_finance($1,$2,$3) result", [
        g,
        br,
        JSON.stringify(data),
      ])
    ).rows[0].result;
  const read = () => call({ action: "read" });
  const bill = async () =>
    (await read()).bills.find((x) => x.member === member);
  const first = await bill();
  assert.equal(first.amount, "9500");
  const payment = async (amount, method = "cash") => ({
    action: "pay",
    key: randomUUID(),
    target: first.id,
    version: (await bill()).version,
    amount,
    method,
    reference: "ABC123",
  });
  const part = await payment("3500", "upi");
  const pid = await call(part);
  assert.equal(await call(part), pid);
  await assert.rejects(call({ ...part, amount: "3000" }));
  await assert.rejects(call({ ...part, key: randomUUID() }));
  await assert.rejects(call(await payment("6001")));
  await assert.rejects(call(await payment("0")));
  const full = await call(await payment("6000"));
  await assert.rejects(call(await payment("1")));
  const receipt = { action: "receipt", target: pid };
  assert.equal((await call(receipt)).total, "9500");
  const refund = {
    action: "refund",
    target: pid,
    amount: "1000",
    reason: "Returned",
    key: randomUUID(),
  };
  assert.equal(await call(refund), await call(refund));
  await assert.rejects(call({ ...refund, key: randomUUID(), amount: "2501" }));
  assert.equal((await call(receipt)).refunded, "1000");
  const reverse = {
    action: "reverse",
    target: full,
    reason: "Wrong method",
    key: randomUUID(),
  };
  await call(reverse);
  await assert.rejects(call({ ...reverse, key: randomUUID() }));
  assert.equal((await call({ ...receipt, target: full })).reversed, true);
  await call(await payment("7000", "card"));
  await assert.rejects(call(await payment("1")));
  const expense = {
    action: "expense",
    category: "Rent",
    reason: "December",
    amount: "12500",
    key: randomUUID(),
  };
  const eid = await call(expense);
  assert.equal(await call(expense), eid);
  const voided = {
    action: "voidExpense",
    reason: "Wrong amount",
    key: randomUUID(),
    target: eid,
  };
  await call(voided);
  await assert.rejects(call({ ...voided, key: randomUUID() }));
  assert.equal((await call({ action: "export" })).payments.length, 3);
  await assert.rejects(call(receipt, other, otherBranch));
  await db.exec("reset role");
  const desk = (
    await db.query(
      "select profile_id from gym_private.gym_users where gym_id=$1 and role='manager'",
      [gym],
    )
  ).rows[0].profile_id;
  await login(desk);
  await assert.rejects(call({ action: "export" }));
  await assert.rejects(call(reverse));
  await db.exec(
    `reset role; update gym_private.gym_users set role='receptionist' where profile_id='${desk}'`,
  );
  await login(desk);
  assert.equal(
    (await read()).changes.some((x) => x.category !== null),
    false,
  );
  await assert.rejects(call(expense));
  await assert.rejects(call(refund));
  await login(b);
  await assert.rejects(read(), (e) => e.code === "42501");
  await assert.rejects(call(receipt));
  await assert.rejects(call(receipt, other, otherBranch));
  await assert.rejects(call(part, other, otherBranch));
  await login(a);
  console.log("Finance tests passed");
}
