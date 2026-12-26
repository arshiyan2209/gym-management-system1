# Synthetic performance and recovery

Run node scripts/benchmark.mjs with Docker Desktop and the local public.ecr.aws/supabase/postgres:17.12.0.012 image. The script uses the disposable Auth fixture from scripts/database.mjs and checked-in migrations. Docker networking is off, the server listens only on its local socket, Cron launches are disabled and no real project data is copied. No host volumes. This exercise does not target a remote service.

Three gyms with one branch and 100 members each. 90 days of membership history, 23,100 non-Sunday attendance marks including absences, 300 invoices and 540 installments including partial balances. Each operation is one PostgreSQL statement from psql against one branch with authenticated RLS. Two observations on the Windows Docker workstation, with other checks in progress. No production network, percentile estimate or sustained-load guarantee.

| Operation | First ms | Repeat ms |
|---|---:|---:|
| Analytics summary | 183.289 | 56.493 |
| Name contains Member 9, 11 matches | 735.455 | 356.718 |
| Directory page 8, 10 rows | 1587.385 | 631.657 |
| One attendance mark | 169.137 | 95.974 |
| One manual reminder batch | 674.865 | 333.524 |

Two runs each produced one accepted and seven duplicate results from eight parallel independent psql processes checking in the same member via manual ID. Final attendance count 23,102 includes the separate manual mark. Process start times differ. This checks duplicate handling, not peak throughput.

EXPLAIN on representative base-table predicates used attendance_day for date lookup and a bitmap scan on members_trainer for branch scope with a residual substring filter. These plans do not include all RPC authorization costs. Directory pagination was the slowest observed operation. Start with a small cohort, record real latencies without identifiers and investigate repeated policy checks, substring indexing and keyset pagination before adding larger gyms. No broad index was added without evidence of improvement.

Private relation storage including indexes was 17,137,664 and 16,760,832 bytes before the final marks. This excludes Auth, WAL, R2, backups and service overhead. Measure actual project usage weekly. Baseline Vite emitted 30 JS chunks totaling 2,895,956 bytes before compression. Entry 486.65 kB (155.58 kB gzip). Dynamic chunks load on demand. Recheck on low-end phones and mobile networks.

First restore failed because pg_cron can only be installed in the configured database. Repeat excluded cron metadata and its extension, restored application data into a second database in the same isolated cluster, and verified 300 members and 540 payments totaling 32,400,000 paise. Roles already existed. This does not demonstrate hosted Auth, photo recovery, Cron installation or cross-cluster role restoration.
