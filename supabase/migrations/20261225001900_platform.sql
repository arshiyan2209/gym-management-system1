create role gymos_platform nologin noinherit nobypassrls;
create role gymos_gate nologin noinherit nobypassrls;
grant gymos_platform,gymos_gate to postgres;
grant usage,create on schema gym_private,public to gymos_platform,gymos_gate;
grant execute on function gym_private.verified() to gymos_platform;
grant execute on function gym_private.actor(uuid,uuid,text) to gymos_gate;

create table gym_private.platform_admins(
 id uuid primary key default gen_random_uuid(),user_id uuid not null unique references auth.users(id),
 active boolean not null default true,created_at timestamptz not null default statement_timestamp()
);
create table gym_private.saas_plans(
 id uuid primary key default gen_random_uuid(),name text not null unique check(length(btrim(name)) between 1 and 60),
 price_minor integer not null check(price_minor>=0),members integer not null check(members between 1 and 10000000),
 branches integer not null check(branches between 1 and 10000),staff integer not null check(staff between 0 and 100000),
 qr boolean not null,reminders boolean not null,analytics boolean not null,
 trial_days integer not null default 0 check(trial_days between 0 and 365),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),version integer not null default 1
);
create unique index trial_default on gym_private.saas_plans((trial_days>0)) where trial_days>0;
insert into gym_private.saas_plans(name,price_minor,members,branches,staff,qr,reminders,analytics,trial_days) values
 ('Basic',29900,50,1,2,false,false,false,0),('Professional',59900,200,1,10,true,true,false,0),
 ('Premium',99900,1000,10,50,true,true,true,14);
create table gym_private.subscriptions(
 id uuid primary key default gen_random_uuid(),gym_id uuid not null unique references gym_private.gyms(id),
 plan_id uuid not null references gym_private.saas_plans(id),price_minor integer not null check(price_minor>=0),
 starts date not null,ends date not null check(ends>starts and isfinite(ends) and isfinite(starts)),
 state text not null check(state in ('trial','active','paused','closed')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),version integer not null default 1
);
create index subscription_expiry on gym_private.subscriptions(state,ends);
create table gym_private.subscription_payments(
 id uuid primary key default gen_random_uuid(),gym_id uuid not null references gym_private.gyms(id),
 plan_id uuid not null references gym_private.saas_plans(id),request_id uuid not null unique,
 amount_minor integer not null check(amount_minor>0),paid_on date not null check(isfinite(paid_on)),
 method text not null check(method in ('cash','upi','transfer','other')),
 actor uuid not null references auth.users(id),created_at timestamptz not null default statement_timestamp()
);
create index payment_history on gym_private.subscription_payments(gym_id,paid_on desc);
create table gym_private.support_cases(
 id uuid primary key default gen_random_uuid(),gym_id uuid not null references gym_private.gyms(id),
 topic text not null check(topic in ('billing','access','technical','export','closure')),
 details text not null check(length(btrim(details)) between 1 and 500),
 state text not null default 'open' check(state in ('open','working','resolved')),
 reply text check(length(reply)<=500),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),version integer not null default 1
);
create index case_queue on gym_private.support_cases(gym_id,state,created_at desc);
create unique index open_closure on gym_private.support_cases(gym_id) where topic='closure' and state<>'resolved';
create table gym_private.platform_events(
 id uuid primary key default gen_random_uuid(),gym_id uuid references gym_private.gyms(id),
 actor uuid not null references auth.users(id),action text not null,target uuid,
 detail jsonb not null default '{}',created_at timestamptz not null default statement_timestamp()
);
create index platform_actor on gym_private.platform_events(actor,created_at desc);
create index platform_recent on gym_private.platform_events(created_at desc);
alter table gym_private.platform_admins enable row level security;
alter table gym_private.platform_admins force row level security;
grant select on gym_private.platform_admins to gymos_platform;
create policy service on gym_private.platform_admins to gymos_platform using(true);
alter table gym_private.saas_plans enable row level security;
alter table gym_private.saas_plans force row level security;
grant select,insert,update on gym_private.saas_plans to gymos_platform;
create policy service on gym_private.saas_plans to gymos_platform using(true);
alter table gym_private.subscriptions enable row level security;
alter table gym_private.subscriptions force row level security;
grant select,insert,update on gym_private.subscriptions to gymos_platform;
create policy service on gym_private.subscriptions to gymos_platform using(true);
alter table gym_private.subscription_payments enable row level security;
alter table gym_private.subscription_payments force row level security;
grant select,insert on gym_private.subscription_payments to gymos_platform;
create policy service on gym_private.subscription_payments to gymos_platform using(true);
alter table gym_private.support_cases enable row level security;
alter table gym_private.support_cases force row level security;
grant select,insert,update on gym_private.support_cases to gymos_platform;
create policy service on gym_private.support_cases to gymos_platform using(true);
alter table gym_private.platform_events enable row level security;
alter table gym_private.platform_events force row level security;
grant select,insert on gym_private.platform_events to gymos_platform;
create policy service on gym_private.platform_events to gymos_platform using(true);
create trigger stamp before insert or update on gym_private.saas_plans for each row execute function gym_private.stamp();
create trigger stamp before insert or update on gym_private.subscriptions for each row execute function gym_private.stamp();
create trigger stamp before insert or update on gym_private.support_cases for each row execute function gym_private.stamp();
grant select(id,name,created_at,archived_at,suspended_at,timezone),update(suspended_at) on gym_private.gyms to gymos_platform;
grant select(gym_id,archived_at) on gym_private.members to gymos_platform;
grant select(id,gym_id,archived_at,created_at) on gym_private.branches to gymos_platform;
grant select(gym_id,archived_at,role,profile_id) on gym_private.gym_users to gymos_platform;
grant select(id,archived_at) on gym_private.profiles to gymos_platform;
grant select(gym_id,opened_at,sent_at) on gym_private.communications to gymos_platform;
create policy platform_usage on gym_private.gyms to gymos_platform using(true);
create policy platform_usage on gym_private.members to gymos_platform using(true);
create policy platform_usage on gym_private.branches to gymos_platform using(true);
create policy platform_usage on gym_private.gym_users to gymos_platform using(true);
create policy platform_usage on gym_private.profiles to gymos_platform using(true);
create policy platform_usage on gym_private.communications to gymos_platform using(true);
create function gym_private.start_trial() returns trigger language plpgsql security definer set search_path='' as $$
declare d date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
 insert into gym_private.subscriptions(gym_id,plan_id,price_minor,starts,ends,state)
 select new.id,id,price_minor,d,d+trial_days,'trial' from gym_private.saas_plans where trial_days>0;
 if not found then raise check_violation;end if;
 return new;
end $$;
alter function gym_private.start_trial() owner to gymos_platform;
revoke all on function gym_private.start_trial() from public,anon,authenticated;
create trigger start_trial after insert on gym_private.gyms for each row execute function gym_private.start_trial();
insert into gym_private.subscriptions(gym_id,plan_id,price_minor,starts,ends,state)
 select g.id,p.id,p.price_minor,d,d+p.trial_days,'trial' from gym_private.gyms g cross join gym_private.saas_plans p
 cross join lateral (select (statement_timestamp() at time zone 'Asia/Kolkata')::date d) dates where p.trial_days>0;

create function gym_private.licensed(g uuid,feature text,b uuid default null) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from gym_private.gyms t join gym_private.subscriptions s on s.gym_id=t.id
 join gym_private.saas_plans p on p.id=s.plan_id
 where t.id=g and t.archived_at is null and t.suspended_at is null and s.state in ('trial','active')
 and (statement_timestamp() at time zone 'Asia/Kolkata')::date>=s.starts
 and (statement_timestamp() at time zone 'Asia/Kolkata')::date<s.ends
 and case feature when 'core' then true when 'qr' then p.qr when 'analytics' then p.analytics when 'reminders' then p.reminders else false end
 and (b is null or b in (select x.id from gym_private.branches x where x.gym_id=g and x.archived_at is null order by x.created_at,x.id limit p.branches)))
$$;
alter function gym_private.licensed(uuid,text,uuid) owner to gymos_platform;
revoke all on function gym_private.licensed(uuid,text,uuid) from public,anon,authenticated;
grant execute on function gym_private.licensed(uuid,text,uuid) to gymos_acl,gymos_team,gymos_gate,gymos_retention;
create policy live_account on gym_private.gyms as restrictive for select to gymos_acl,gymos_team using(gym_private.licensed(id,'core'));
create policy live_branch on gym_private.branches as restrictive for select to gymos_acl using(gym_private.licensed(gym_id,'core',id));

create function gym_private.check_capacity() returns trigger language plpgsql security definer set search_path='' as $$
declare g uuid:=new.gym_id;p gym_private.saas_plans;used bigint;cap int;
begin
 if new.archived_at is not null then return new;end if;
 if tg_op='UPDATE' and old.archived_at is null and old.gym_id=g then return new;end if;
 if tg_table_name='gym_users' then
   if new.role='owner' then return new;end if;
 end if;
 select plan.* into strict p from gym_private.subscriptions s join gym_private.saas_plans plan on plan.id=s.plan_id where s.gym_id=g for update of s;
 if not gym_private.licensed(g,'core') then raise insufficient_privilege;end if;
 if tg_table_name='members' then
  cap:=p.members;select count(*) into used from gym_private.members where gym_id=g and archived_at is null;
 elsif tg_table_name='branches' then
  cap:=p.branches;select count(*) into used from gym_private.branches where gym_id=g and archived_at is null;
 else
  cap:=p.staff;select count(*) into used from gym_private.gym_users where gym_id=g and archived_at is null and role<>'owner';
 end if;
 if used>=cap then raise exception 'Subscription limit reached' using errcode='P0414';end if;
 return new;
end $$;
alter function gym_private.check_capacity() owner to gymos_platform;
revoke all on function gym_private.check_capacity() from public,anon,authenticated;
create trigger capacity before insert or update of archived_at on gym_private.members for each row execute function gym_private.check_capacity();
create trigger capacity before insert or update of archived_at on gym_private.branches for each row execute function gym_private.check_capacity();
create trigger capacity before insert or update of archived_at on gym_private.gym_users for each row execute function gym_private.check_capacity();
alter function public.gymos_qr(uuid,uuid,jsonb) set schema gym_private;
revoke all on function gym_private.gymos_qr(uuid,uuid,jsonb) from public,authenticated,anon,gymos_team;
grant execute on function gym_private.gymos_qr(uuid,uuid,jsonb) to gymos_gate;
create function public.gymos_qr(p_gym uuid,p_branch uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not gym_private.licensed(p_gym,'qr',p_branch) then raise insufficient_privilege;end if;
 return gym_private.gymos_qr(p_gym,p_branch,p_data);
end $$;
alter function public.gymos_qr(uuid,uuid,jsonb) owner to gymos_gate;
revoke all on function public.gymos_qr(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_qr(uuid,uuid,jsonb) to authenticated;
alter function public.gymos_scan_history(uuid,uuid) set schema gym_private;
revoke all on function gym_private.gymos_scan_history(uuid,uuid) from public,authenticated,anon,gymos_team;
grant execute on function gym_private.gymos_scan_history(uuid,uuid) to gymos_gate;
create function public.gymos_scan_history(p_gym uuid,p_branch uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not gym_private.licensed(p_gym,'qr',p_branch) then raise insufficient_privilege;end if;
 return gym_private.gymos_scan_history(p_gym,p_branch);
end $$;
alter function public.gymos_scan_history(uuid,uuid) owner to gymos_gate;
revoke all on function public.gymos_scan_history(uuid,uuid) from public,anon;
grant execute on function public.gymos_scan_history(uuid,uuid) to authenticated;
alter function public.gymos_reminders(uuid,uuid,jsonb) set schema gym_private;
revoke all on function gym_private.gymos_reminders(uuid,uuid,jsonb) from public,authenticated,anon,gymos_team;
grant execute on function gym_private.gymos_reminders(uuid,uuid,jsonb) to gymos_gate;
create function public.gymos_reminders(p_gym uuid,p_branch uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not gym_private.licensed(p_gym,'reminders',p_branch) then raise insufficient_privilege;end if;
 return gym_private.gymos_reminders(p_gym,p_branch,p_data);
end $$;
alter function public.gymos_reminders(uuid,uuid,jsonb) owner to gymos_gate;
revoke all on function public.gymos_reminders(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_reminders(uuid,uuid,jsonb) to authenticated;
alter function public.gymos_analytics(uuid,uuid,jsonb) set schema gym_private;
revoke all on function gym_private.gymos_analytics(uuid,uuid,jsonb) from public,authenticated,anon,gymos_team;
grant execute on function gym_private.gymos_analytics(uuid,uuid,jsonb) to gymos_gate;
create function public.gymos_analytics(p_gym uuid,p_branch uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not gym_private.licensed(p_gym,'analytics',p_branch) then raise insufficient_privilege;end if;
 return gym_private.gymos_analytics(p_gym,p_branch,p_data);
end $$;
alter function public.gymos_analytics(uuid,uuid,jsonb) owner to gymos_gate;
revoke all on function public.gymos_analytics(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_analytics(uuid,uuid,jsonb) to authenticated,gymos_team;
grant execute on function public.gymos_reminders(uuid,uuid,jsonb) to gymos_retention;

create or replace function gym_private.reminder_tick() returns integer language plpgsql set search_path='' as $$
declare x record; count_ int:=0;
begin
 for x in
   select g.id gym,b.id branch,g.timezone from gym_private.gyms g join gym_private.branches b on b.gym_id=g.id
   left join lateral (select next_at,cursor_id,failures from gym_private.reminder_runs j
     where j.gym_id=g.id and j.branch_id=b.id order by j.created_at desc,j.id limit 1) s on true
   where gym_private.licensed(g.id,'reminders',b.id) and g.archived_at is null and g.suspended_at is null and b.archived_at is null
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
