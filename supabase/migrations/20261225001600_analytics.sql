create table gym_private.analytics_settings(
 id uuid primary key default gen_random_uuid(), gym_id uuid not null unique references gym_private.gyms(id),
 high integer not null check(high between 2 and 100),
 moderate integer not null check(moderate between 1 and high-1),
 idle integer not null check(idle between 1 and 90),
 created_at timestamptz not null default statement_timestamp(),updated_at timestamptz not null default statement_timestamp(),
 version integer not null default 1
);
alter table gym_private.analytics_settings enable row level security;
alter table gym_private.analytics_settings force row level security;
create trigger stamp before insert or update on gym_private.analytics_settings for each row execute function gym_private.stamp();
grant select,insert,update on gym_private.analytics_settings to gymos_retention;
create policy analytics_scope on gym_private.analytics_settings to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid);
create policy analytics_log on gym_private.audit_logs to gymos_retention using(
 action in ('analytics.settings','analytics.export') and actor_id=gym_private.actor(gym_id,branch_id,'audit.read'));
create index analytics_periods on gym_private.memberships(gym_id,branch_id,start_date,end_date);
create index analytics_due on gym_private.invoices(gym_id,branch_id,issued_on);
create index analytics_present on gym_private.attendance_records(gym_id,branch_id,local_date,member_id)
 where status='Present' and voided_at is null;

-- Expand covered dates only. Match the register's local dates, pauses and exclusions.
create function gym_private.analytics_days(g uuid,b uuid,lo date,hi date,z text)
returns table(person uuid,day_key date,mark text)
language sql stable set search_path='' as $$
 with calendar as materialized (
   select lo+i d from generate_series(0,hi-lo) i
 ), opened as materialized (
   select c.d,extract(isodow from c.d)::int::text weekday from calendar c
   where not exists(select from gym_private.holidays h where h.gym_id=g and h.branch_id=b and h.local_date=c.d and not h.removed)
    and not coalesce((select s.closed from gym_private.gym_schedules s where s.gym_id=g and s.branch_id=b
      and s.iso_weekday=extract(isodow from c.d) and s.effective<=c.d order by s.effective desc,s.opens_at limit 1),false)
 ), covered as (
   select distinct t.member_id,c.d from gym_private.memberships t
   join gym_private.members m on m.id=t.member_id
   join opened c on c.d>=greatest(t.start_date,m.joined_on) and c.d<t.end_date
   where t.gym_id=g and t.branch_id=b and t.start_date<=hi and t.end_date>lo
    and (m.archived_at is null or c.d<(m.archived_at at time zone z)::date)
    and (t.cancelled_at is null or c.d<coalesce((t.history->-1->>'date')::date,(t.cancelled_at at time zone z)::date))
    and (t.frozen_on is null or c.d<t.frozen_on)
    and (m.training_days='{}' or position(c.weekday in coalesce((select value from jsonb_each_text(m.training_days)
       where key<=c.d::text order by key desc limit 1),'1234567'))>0)
    and (jsonb_array_length(t.history)<2 or coalesce((select e->>'action' from jsonb_array_elements(t.history) with ordinality h(e,n)
       where e->>'action' in ('freeze','resume') and (e->>'date')::date<=c.d order by n desc limit 1),'resume')<>'freeze')
 )
 select c.member_id,c.d,coalesce(a.status,'Not marked') from covered c
 left join gym_private.attendance_records a on a.gym_id=g and a.branch_id=b and a.member_id=c.member_id and a.local_date=c.d and a.voided_at is null
 where a.status is distinct from 'Excused'
$$;
revoke all on function gym_private.analytics_days from public,anon,authenticated;
grant execute on function gym_private.analytics_days to gymos_retention;

grant create on schema public to gymos_retention;
create function public.gymos_analytics(p_gym uuid,p_branch uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 g uuid:=p_gym;b uuid:=p_branch; who uuid:=gym_private.actor(g,b,'registry.manage');
 op text:=p_data->>'action';z text;today date;lo date;hi date;month_start date;week_start date;
 cfg gym_private.analytics_settings; result jsonb; skip_rows integer:=coalesce((p_data->>'offset')::int,0);
 risk_only boolean:=coalesce((p_data->>'risk')::boolean,false); page_size int:=20;
begin
 if who is null or b is null or op is null or op not in ('summary','people','export','settings') then raise insufficient_privilege; end if;
 perform set_config('gymos.reminder_gym',g::text,true);
 perform set_config('gymos.reminder_branch',b::text,true);
 select timezone into strict z from gym_private.gyms where id=g;
 today:=(statement_timestamp() at time zone z)::date;
 month_start:=date_trunc('month',today::timestamp)::date;
 week_start:=today-extract(isodow from today)::int+1;
 lo:=coalesce((p_data->>'from')::date,(month_start-interval '2 months')::date);
 hi:=coalesce((p_data->>'to')::date,today);
 if lo<date '1900-01-01' or hi>today or hi<lo or hi-lo>365 or skip_rows<0 then raise check_violation; end if;
 if op in ('settings','export') then
   if gym_private.actor(g,b,'audit.read') is null then raise insufficient_privilege;end if;
   perform pg_advisory_xact_lock(hashtextextended(who::text,111));
   if (select count(*) from gym_private.audit_logs where gym_id=g and branch_id=b and actor_id=who
     and action='analytics.'||op and created_at>statement_timestamp()-interval '1 minute')>=60 then raise exception 'Rate limit' using errcode='P0429'; end if;
   insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
     values(g,b,who,'analytics.'||op,b,gen_random_uuid());
   if op='settings' then
     insert into gym_private.analytics_settings(gym_id,high,moderate,idle)
     values(g,(p_data->>'high')::int,(p_data->>'moderate')::int,(p_data->>'idle')::int)
     on conflict(gym_id) do update set high=excluded.high,moderate=excluded.moderate,idle=excluded.idle;
     return '{}'::jsonb;
   end if;
   page_size:=250;
 end if;
 select * into cfg from gym_private.analytics_settings where gym_id=g;
 if not found then cfg.high:=80;cfg.moderate:=50;cfg.idle:=14; end if;
 with
 contracts as materialized (select t.id,t.member_id,t.label,t.start_date,t.end_date,t.frozen_on,t.cancelled_at,t.history
    from gym_private.memberships t where t.gym_id=g and t.branch_id=b),
 live as materialized (
   select t.*,lead(t.start_date) over(partition by member_id order by start_date) successor
   from contracts t where t.cancelled_at is null
 ),
 active as materialized (
   select l.* from live l join gym_private.members m on m.id=l.member_id
    where m.archived_at is null and l.start_date<=today and l.end_date>today and l.frozen_on is null
 ),
 expiry as (
   select distinct l.member_id from live l join gym_private.members m on m.id=l.member_id where l.end_date<=today
    and l.successor is null and l.frozen_on is null and m.archived_at is null
    and not exists(select from contracts x where x.member_id=l.member_id and x.start_date>=l.end_date and x.cancelled_at is not null)
 ),
 cohort as (
   select count(*) matured,count(*) filter(where successor<=end_date+7) renewed from live
   where end_date between lo and least(hi,today-7) and frozen_on is null
 ),
 bills as materialized (select i.id,i.membership_id,i.due_date,i.issued_on,i.amount_minor from gym_private.invoices i where i.gym_id=g and i.branch_id=b),
 paid as (
   select p.invoice_id,sum(p.amount_minor-coalesce(a.deducted,0)) net from gym_private.payments p
   left join (select payment_id,sum(amount_minor) deducted from gym_private.adjustments where gym_id=g and branch_id=b
      and payment_id is not null group by payment_id) a on a.payment_id=p.id
   where p.gym_id=g and p.branch_id=b group by p.invoice_id
 ),
 balances as materialized (
   select t.member_id,i.due_date,i.amount_minor-coalesce(p.net,0) balance from bills i
    join live t on t.id=i.membership_id left join paid p on p.invoice_id=i.id
    where i.amount_minor>coalesce(p.net,0)
 ),
 owing as (
   select member_id,sum(balance) amount,sum(balance) filter(where due_date<today) overdue from balances group by member_id
 ),
 eligible as materialized (
   select * from gym_private.analytics_days(g,b,lo,hi,z)
 ),
 counts as (
   select person,count(*) days,count(*) filter(where mark='Present') visits,count(*) filter(where mark='Not marked') unknown_days
    from eligible group by person
 ),
 scores as materialized (
   select m.id,m.name,m.code,coalesce(c.days,0) days,coalesce(c.visits,0) visits,coalesce(c.unknown_days,0) unmarked,
    round(100.0*c.visits/nullif(c.days,0),1) score,
    case when c.days is null then 'No eligible days'
     when c.days>=cfg.idle and c.visits=0 then 'Inactive'
     when 100*c.visits>=cfg.high*c.days then 'Highly consistent'
     when 100*c.visits>=cfg.moderate*c.days then 'Moderately consistent' else 'Low consistency' end category,
    coalesce(o.amount,0)::text balance,coalesce(o.overdue,0)::text overdue,
    case when a.successor is null and a.end_date<=today+7 then a.end_date end renewal
   from gym_private.members m left join counts c on c.person=m.id left join owing o on o.member_id=m.id
    left join active a on a.member_id=m.id
   where m.gym_id=g and m.branch_id=b and m.archived_at is null
 ),
 filtered as (
   select * from scores where not risk_only or category in ('Inactive','Low consistency') or overdue<>'0' or renewal is not null
 ),
 postings as (
   select local_date d,amount_minor collected,0::bigint spent,0::bigint billed,0 added from gym_private.payments
    where gym_id=g and branch_id=b and local_date between least(lo,month_start) and today
   union all
   select local_date,case when payment_id is not null then -amount_minor else 0 end,
    case kind when 'expense' then amount_minor when 'voidExpense' then -amount_minor else 0 end,0,0
    from gym_private.adjustments where gym_id=g and branch_id=b and local_date between least(lo,month_start) and today
   union all select issued_on,0,0,amount_minor,0 from bills where issued_on between lo and hi
   union all select joined_on,0,0,0,1 from gym_private.members where gym_id=g and branch_id=b and joined_on between lo and hi
 ),
 months as (
   select date_trunc('month',d::timestamp)::date mon,sum(collected) collected,sum(spent) spent,sum(billed) billed,sum(added) added
   from postings where d between lo and hi group by 1
 ),
 period as (
   select to_char(x,'YYYY-MM') as month,coalesce(m.collected,0)::text collected,coalesce(m.spent,0)::text spent,
    coalesce(m.billed,0)::text billed,coalesce(m.added,0) added
   from generate_series(date_trunc('month',lo::timestamp),hi::timestamp,interval '1 month') x
    left join months m on m.mon=x
 ),
 daily as (
   select lo+i as day,coalesce(v.visits,0) visits from generate_series(0,hi-lo) i
    left join (select day_key,count(*) visits from eligible where mark='Present' group by day_key) v on v.day_key=lo+i
 ),
 current_visits as (
   select count(*) filter(where day_key=today and mark='Present') todays,count(*) filter(where mark='Present') weekly
    from gym_private.analytics_days(g,b,week_start,today,z)
 )
 select case when op='people' then '{}'::jsonb else
 jsonb_build_object('today',today,'from',lo,'to',hi,'high',cfg.high,'moderate',cfg.moderate,'idle',cfg.idle,
  'total',(select count(*) from scores),'active',(select count(*) from active),
  'expired',(select count(*) from expiry),'renewals',(select count(*) from scores where renewal is not null),
  'newMonth',(select count(*) from gym_private.members where gym_id=g and branch_id=b and joined_on between month_start and today),
  'monthCash',coalesce((select sum(collected) from postings where d>=month_start),0)::text,
  'monthSpend',coalesce((select sum(spent) from postings where d>=month_start),0)::text,
  'todayVisits',(select todays from current_visits),'weekVisits',(select weekly from current_visits),
  'due',coalesce((select sum(balance) from balances where due_date<=today),0)::text,
  'future',coalesce((select sum(balance) from balances where due_date>today),0)::text,
  'overdue',coalesce((select sum(balance) from balances where due_date<today),0)::text,
  'unpaid',(select count(*) from balances where due_date<=today),
  'inactive',(select count(*) from scores where category='Inactive'),
  'observed',(select count(*) from scores where days>=cfg.idle),
  'matured',(select matured from cohort),'renewed',(select renewed from cohort),
  'cancelled',(select count(*) from contracts where cancelled_at is not null and
    coalesce((history->-1->>'date')::date,(cancelled_at at time zone z)::date) between lo and hi),
  'plans',coalesce((select jsonb_agg(to_jsonb(x) order by x.total desc,x.label) from
    (select label,count(*) total from active group by label) x),'[]'),
  'months',(select jsonb_agg(to_jsonb(x) order by x.month) from period x),
  'days',(select jsonb_agg(to_jsonb(x) order by x.day) from daily x))
 end || case when op='summary' then '{}'::jsonb else jsonb_build_object(
   'count',(select count(*) from filtered),
   'rows',coalesce((select jsonb_agg(to_jsonb(x)) from
     (select * from filtered order by name,id offset skip_rows limit page_size) x),'[]')) end
 into result;
 return result;
end $$;
alter function public.gymos_analytics(uuid,uuid,jsonb) owner to gymos_retention;
revoke all on function public.gymos_analytics(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_analytics(uuid,uuid,jsonb) to authenticated;
revoke create on schema public from gymos_retention;
