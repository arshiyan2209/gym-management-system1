-- Jobs have no client grant. The definer used by the dashboard has tenant-scoped RLS.
create role gymos_retention nologin noinherit nobypassrls;
grant gymos_retention to postgres;
grant usage,create on schema public,gym_private to gymos_retention;
grant execute on function gym_private.actor(uuid,uuid,text),gym_private.coverage(uuid,date,text),
 gym_private.roll(uuid,uuid,date,date,text,uuid,text) to gymos_retention;
alter table gym_private.memberships add column planned_resume date
 check(planned_resume is null or (frozen_on is not null and planned_resume>frozen_on));
create function gym_private.clear_resume() returns trigger language plpgsql set search_path='' as $$
begin
 if new.frozen_on is null then new.planned_resume:=null; end if;
 return new;
end $$;
revoke all on function gym_private.clear_resume from public,anon,authenticated;
create trigger clear_resume before update of frozen_on on gym_private.memberships for each row execute function gym_private.clear_resume();

create table gym_private.reminder_rules(
 id uuid primary key default gen_random_uuid(), gym_id uuid not null references gym_private.gyms(id),
 version integer not null default 1, created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(), kind text not null check(kind in ('renew','due','overdue','expired','absence3','absence7','inactive','thaw')),
 enabled boolean not null, threshold integer not null check(threshold between 0 and 90),
 cooldown integer not null check(cooldown between 1 and 365),
 unique(gym_id,kind),
 check(case when kind='due' then threshold=0 when kind in ('expired','thaw') then true else threshold>0 end)
);
create table gym_private.reminders(
 id uuid primary key default gen_random_uuid(), gym_id uuid not null references gym_private.gyms(id),
 version integer not null default 1, created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(), branch_id uuid not null,
 foreign key(gym_id,branch_id) references gym_private.branches(gym_id,id), unique(gym_id,branch_id,id), member_id uuid not null, membership_id uuid not null,
 foreign key(gym_id,branch_id,member_id,membership_id) references gym_private.memberships(gym_id,branch_id,member_id,id),
 kind text not null, scheduled_date date not null, detail jsonb not null,
 state text not null default 'open' check(state in ('open','approved','snoozed','dismissed','resolved','done')),
 wake_on date, handled_by uuid, foreign key(gym_id,handled_by) references gym_private.gym_users(gym_id,id),
 unique(gym_id,branch_id,membership_id,kind,scheduled_date)
);
create unique index one_reminder on gym_private.reminders(membership_id,kind) where state in ('open','approved','snoozed');
create index reminder_inbox on gym_private.reminders(gym_id,branch_id,state,scheduled_date,id);
create index reminder_subject on gym_private.reminders(member_id,kind,scheduled_date desc);
create table gym_private.notification_outbox(
 id uuid primary key default gen_random_uuid(), gym_id uuid not null references gym_private.gyms(id),
 version integer not null default 1, created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(), branch_id uuid not null,
 foreign key(gym_id,branch_id) references gym_private.branches(gym_id,id), unique(gym_id,branch_id,id), reminder_id uuid not null,
 foreign key(gym_id,branch_id,reminder_id) references gym_private.reminders(gym_id,branch_id,id),
 channel text not null check(channel in ('whatsapp','sms')), consent_at timestamptz not null,
 state text not null check(state in ('ready','failed','cancelled','contacted')),
 attempts integer not null default 0, history jsonb not null default '[]'
);
create unique index active_notification on gym_private.notification_outbox(reminder_id) where state in ('ready','failed');
create index outbox_scope on gym_private.notification_outbox(gym_id,branch_id,reminder_id);
create table gym_private.reminder_runs(
 id uuid primary key default gen_random_uuid(), gym_id uuid not null references gym_private.gyms(id),
 version integer not null default 1, created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(), branch_id uuid not null,
 foreign key(gym_id,branch_id) references gym_private.branches(gym_id,id), unique(gym_id,branch_id,id), local_day date not null, cursor_id uuid, processed integer not null default 0,
 failures integer not null default 0, error_code text, next_at timestamptz not null
);
create index reminder_recent on gym_private.reminder_runs(gym_id,branch_id,created_at desc,id);
create index reminder_batch on gym_private.members(gym_id,branch_id,id);
grant select(id,timezone) on gym_private.gyms to gymos_retention;
create policy retention_zone on gym_private.gyms for select to gymos_retention using(id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid);

grant select on gym_private.members to gymos_retention;
create policy retention_scope on gym_private.members to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);

grant select on gym_private.memberships to gymos_retention;
create policy retention_scope on gym_private.memberships to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);

grant select on gym_private.invoices to gymos_retention;
create policy retention_scope on gym_private.invoices to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);

grant select on gym_private.payments to gymos_retention;
create policy retention_scope on gym_private.payments to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);

grant select on gym_private.adjustments to gymos_retention;
create policy retention_scope on gym_private.adjustments to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);

grant select on gym_private.attendance_records to gymos_retention;
create policy retention_scope on gym_private.attendance_records to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);

grant select on gym_private.gym_schedules to gymos_retention;
create policy retention_scope on gym_private.gym_schedules to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);

grant select on gym_private.holidays to gymos_retention;
create policy retention_scope on gym_private.holidays to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);
alter table gym_private.reminder_rules enable row level security;
alter table gym_private.reminder_rules force row level security;
create trigger stamp before insert or update on gym_private.reminder_rules for each row execute function gym_private.stamp();
grant select,insert,update on gym_private.reminder_rules to gymos_retention;
create policy retention_scope on gym_private.reminder_rules to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid);
alter table gym_private.reminders enable row level security;
alter table gym_private.reminders force row level security;
create trigger stamp before insert or update on gym_private.reminders for each row execute function gym_private.stamp();
grant select,insert,update on gym_private.reminders to gymos_retention;
create policy retention_scope on gym_private.reminders to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);
alter table gym_private.notification_outbox enable row level security;
alter table gym_private.notification_outbox force row level security;
create trigger stamp before insert or update on gym_private.notification_outbox for each row execute function gym_private.stamp();
grant select,insert,update on gym_private.notification_outbox to gymos_retention;
create policy retention_scope on gym_private.notification_outbox to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);
alter table gym_private.reminder_runs enable row level security;
alter table gym_private.reminder_runs force row level security;
create trigger stamp before insert or update on gym_private.reminder_runs for each row execute function gym_private.stamp();
grant select,insert,update on gym_private.reminder_runs to gymos_retention;
create policy retention_scope on gym_private.reminder_runs to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);
grant update(planned_resume) on gym_private.memberships to gymos_retention;
grant insert,select on gym_private.audit_logs to gymos_retention;
create policy retention_log on gym_private.audit_logs to gymos_retention using(
 action like 'reminder.%' and actor_id=gym_private.actor(gym_id,branch_id,'audit.read'));

create function gym_private.rules(g uuid) returns table(kind text,enabled boolean,threshold integer,cooldown integer)
language sql stable set search_path='' as $$
 select v.k,coalesce(r.enabled,true),coalesce(r.threshold,v.days),coalesce(r.cooldown,7)
 from (values ('renew',3),('due',0),('overdue',1),('expired',0),('absence3',3),('absence7',7),('inactive',14),('thaw',3)) v(k,days)
 left join gym_private.reminder_rules r on r.gym_id=g and r.kind=v.k
$$;

-- A scheduled evaluation and a last-minute owner review share the same conditions.
create function gym_private.matches(g uuid,b uuid,m uuid,d date,z text)
returns table(subject uuid,rule text,detail jsonb,cool integer)
language sql stable set search_path='' as $$
 with rules as materialized (select * from gym_private.rules(g) where enabled),
 terms as materialized (
 select t.* from gym_private.memberships t join gym_private.members p on p.id=t.member_id
 where t.gym_id=g and t.branch_id=b and t.member_id=m and t.cancelled_at is null and p.archived_at is null
 ), charges as (
 select t.id,i.due_date,i.currency,i.number,i.amount_minor-coalesce((select sum(p.amount_minor-
    coalesce((select sum(a.amount_minor) from gym_private.adjustments a where a.payment_id=p.id),0))
    from gym_private.payments p where p.invoice_id=i.id),0) as balance
 from terms t join gym_private.invoices i on i.membership_id=t.id where i.due_date<=d
 ), current_term as materialized (
 select * from terms where start_date<=d and end_date>d and frozen_on is null
 ), days as (
 select r.d,r.mark from current_term t cross join lateral gym_private.roll(g,b,greatest(d-365,
    coalesce((select min(start_date) from terms),d)),d,z,t.member_id,null) r
 where r.blocked is null and r.mark<>'Excused' and (r.d<$4 or r.mark in ('Present','Absent'))
 ), sequence as (
 select mark,count(*) filter(where mark<>'Absent') over(order by d desc) breaks,
 count(*) filter(where mark='Present') over(order by d desc) visits from days
 ), streak as (
 select count(*) filter(where breaks=0) missed,count(*) filter(where visits=0) idle from sequence
 )
 select c.id,r.kind,jsonb_build_object('balance',c.balance::text,'currency',c.currency,'invoice',c.number,'date',c.due_date),r.cooldown
 from charges c join rules r on (r.kind='due' and c.due_date=d) or (r.kind='overdue' and d-c.due_date>=r.threshold)
 where c.balance>0
 union all
 select t.id,r.kind,jsonb_build_object('date',case when r.kind='thaw' then t.planned_resume else t.end_date end,'plan',t.label),r.cooldown
 from terms t cross join rules r
 where (r.kind='thaw' and t.frozen_on is not null and t.planned_resume between d and d+r.threshold)
 or (t.frozen_on is null and t.start_date<=d and not exists(select from terms n where n.start_date>=t.end_date)
 and ((r.kind='renew' and t.end_date>d and t.end_date<=d+r.threshold)
 or (r.kind='expired' and d-t.end_date between r.threshold and r.threshold+30)))
 union all
 select t.id,r.kind,jsonb_build_object('days',case when r.kind='inactive' then s.idle else s.missed end),r.cooldown
 from current_term t cross join streak s cross join rules r
 where (r.kind='inactive' and s.idle>=r.threshold)
 or (r.kind in ('absence3','absence7') and s.missed>=r.threshold
 and not exists(select from rules h where h.kind in ('absence3','absence7') and h.threshold<=s.missed and (h.threshold,h.kind)>(r.threshold,r.kind)))
$$;

create function gym_private.reconcile(g uuid,b uuid,m uuid,d date,z text,generate_new boolean)
returns void language plpgsql set search_path='' as $$
declare hits jsonb; hit jsonb; rid uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(m::text,17));
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into hits from gym_private.matches(g,b,m,d,z) x;
 update gym_private.reminders r set state='resolved'
 where r.member_id=m and r.state in ('open','approved','snoozed')
 and not exists(select from jsonb_array_elements(hits) h where h->>'rule'=r.kind and (h->>'subject')::uuid=r.membership_id);
 update gym_private.notification_outbox o set state='cancelled'
 from gym_private.reminders r join gym_private.members p on p.id=r.member_id
 where r.member_id=m and o.reminder_id=r.id and o.state in ('ready','failed')
 and (r.state<>'approved' or p.consent_at is distinct from o.consent_at or
 not (case when o.channel='sms' then p.sms else p.whatsapp end));
 update gym_private.reminders r set state='open',wake_on=null
 where r.member_id=m and ((r.state='snoozed' and r.wake_on<=d) or
 (r.state='approved' and not exists(select from gym_private.notification_outbox o where o.reminder_id=r.id and o.state in ('ready','failed'))));
 for hit in select value from jsonb_array_elements(hits) loop
   select id into rid from gym_private.reminders where membership_id=(hit->>'subject')::uuid
    and kind=hit->>'rule' and state in ('open','approved','snoozed');
   if found then
     -- A revised amount or planned date needs a fresh decision.
     if exists(select from gym_private.reminders where id=rid and state='approved' and detail is distinct from hit->'detail'
       and kind in ('renew','due','overdue','expired','thaw')) then
       update gym_private.notification_outbox set state='cancelled' where reminder_id=rid and state in ('ready','failed');
       update gym_private.reminders set state='open' where id=rid;
     end if;
     update gym_private.reminders set detail=hit->'detail' where id=rid and detail is distinct from hit->'detail';
   elsif generate_new and not exists(select from gym_private.reminders r where r.membership_id=(hit->>'subject')::uuid
    and ((r.kind='due' and hit->>'rule'='overdue' and r.wake_on>d)
      or (r.kind=hit->>'rule' and (r.scheduled_date=d or (r.state in ('done','dismissed') and
      (r.updated_at at time zone z)::date>d-(hit->>'cool')::int))))) then
     insert into gym_private.reminders(gym_id,branch_id,member_id,membership_id,kind,scheduled_date,detail)
     values(g,b,m,(hit->>'subject')::uuid,hit->>'rule',d,hit->'detail') on conflict do nothing;
   end if;
 end loop;
end $$;

create function gym_private.reminder_step(g uuid,b uuid,z text,manual boolean default false) returns text
language plpgsql set search_path='' as $$
declare
 prev gym_private.reminder_runs; d date:=(statement_timestamp() at time zone z)::date;
 last_id uuid; m uuid; n int:=0; failures_ int; retry_at timestamptz;
begin
 if not pg_try_advisory_xact_lock(hashtextextended(b::text,91)) then return 'busy'; end if;
 select * into prev from gym_private.reminder_runs where gym_id=g and branch_id=b order by created_at desc,id limit 1;
 if not manual and prev.next_at>statement_timestamp() then return 'waiting'; end if;
 last_id:=prev.cursor_id;
 begin
   for m in select id from gym_private.members where gym_id=g and branch_id=b and
     (last_id is null or id>last_id) order by id limit 25 loop
     perform gym_private.reconcile(g,b,m,d,z,true);
     last_id:=m;
     n:=n+1;
   end loop;
   if n<25 then last_id:=null; end if;
   retry_at:=case when last_id is null then least(statement_timestamp()+interval '1 hour',
     (d+1+time '08:00') at time zone z) else statement_timestamp()+interval '30 seconds' end;
   insert into gym_private.reminder_runs(gym_id,branch_id,local_day,cursor_id,processed,next_at)
   values(g,b,d,last_id,n,retry_at);
   return 'ok';
 exception when others then
   failures_:=coalesce(prev.failures,0)+1;
   insert into gym_private.reminder_runs(gym_id,branch_id,local_day,cursor_id,failures,error_code,next_at)
   values(g,b,d,prev.cursor_id,failures_,sqlstate,statement_timestamp()+make_interval(mins=>least(60,1<<least(6,failures_-1))));
   return 'failed';
 end;
end $$;

-- Only the scheduler's database role can run across gyms.
create function gym_private.reminder_tick() returns integer language plpgsql set search_path='' as $$
declare x record; count_ int:=0;
begin
 for x in
   select g.id gym,b.id branch,g.timezone from gym_private.gyms g join gym_private.branches b on b.gym_id=g.id
   left join lateral (select next_at,cursor_id,failures from gym_private.reminder_runs j
     where j.gym_id=g.id and j.branch_id=b.id order by j.created_at desc,j.id limit 1) s on true
   where g.archived_at is null and g.suspended_at is null and b.archived_at is null
    and (s.next_at is null or s.next_at<=statement_timestamp())
    and ((statement_timestamp() at time zone g.timezone)::time>=time '08:00' or s.cursor_id is not null or s.failures>0)
    and exists(select from gym_private.members m where m.gym_id=g.id and m.branch_id=b.id)
   order by s.next_at nulls first,b.id limit 8
 loop
   perform gym_private.reminder_step(x.gym,x.branch,x.timezone);
   count_:=count_+1;
 end loop;
 return count_;
end $$;
revoke all on function gym_private.reminder_tick() from public,anon,authenticated;
revoke all on function gym_private.rules(uuid) from public,anon,authenticated;
grant execute on function gym_private.rules(uuid) to gymos_retention;
revoke all on function gym_private.matches(uuid,uuid,uuid,date,text) from public,anon,authenticated;
grant execute on function gym_private.matches(uuid,uuid,uuid,date,text) to gymos_retention;
revoke all on function gym_private.reconcile(uuid,uuid,uuid,date,text,boolean) from public,anon,authenticated;
grant execute on function gym_private.reconcile(uuid,uuid,uuid,date,text,boolean) to gymos_retention;
revoke all on function gym_private.reminder_step(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function gym_private.reminder_step(uuid,uuid,text,boolean) to gymos_retention;

create function public.gymos_reminders(p_gym uuid,p_branch uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 g uuid:=p_gym; b uuid:=p_branch; filter_mid uuid:=(p_data->>'member')::uuid; skip_count integer:=greatest(0,least(100000,coalesce((p_data->>'offset')::integer,0))); who uuid:=gym_private.actor(g,b,'audit.read');
 op text:=p_data->>'action'; rid uuid:=(p_data->>'id')::uuid; ch text:=p_data->>'channel';
 z text; d date; m uuid; task gym_private.reminders; person gym_private.members;
 outcome text; target uuid; result jsonb; delay_days int;
begin
 if who is null or op is null or op not in ('read','run','rule','plan','approve','dismiss','snooze','contacted','failed','retry') then raise insufficient_privilege; end if;
 perform set_config('gymos.reminder_gym',g::text,true);
 perform set_config('gymos.reminder_branch',b::text,true);
 select timezone into strict z from gym_private.gyms where id=g;
 d:=(statement_timestamp() at time zone z)::date;
 perform pg_advisory_xact_lock(hashtextextended(b::text,91));
 if op<>'read' and (select count(*) from gym_private.audit_logs where gym_id=g and branch_id=b and actor_id=who
  and action='reminder.'||op and created_at>=statement_timestamp()-interval '1 minute')>=(case when op='run' then 6 else 60 end)
 then raise exception 'Rate limit' using errcode='P0429'; end if;
 if op='run' then
   outcome:=gym_private.reminder_step(g,b,z,true);
 elsif op='rule' then
   insert into gym_private.reminder_rules(gym_id,kind,enabled,threshold,cooldown)
   values(g,p_data->>'kind',(p_data->>'enabled')::boolean,(p_data->>'threshold')::integer,(p_data->>'cooldown')::integer)
   on conflict(gym_id,kind) do update set enabled=excluded.enabled,threshold=excluded.threshold,cooldown=excluded.cooldown returning id into target;
 elsif op='plan' then
   if (p_data->>'date')::date<d or not isfinite((p_data->>'date')::date) then raise check_violation; end if;
   update gym_private.memberships set planned_resume=(p_data->>'date')::date where id=rid and frozen_on is not null
     and version=(p_data->>'version')::int returning id into strict target;
 elsif op='read' then
   for m in select distinct member_id from (select member_id from gym_private.reminders
     where gym_id=g and branch_id=b and (filter_mid is null or member_id=filter_mid) and state in ('open','approved','snoozed')
     order by (state='snoozed'),scheduled_date,id offset skip_count limit 50) q order by member_id
   loop perform gym_private.reconcile(g,b,m,d,z,false); end loop;
   select jsonb_build_object('today',d,'rules',(select jsonb_agg(to_jsonb(r) order by kind) from gym_private.rules(g) r),
    'runs',coalesce((select jsonb_agg(to_jsonb(j)) from
     (select id,created_at,processed,error_code,failures,next_at,cursor_id is not null as more from gym_private.reminder_runs
       where gym_id=g and branch_id=b order by created_at desc,id limit 12) j),'[]'),
    'frozen',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',p.name,'code',p.code,'version',t.version,
       'since',t.frozen_on,'date',t.planned_resume)) from gym_private.memberships t join gym_private.members p on p.id=t.member_id
       where t.frozen_on is not null and p.archived_at is null),'[]'),
    'items',coalesce((select jsonb_agg(to_jsonb(i)) from (select r.id,r.version,r.kind,r.detail,r.state,r.wake_on,r.scheduled_date,
      p.id member,p.name,p.code,p.whatsapp,p.sms,o.channel,o.state delivery,o.attempts
      from gym_private.reminders r join gym_private.members p on p.id=r.member_id
      left join gym_private.notification_outbox o on o.reminder_id=r.id and o.state in ('ready','failed')
      where r.gym_id=g and r.branch_id=b and r.state in ('open','approved','snoozed')
       and (filter_mid is null or r.member_id=filter_mid) and p.archived_at is null order by (r.state='snoozed'),r.scheduled_date,r.id offset skip_count limit 50) i),'[]'),
    'history',coalesce((select jsonb_agg(to_jsonb(h)) from (select r.id,r.kind,r.state,p.code,r.updated_at
      from gym_private.reminders r join gym_private.members p on p.id=r.member_id
      where (filter_mid is null or r.member_id=filter_mid) and r.state in ('done','dismissed','resolved') order by r.updated_at desc limit 20) h),'[]')
   ) into result;
   return result;
 else
   select member_id into strict m from gym_private.reminders where id=rid;
   select * into strict person from gym_private.members where id=m;
   perform gym_private.reconcile(g,b,m,d,z,false);
   select * into strict task from gym_private.reminders where id=rid for update;
   if task.version is distinct from (p_data->>'version')::int or task.state not in ('open','approved','snoozed') then
     return jsonb_build_object('result','changed'); end if;
   target:=rid;
   if op in ('dismiss','snooze') then
     if op='snooze' then
       delay_days:=(p_data->>'days')::int;
       if delay_days is null or delay_days not between 1 and 90 then raise check_violation; end if;
     end if;
     update gym_private.notification_outbox set state='cancelled' where reminder_id=rid and state in ('ready','failed');
     update gym_private.reminders set handled_by=who,state=case when op='dismiss' then 'dismissed' else 'snoozed' end,wake_on=d+delay_days where id=rid;
   elsif op='approve' then
     if task.state<>'open' or person.consent_at is null or person.phone_e164 is null
      or not coalesce((ch='whatsapp' and person.whatsapp) or (ch='sms' and person.sms),false) then raise insufficient_privilege; end if;
     insert into gym_private.notification_outbox(gym_id,branch_id,reminder_id,channel,consent_at,state)
       values(g,b,rid,ch,person.consent_at,'ready');
     update gym_private.reminders set handled_by=who,state='approved' where id=rid;
   else
     if task.state<>'approved' then raise check_violation; end if;
     update gym_private.notification_outbox set state=case when op='retry' then 'ready' else op end,
       attempts=attempts+case when op='retry' then 0 else 1 end,
       history=history||jsonb_build_array(jsonb_build_object('at',statement_timestamp(),'actor',who,'action',op))
       where reminder_id=rid and state=case when op='retry' then 'failed' else 'ready' end and attempts<3;
     if not found then raise check_violation; end if;
     update gym_private.reminders set handled_by=who,state=case when op='contacted' then 'done' else 'approved' end where id=rid;
   end if;
 end if;
 insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
 values(g,b,who,'reminder.'||op,coalesce(target,b),gen_random_uuid());
 return jsonb_build_object('result',coalesce(outcome,'ok'));
end $$;
alter function public.gymos_reminders(uuid,uuid,jsonb) owner to gymos_retention;
revoke all on function public.gymos_reminders(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_reminders(uuid,uuid,jsonb) to authenticated;
revoke create on schema public,gym_private from gymos_retention;

do $$
begin
 if exists(select from pg_available_extensions where name='pg_cron') then
   create extension if not exists pg_cron;
   perform cron.schedule('gymos-retention','* * * * *','select gym_private.reminder_tick()');
 end if;
end $$;
