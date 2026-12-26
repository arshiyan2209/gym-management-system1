alter table gym_private.attendance_records
 add column status text not null default 'Present' check(status in ('Present','Absent','Excused','Not marked')),
 add column visits jsonb not null default '[]' check(jsonb_typeof(visits)='array'),
 add column edits jsonb not null default '[]' check(jsonb_typeof(edits)='array');
alter table gym_private.gym_schedules
 add column effective date not null default '1900-01-01',
 add column closed boolean not null default false,
 add column strict_close boolean not null default false;
-- Allow subsequent versions of the same opening time.
do $$
declare k text;
begin
 select conname into strict k from pg_constraint where conrelid='gym_private.gym_schedules'::regclass
 and contype='u' and pg_get_constraintdef(oid) like '%iso_weekday%';
 execute format('alter table gym_private.gym_schedules drop constraint %I',k);
end $$;
create unique index schedule_versions on gym_private.gym_schedules(gym_id,branch_id,iso_weekday,effective,opens_at);
alter table gym_private.members add column training_days jsonb not null default '{}';
alter table gym_private.holidays add column removed boolean not null default false;
create table gym_private.attendance_days(
 id uuid primary key default gen_random_uuid(),
 gym_id uuid not null,branch_id uuid not null,local_date date not null,
 finalized boolean not null, version integer not null default 1,
 created_at timestamptz not null default statement_timestamp(),updated_at timestamptz not null default statement_timestamp(),
 foreign key(gym_id,branch_id) references gym_private.branches(gym_id,id),
 unique(gym_id,branch_id,local_date)
);
alter table gym_private.attendance_days enable row level security;
alter table gym_private.attendance_days force row level security;
create trigger stamp before insert or update on gym_private.attendance_days for each row execute function gym_private.stamp();

create function gym_private.desk(g uuid,b uuid) returns uuid language sql stable set search_path='' as $$
 select coalesce(gym_private.actor(g,b,'attendance.read'),gym_private.actor(g,b,'registry.lookup'),gym_private.actor(g,b,'registry.assigned'))
$$;
revoke all on function gym_private.desk from public,anon,authenticated;
grant execute on function gym_private.desk to gymos_registry;
grant update(training_days) on gym_private.members to gymos_registry;
grant select,insert,update on gym_private.attendance_records,gym_private.attendance_days,gym_private.gym_schedules,gym_private.holidays to gymos_registry;
create policy calendar_read on gym_private.gym_schedules for select to gymos_registry using(gym_private.desk(gym_id,branch_id) is not null);
create policy calendar_write on gym_private.gym_schedules to gymos_registry using(gym_private.actor(gym_id,branch_id,'registry.manage') is not null);
create policy calendar_read on gym_private.holidays for select to gymos_registry using(gym_private.desk(gym_id,branch_id) is not null);
create policy calendar_write on gym_private.holidays to gymos_registry using(gym_private.actor(gym_id,branch_id,'registry.manage') is not null);
create policy calendar_read on gym_private.attendance_days for select to gymos_registry using(gym_private.desk(gym_id,branch_id) is not null);
create policy calendar_write on gym_private.attendance_days to gymos_registry using(gym_private.actor(gym_id,branch_id,'registry.manage') is not null);
create policy register_visits on gym_private.attendance_records to gymos_registry
 using(exists(select from gym_private.members m where m.id=member_id))
 with check(gym_private.actor(gym_id,branch_id,'attendance.read') is not null or gym_private.actor(gym_id,branch_id,'registry.lookup') is not null);
create policy visit_log on gym_private.audit_logs for insert to gymos_registry
 with check(actor_id=gym_private.desk(gym_id,branch_id) and action like 'attendance.%');
create policy visit_budget on gym_private.audit_logs for select to gymos_registry
 using(actor_id=gym_private.desk(gym_id,branch_id) and action like 'attendance.%');

-- Reconstruct the effective state on a civil date, including completed pauses.
create function gym_private.coverage(m uuid,d date,z text) returns uuid language sql stable set search_path='' as $$
 select t.id from gym_private.memberships t where t.member_id=m and d>=t.start_date and d<t.end_date
 and (t.cancelled_at is null or d<coalesce((t.history->-1->>'date')::date,(t.cancelled_at at time zone z)::date))
 and (t.frozen_on is null or d<t.frozen_on)
 and coalesce((select e->>'action' from jsonb_array_elements(t.history) with ordinality h(e,n)
 where e->>'action' in ('freeze','resume') and (e->>'date')::date<=d order by n desc limit 1),'resume')<>'freeze'
 order by t.created_at desc limit 1
$$;
revoke all on function gym_private.coverage from public,anon,authenticated;
grant execute on function gym_private.coverage to gymos_registry;
create index attendance_terms on gym_private.memberships(member_id,start_date,end_date);

create function gym_private.roll(g uuid,b uuid,lo date,hi date,z text,mid uuid,lookup_code text)
returns table(person uuid,display_name text,member_code text,d date,term uuid,blocked text,mark text,rev integer,sessions jsonb,history jsonb,weekdays text)
language sql stable set search_path='' as $$
 with dates as (select lo+i as day from generate_series(0,hi-lo) i),
 roster as materialized (
 select m.id,m.name,m.code,day,m.joined_on,m.archived_at,
 coalesce((select value from jsonb_each_text(m.training_days) where key<=day::text order by key desc limit 1),'1234567') days,
 gym_private.coverage(m.id,day,z) contract
 from gym_private.members m cross join dates
 where m.gym_id=g and m.branch_id=b and (mid is null or m.id=mid)
 and (lookup_code is null or m.code=lookup_code)
 and (m.archived_at is null or mid is not null or (m.archived_at at time zone z)::date>=lo)
 )
 select r.id,r.name,r.code,r.day,r.contract,
 case when h.id is not null then 'Holiday' when s.closed then 'Gym closed'
 when r.joined_on>r.day or (r.archived_at at time zone z)::date<=r.day then 'Outside register'
 when position(extract(isodow from r.day)::int::text in r.days)=0 then 'Rest day'
 when r.contract is null then 'No eligible membership' end,
 coalesce(a.status,'Not marked'),coalesce(a.version,0),coalesce(a.visits,'[]'),coalesce(a.edits,'[]'),r.days
 from roster r
 left join lateral (select closed from gym_private.gym_schedules where gym_id=g and branch_id=b
 and iso_weekday=extract(isodow from r.day) and effective<=r.day order by effective desc,opens_at limit 1) s on true
 left join gym_private.holidays h on h.gym_id=g and h.branch_id=b and h.local_date=r.day and not h.removed
 left join gym_private.attendance_records a on a.gym_id=g and a.branch_id=b and a.member_id=r.id and a.local_date=r.day and a.voided_at is null
$$;
revoke all on function gym_private.roll from public,anon,authenticated;
grant execute on function gym_private.roll to gymos_registry;

grant create on schema public to gymos_registry;
create function public.gymos_attendance(p_gym uuid,p_branch uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 g uuid:=p_gym; b uuid:=p_branch; who uuid:=gym_private.desk(g,b);
 manager boolean:=gym_private.actor(g,b,'registry.manage') is not null;
 limited boolean:=gym_private.actor(g,b,'registry.lookup') is not null;
 trainer boolean:=gym_private.actor(g,b,'registry.assigned') is not null;
 op text:=p_data->>'action'; mode text:=p_data->>'mode';
 mid uuid:=(p_data->>'member')::uuid; code_filter text;
 z text; today date; day date; lo date; hi date; schedule gym_private.gym_schedules;
 locked boolean; output jsonb; item jsonb; rowdata record; wanted text:=p_data->>'status';
 reason text:=btrim(p_data->>'reason'); weekdays_value text:=p_data->>'days';
 instant timestamptz; moments jsonb; event jsonb; target uuid; n integer;
begin
 if who is null or op is null or op not in ('read','export','mark','checkout','again','schedule','personal','holiday','finalize','reopen') then raise insufficient_privilege; end if;
 select timezone into strict z from gym_private.gyms where id=g;
 today:=(statement_timestamp() at time zone z)::date;
 day:=coalesce((p_data->>'date')::date,today);
 if day not between date '1900-01-01' and date '9998-12-31' then raise check_violation; end if;
 if limited then
   code_filter:=nullif(btrim(p_data->>'code'),'');
   if code_filter is null or day<>today or op not in ('read','mark') or mode is distinct from 'daily' then raise insufficient_privilege; end if;
 end if;
 if (trainer and op<>'read') or (op='export' and gym_private.actor(g,b,'registry.csv') is null)
 or (op in ('schedule','personal','holiday','finalize','reopen') and not manager) then raise insufficient_privilege; end if;
 if op<>'read' then
   perform pg_advisory_xact_lock(hashtextextended(b::text,71));
   if (select count(*) from gym_private.audit_logs where gym_id=g and branch_id=b and actor_id=who
     and action like 'attendance.%' and created_at>=statement_timestamp()-interval '1 minute')>=180 then
     raise exception 'Rate limit' using errcode='P0429';
   end if;
 end if;
 select * into schedule from gym_private.gym_schedules where gym_id=g and branch_id=b
 and iso_weekday=extract(isodow from day) and effective<=day order by effective desc,opens_at limit 1;
 locked:=exists(select from gym_private.attendance_days where gym_id=g and branch_id=b and local_date=day and finalized);
 if op in ('read','export') then
   lo:=case mode when 'week' then day-extract(isodow from day)::int+1 when 'month' then date_trunc('month',day::timestamp)::date else day end;
   hi:=case mode when 'week' then lo+6 when 'month' then (lo+interval '1 month')::date-1 else day end;
   select jsonb_build_object('today',today,'date',day,'locked',locked,'strict',coalesce(schedule.strict_close,false),
    'closed',coalesce(schedule.closed,false),'open',coalesce(schedule.opens_at,'06:00')::text,'close',coalesce(schedule.closes_at,'22:00')::text,
    'holiday',(select name from gym_private.holidays where gym_id=g and branch_id=b and local_date=day and not removed),
    'rows',coalesce(jsonb_agg(jsonb_build_object('id',r.person,'name',r.display_name,'code',r.member_code,'date',r.d,
      'blocked',r.blocked,'status',r.mark,'version',r.rev,'sessions',r.sessions,'days',r.weekdays,
      'history',case when manager and mode='daily' then r.history else '[]'::jsonb end)
       order by r.display_name,r.person,r.d),'[]')) into output from gym_private.roll(g,b,lo,hi,z,mid,code_filter) r;
   if op='read' then return output; end if;
 elsif locked and op<>'reopen' then raise check_violation;
 elsif op in ('schedule','personal') then
   if day<today or exists(select from gym_private.attendance_days where gym_id=g and branch_id=b and local_date>=day and finalized) then raise check_violation; end if;
   if op='personal' then
     if weekdays_value is null or weekdays_value !~ '^[1-7]{1,7}$' then raise check_violation; end if;
     update gym_private.members set training_days=training_days||jsonb_build_object(day::text,weekdays_value)
      where gym_id=g and branch_id=b and id=mid returning id into strict target;
   else
     delete from gym_private.gym_schedules where gym_id=g and branch_id=b and effective=day and iso_weekday=extract(isodow from day);
     insert into gym_private.gym_schedules(gym_id,branch_id,iso_weekday,effective,opens_at,closes_at,closed,strict_close)
     values(g,b,extract(isodow from day),day,(p_data->>'open')::time,(p_data->>'close')::time,(p_data->>'closed')::boolean,(p_data->>'strict')::boolean)
     returning id into target;
   end if;
 elsif op='holiday' then
   insert into gym_private.holidays(gym_id,branch_id,local_date,name,removed)
   values(g,b,day,coalesce(nullif(btrim(p_data->>'name'),''),'Holiday'),(p_data->>'removed')::boolean)
   on conflict(gym_id,branch_id,local_date) do update set name=excluded.name,removed=excluded.removed returning id into target;
 elsif op in ('finalize','reopen') then
   if day>today or (op='reopen')<>locked then raise check_violation; end if;
   if op='finalize' and schedule.strict_close and exists(select from gym_private.roll(g,b,day,day,z,null,null)
     where blocked is null and mark='Not marked') then raise exception 'Unmarked' using errcode='P0701'; end if;
   insert into gym_private.attendance_days(gym_id,branch_id,local_date,finalized)
   values(g,b,day,op='finalize') on conflict(gym_id,branch_id,local_date) do update set finalized=excluded.finalized returning id into target;
 else
   if day>today or (day<today and not manager) or jsonb_typeof(p_data->'items') is distinct from 'array'
   or jsonb_array_length(p_data->'items') not between 1 and 100 then raise check_violation; end if;
   for item in select value from jsonb_array_elements(p_data->'items') order by value->>'id' loop
     mid:=(item->>'id')::uuid;
     if mid is null then raise check_violation; end if;
     perform pg_advisory_xact_lock(hashtextextended(mid::text,17));
     select * into strict rowdata from gym_private.roll(g,b,day,day,z,mid,code_filter);
     if rowdata.rev is distinct from (item->>'version')::integer or rowdata.blocked is not null then raise check_violation; end if;
     moments:=rowdata.sessions;
     n:=jsonb_array_length(moments);
     instant:=statement_timestamp();
     if op='mark' then
       if wanted is null or wanted not in ('Present','Absent','Excused','Not marked') or wanted=rowdata.mark then raise check_violation; end if;
       if (rowdata.mark<>'Not marked' or wanted='Excused' or day<today) and
          (not manager or coalesce(length(reason),0) not between 1 and 200) then raise insufficient_privilege; end if;
       if limited and wanted<>'Present' then raise insufficient_privilege; end if;
       if wanted='Present' and day<today then
         instant:=(day+(p_data->>'time')::time) at time zone z;
         if instant is null or (instant at time zone z)::date<>day then raise check_violation; end if;
       end if;
       moments:=case when wanted='Present' then jsonb_build_array(jsonb_build_object('in',instant)) else '[]'::jsonb end;
     else
       if day<>today or rowdata.mark<>'Present' or n=0 or (op='again' and n>=50) then raise check_violation; end if;
       wanted:='Present';
       if op='checkout' then
         if moments->-1 ? 'out' then raise check_violation; end if;
         moments:=jsonb_set(moments,array[(n-1)::text,'out'],to_jsonb(instant));
       else
         if not (moments->-1 ? 'out') then raise check_violation; end if;
         moments:=moments||jsonb_build_array(jsonb_build_object('in',instant));
       end if;
     end if;
     event:=jsonb_build_object('at',statement_timestamp(),'actor',who,'action',op,'before',rowdata.mark,
       'status',wanted,'reason',left(reason,200),'sessions',moments);
     insert into gym_private.attendance_records(gym_id,branch_id,member_id,membership_id,local_date,source,status,visits,edits)
     values(g,b,mid,rowdata.term,day,'manual',wanted,moments,jsonb_build_array(event))
     on conflict(gym_id,branch_id,member_id,local_date) where voided_at is null do update
      set status=excluded.status,visits=excluded.visits,edits=gym_private.attendance_records.edits||excluded.edits,
       membership_id=excluded.membership_id returning id into target;
     insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
      values(g,b,who,'attendance.'||op,target,gen_random_uuid());
   end loop;
   return '{}'::jsonb;
 end if;
 insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
 values(g,b,who,'attendance.'||op,coalesce(target,b),gen_random_uuid());
 return coalesce(output,'{}');
end $$;
alter function public.gymos_attendance(uuid,uuid,jsonb) owner to gymos_registry;
revoke all on function public.gymos_attendance(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_attendance(uuid,uuid,jsonb) to authenticated;
revoke create on schema public from gymos_registry;
grant delete on gym_private.gym_schedules to gymos_registry;
