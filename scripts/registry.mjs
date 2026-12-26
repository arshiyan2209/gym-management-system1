import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import console from "node:console";
export async function registry(
  db,
  { a, b, gym, other, branch, otherBranch, login },
) {
  const rpc = async (name, args) =>
    Object.values(
      (
        await db.query(
          "select public." +
            name +
            "(" +
            args.map((_, i) => "$" + (i + 1)).join(",") +
            ")",
          args,
        )
      ).rows[0],
    )[0];
  const read = (filter = {}, g = gym, br = branch) =>
    rpc("gymos_directory", [g, br, JSON.stringify(filter)]);
  const write = (action, data, g = gym, br = branch) =>
    rpc("gymos_members_write", [g, br, action, JSON.stringify(data)]);
  const deny = async (promise, code = "42501") =>
    assert.rejects(promise, (e) => e.code === code);
  await login(a);
  const trainer = (await read()).trainers[0].id;
  const row = {
    name: "Mira Test",
    phone: "+919876543210",
    joined: "2024-02-29",
    whatsapp: true,
    trainer,
    notes: "Private",
  };
  const id = await write("create", [row]);
  const profile = (await read({ id })).items[0];
  assert.equal(profile.notes, "Private");
  assert.equal(profile.whatsapp, true);
  for (const q of ["mIrA", "987654", profile.code])
    assert.equal((await read({ q })).total, 1);
  assert.equal((await read({ from: "2024-03-01" })).total, 0);
  await deny(write("create", [row]), "P0401");
  await deny(
    write("import", [{ ...row, phone: "+919999991111" }, row]),
    "P0401",
  );
  assert.equal((await read()).total, 1);
  await deny(write("create", [{ ...row, trainer: randomUUID() }]));
  await deny(
    write("create", [{ ...row, birth: "2025-01-01", phone: "+919999991111" }]),
    "23514",
  );
  await write(
    "import",
    Array.from({ length: 12 }, (_, i) => ({
      ...row,
      phone: "+9199999900" + (10 + i),
    })),
  );
  assert.equal((await read({ page: 2 })).items.length, 3);
  assert.equal((await read({ export: true })).items.length, 13);
  await login(b);
  assert.equal((await read()).total, 13);
  assert.deepEqual(Object.keys((await read()).items[0]).sort(), [
    "code",
    "name",
    "status",
  ]);
  await deny(write("update", [{ ...row, id, version: 1 }]));
  await deny(read({ export: true }));
  await deny(write("photo", [{ id, version: 1 }]));
  await deny(write("archive", [{ id, version: 1 }], other, otherBranch));
  await deny(write("create", [row], other, otherBranch));
  await login(a);
  await deny(read({}, other, otherBranch));
  await deny(read({}, gym, otherBranch));
  const desk = randomUUID();
  await db.exec(`reset role; insert into auth.users(id) values('${desk}');
 insert into gym_private.profiles(id,display_name) values('${desk}','Reception');
 insert into gym_private.gym_users(id,gym_id,profile_id,role) values('${desk}','${gym}','${desk}','receptionist');
 insert into gym_private.branch_grants(gym_id,branch_id,gym_user_id) values('${gym}','${branch}','${desk}')`);
  await login(desk);
  assert.equal((await read({ id })).items[0].notes, undefined);
  await deny(write("update", [{ ...row, id, version: 1 }]));
  await deny(write("archive", [{ id, version: 1 }]));
  await deny(write("import", [row]));
  await deny(read({ export: true }));
  await write("update", [
    { id, version: 1, name: "Edited", joined: row.joined, phone: row.phone },
  ]);
  await login(a);
  const edited = (await read({ id })).items[0];
  assert.equal(edited.notes, "Private");
  assert.equal(edited.name, "Edited");
  assert.equal(edited.whatsapp, false);
  await deny(write("archive", [{ id, version: 1 }]), "40001");
  await write("archive", [{ id, version: 2 }]);
  assert.equal((await read({ status: "Archived" })).total, 1);
  await deny(write("photo", [{ id, version: 3 }]), "23514");
  await write("restore", [{ id, version: 3 }]);
  assert.equal((await read({ id })).items[0].status, "No plan");
  await db.exec(
    `reset role;update gym_private.gym_users set role='authorized' where id='${desk}'`,
  );
  await login(desk);
  assert.equal((await read()).total, 0);
  assert.equal((await read({ q: "Mira" })).total, 0);
  assert.deepEqual(
    Object.keys((await read({ q: profile.code })).items[0]).sort(),
    ["code", "name", "status"],
  );
  await deny(write("photo", [{ id, version: 4 }]));
  await db.exec(
    `reset role;update gym_private.gym_users set role='manager' where id='${desk}'`,
  );
  await login(desk);
  assert.equal((await read({ id })).items[0].notes, "Private");
  await deny(read({ export: true }));
  for (let i = 0; i < 20; i++) await write("photo", [{ id, version: 4 }]);
  await deny(write("photo", [{ id, version: 4 }]), "P0429");
  await write("archive", [{ id, version: 4 }]);
  await write("restore", [{ id, version: 5 }]);
  await login(b);
  console.log("Member registry checks passed");
}
