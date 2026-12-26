import assert from "node:assert/strict";
import console from "node:console";
const reviewed = {
  gymos_acl: "actor gymos_contexts owner_actor",
  gymos_api:
    "gymos_finance gymos_member_name gymos_scan_history record_payment",
  gymos_gate:
    "gymos_analytics gymos_portability gymos_qr gymos_reminders gymos_scan_history",
  gymos_platform:
    "billing_owner check_capacity gymos_platform licensed start_trial",
  gymos_registry:
    "gymos_attendance gymos_coach gymos_directory gymos_members_write gymos_qr gymos_terms",
  gymos_retention: "gymos_analytics gymos_messages gymos_reminders",
  gymos_setup: "gymos_create_gym gymos_profile gymos_settings",
  gymos_team: "gymos_team",
  postgres: "team_email verified",
};
export async function auditCatalog(db) {
  const { rows } =
    await db.query(`select proname,rolname,n.nspname,rolcanlogin,rolbypassrls,rolsuper,
 exists(select from unnest(proconfig) cfg where cfg='search_path=""' or cfg='search_path=') locked,
 has_function_privilege('anon',p.oid,'execute') anon_exec,
 has_function_privilege('authenticated',p.oid,'execute') client_exec
 from pg_proc p join pg_roles r on r.oid=p.proowner join pg_namespace n on n.oid=p.pronamespace
 where p.prosecdef and (n.nspname='gym_private' or (n.nspname='public' and p.proname like 'gymos_%'))`);
  assert.deepEqual(
    rows.map((r) => r.rolname + "." + r.proname).sort(),
    Object.entries(reviewed)
      .flatMap(([role, names]) => names.split(" ").map((n) => role + "." + n))
      .sort(),
  );
  for (const r of rows) {
    assert.ok(r.locked && !r.anon_exec, r.proname);
    assert.equal(r.client_exec, r.nspname === "public", r.proname);
    if (r.rolname !== "postgres")
      assert.ok(!r.rolsuper && !r.rolcanlogin && !r.rolbypassrls, r.rolname);
  }
  const bad =
    await db.query(`select relname from pg_class cross join (values('anon'),('authenticated')) a(role)
 where relnamespace='gym_private'::regnamespace and relkind='r' and
 (has_schema_privilege(a.role::name,'gym_private','usage') or has_any_column_privilege(a.role::name,oid,'select,insert,update') or has_table_privilege(a.role::name,oid,'delete,truncate'))`);
  assert.deepEqual(bad.rows, []);
  const writable =
    await db.query(`select rolname from pg_roles where rolname like 'gymos_%' and
 (has_table_privilege(rolname,'gym_private.platform_admins','insert,update,delete,truncate') or has_table_privilege(rolname,'gym_private.platform_events','update,delete,truncate') or has_table_privilege(rolname,'gym_private.audit_logs','update,delete,truncate'))`);
  assert.deepEqual(writable.rows, []);
  console.log(
    "Verified",
    rows.length,
    "definer boundaries, private tables and append-only audit grants",
  );
}
