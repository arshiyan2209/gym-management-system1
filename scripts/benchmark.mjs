import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import process from "node:process";
const read = (p) => readFileSync(p, "utf8").replaceAll("\r", "");
const fixture = read("scripts/database.mjs")
  .split("await db.exec(`create schema extensions;")[1]
  .split("`);")[0];
const migrations = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => read("supabase/migrations/" + f))
  .join("\n");
const setup = `set -eu
cd /tmp
export PGHOST=/tmp PGDATABASE=postgres
initdb -A trust -D /tmp/testdb >/dev/null
pg_ctl -D /tmp/testdb -l /tmp/test.log -o "-c listen_addresses='' -k /tmp -c shared_preload_libraries=pg_cron -c cron.database_name=postgres -c cron.launch_active_jobs=off" -w start
export PGOPTIONS='-c client_min_messages=warning -c statement_timeout=120000'
psql -XqAt -v ON_ERROR_STOP=1 <<'SQL'
create schema extensions;
${fixture}
${migrations}
${read("scripts/benchmark.sql")}
SQL
for i in 1 2 3 4 5 6 7 8;do psql -XqAt -v ON_ERROR_STOP=1 -f /tmp/race.sql >"/tmp/out$i" & done
wait
sort /tmp/out* | uniq -c
test "$(grep -hx checked /tmp/out*|wc -l)" = 1
test "$(grep -hx duplicate /tmp/out*|wc -l)" = 7
psql -XqAt -c "select 'post race attendance',count(*) from gym_private.attendance_records"
pg_dump -Fc --exclude-schema=cron -f /tmp/synthetic.dump
createdb restored
pg_restore -l /tmp/synthetic.dump | grep -v 'EXTENSION .*pg_cron' > /tmp/restore.list
pg_restore -e -L /tmp/restore.list -d restored /tmp/synthetic.dump
psql -XqAt -d restored -c "select 'restored',count(*),sum(amount_minor) from gym_private.payments"
test "$(psql -XqAt -d restored -c 'select sum(amount_minor) from gym_private.payments')" = 32400000
test "$(psql -XqAt -d restored -c 'select count(*) from gym_private.members')" = 300
`;
const r = spawnSync(
  "docker",
  [
    "run",
    "--pull=never",
    "--rm",
    "--network",
    "none",
    "-i",
    "--user",
    "postgres",
    "--entrypoint",
    "/bin/bash",
    "public.ecr.aws/supabase/postgres:17.12.0.012",
    "-s",
  ],
  { input: setup, encoding: "utf8", timeout: 300000 },
);
process.stdout.write(r.stdout || "");
process.stderr.write(r.stderr || "");
if (r.error) throw r.error;
process.exitCode = r.status ?? 1;
