-- Run read-only from the operator SQL console. No member fields or error text.
select count(*) as enabled_jobs from cron.job where jobname='gymos-retention' and active and schedule='* * * * *';
select max(end_time) filter(where status='succeeded') as last_ok,
 count(*) filter(where status='failed') as failed_last_hour
 from cron.job_run_details join cron.job using(jobid)
 where jobname='gymos-retention' and start_time>now()-interval '1 hour';
select count(*) filter(where failures>0) as failed_batches,
 max(failures) as max_retries, sum(processed) as members_processed
 from gym_private.reminder_runs where created_at>now()-interval '24 hours';
select pg_database_size(current_database()) as db_bytes,
 (select count(*) from pg_stat_activity where datname=current_database()) as connections,
 current_setting('max_connections') as server_limit;
select count(*) as private_tables,bool_and(relrowsecurity and relforcerowsecurity) as all_forced
 from pg_class where relnamespace='gym_private'::regnamespace and relkind='r';
