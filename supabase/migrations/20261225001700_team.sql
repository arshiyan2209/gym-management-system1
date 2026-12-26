create role gymos_team nologin noinherit nobypassrls;
grant gymos_team to postgres;
grant usage on schema gym_private to gymos_team;
grant usage,create on schema public to gymos_team;
grant execute on function gym_private.verified(),gym_private.actor(uuid,uuid,text),public.gymos_analytics(uuid,uuid,jsonb) to gymos_team;
-- Read the confirmed address from Auth, never from client metadata.
create function gym_private.team_email() returns text language sql stable security definer set search_path='' as $$
 select lower(email) from auth.users where id=gym_private.verified() and email_confirmed_at is not null
$$;
revoke all on function gym_private.team_email() from public,anon,authenticated;
grant execute on function gym_private.team_email() to gymos_team;

alter table gym_private.gym_users add column collect boolean not null default true;
alter table gym_private.branch_grants add column specialty text check(length(specialty)<=160),
 add column weekdays text check(weekdays ~ '^[1-7]{1,7}$'),add column available_from time,add column available_to time,
 add check(available_from<available_to);

create or replace function gym_private.actor(g uuid,b uuid,permission_name text) returns uuid
language sql stable security definer set search_path='' as $$
 select u.id from gym_private.gym_users u
 join gym_private.profiles p on p.id=u.profile_id
 join gym_private.gyms t on t.id=u.gym_id
 join gym_private.role_permissions rp on rp.role=u.role
 where p.id=gym_private.verified() and u.gym_id=g and rp.permission=permission_name
 and (permission_name<>'finance.collect' or u.collect or u.role='owner')
 and ((b is null and u.role='owner') or exists(select from gym_private.branches br where br.gym_id=g and br.id=b))
$$;

create table gym_private.invitations(
 id uuid primary key default gen_random_uuid(),gym_id uuid not null,branch_id uuid not null,
 foreign key(gym_id,branch_id) references gym_private.branches(gym_id,id),
 gym_name text not null,branch_name text not null,email text not null check(length(email)<=254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
 role text not null check(role in ('manager','receptionist','trainer','authorized')),
 expires timestamptz not null default statement_timestamp()+interval '72 hours',
 state text not null default 'pending' check(state in ('pending','accepted','revoked')),
 created_at timestamptz not null default statement_timestamp(),updated_at timestamptz not null default statement_timestamp(),version int not null default 1
);
create unique index outstanding_invite on gym_private.invitations(gym_id,email) where state='pending';
create index invite_inbox on gym_private.invitations(email,expires) where state='pending';
create table gym_private.training_sessions(
 id uuid primary key default gen_random_uuid(),gym_id uuid not null,branch_id uuid not null,
 trainer uuid not null,member_id uuid not null,
 foreign key(gym_id,branch_id,trainer) references gym_private.branch_grants(gym_id,branch_id,id),
 foreign key(gym_id,branch_id,member_id) references gym_private.members(gym_id,branch_id,id),
 begins timestamptz not null,ends timestamptz not null check(ends>begins),cancelled boolean not null default false,
 created_at timestamptz not null default statement_timestamp(),updated_at timestamptz not null default statement_timestamp(),version int not null default 1
);
create index session_calendar on gym_private.training_sessions(gym_id,branch_id,begins);
alter table gym_private.training_sessions enable row level security;
alter table gym_private.training_sessions force row level security;
alter table gym_private.invitations enable row level security;
alter table gym_private.invitations force row level security;
create trigger stamp before insert or update on gym_private.invitations for each row execute function gym_private.stamp();
create trigger stamp before insert or update on gym_private.training_sessions for each row execute function gym_private.stamp();

grant select on gym_private.gyms,gym_private.gym_schedules,gym_private.holidays to gymos_team;
grant select,insert on gym_private.profiles,gym_private.audit_logs to gymos_team;
grant select,insert,update on gym_private.branches,gym_private.gym_users,gym_private.branch_grants,gym_private.invitations,gym_private.training_sessions to gymos_team;
grant select on gym_private.members to gymos_team;
grant update(trainer_grant_id) on gym_private.members to gymos_team;
create policy invitation_access on gym_private.invitations to gymos_team using(
 gym_private.actor(gym_id,null,'audit.read') is not null or email=gym_private.team_email());
create policy team_gym on gym_private.gyms for select to gymos_team using(id=nullif(current_setting('gymos.team',true),'')::uuid and suspended_at is null and archived_at is null);
create policy team_profile on gym_private.profiles to gymos_team using(archived_at is null and
 (id=gym_private.verified() or exists(select from gym_private.gym_users u where u.profile_id=profiles.id))) with check(id=gym_private.verified());
create policy team_scope on gym_private.gym_users to gymos_team using(gym_id=nullif(current_setting('gymos.team',true),'')::uuid);
create policy team_scope on gym_private.branches to gymos_team using(gym_id=nullif(current_setting('gymos.team',true),'')::uuid);
create policy team_scope on gym_private.branch_grants to gymos_team using(gym_id=nullif(current_setting('gymos.team',true),'')::uuid);
create policy team_scope on gym_private.members to gymos_team using(gym_id=nullif(current_setting('gymos.team',true),'')::uuid);
create policy team_scope on gym_private.training_sessions to gymos_team using(gym_id=nullif(current_setting('gymos.team',true),'')::uuid);
create policy team_scope on gym_private.audit_logs to gymos_team using(gym_id=nullif(current_setting('gymos.team',true),'')::uuid);
create policy team_scope on gym_private.gym_schedules to gymos_team using(gym_id=nullif(current_setting('gymos.team',true),'')::uuid);
create policy team_scope on gym_private.holidays to gymos_team using(gym_id=nullif(current_setting('gymos.team',true),'')::uuid);

create function public.gymos_team(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=gym_private.verified(); op text:=p_data->>'action'; g uuid:=(p_data->>'gym')::uuid; b uuid:=(p_data->>'branch')::uuid;
 target uuid:=(p_data->>'id')::uuid; who uuid; inv gym_private.invitations; result jsonb; tr gym_private.branch_grants;
 title text:=btrim(p_data->>'name'); job text:=p_data->>'role'; addr text:=lower(btrim(p_data->>'email'));
 zone_name text; local_start timestamp; local_end timestamp; ts timestamptz; finish timestamptz; mid uuid; hours gym_private.gym_schedules;
begin
 if uid is null then raise insufficient_privilege; end if;
 if op='inbox' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',id,'role',role,'expires',expires,'gym',gym_name,'branch',branch_name))
    from gym_private.invitations where email=gym_private.team_email() and state='pending' and expires>statement_timestamp()),'[]');
 end if;
 if op='accept' then
   select * into strict inv from gym_private.invitations where id=target and email=gym_private.team_email()
    and state='pending' and expires>statement_timestamp();
   g:=inv.gym_id;b:=inv.branch_id;
 else
   who:=gym_private.actor(g,b,'audit.read');
   if who is null and op='training' and b is not null then who:=gym_private.actor(g,b,'registry.assigned');end if;
   if who is null or b is null then raise insufficient_privilege;end if;
 end if;
 perform set_config('gymos.team',g::text,true);
 select timezone into strict zone_name from gym_private.gyms where id=g;
 if not exists(select from gym_private.branches where id=b and gym_id=g and archived_at is null) then raise insufficient_privilege;end if;
 if op='training' then
   return coalesce((select jsonb_agg(jsonb_build_object('specialty',bg.specialty,'days',bg.weekdays,'start',bg.available_from,'end',bg.available_to,
    'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',m.name,'start',s.begins at time zone zone_name,'end',s.ends at time zone zone_name) order by s.begins)
     from gym_private.training_sessions s join gym_private.members m on m.id=s.member_id and m.trainer_grant_id=s.trainer and m.archived_at is null
     where s.trainer=bg.id and not s.cancelled and s.ends>now()),'[]')))
     from gym_private.branch_grants bg where bg.gym_user_id=who and bg.branch_id=b and bg.archived_at is null),'[]');
 elsif op='read' then
   return jsonb_build_object(
    'branches',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'code',code) order by name) from gym_private.branches where archived_at is null),
    'staff',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',p.display_name,'role',u.role,'active',u.archived_at is null,'collect',u.collect,
      'grants',coalesce((select jsonb_agg(jsonb_build_object('id',bg.id,'branch',bg.branch_id,'specialty',bg.specialty,'days',bg.weekdays,'start',bg.available_from,'end',bg.available_to))
      from gym_private.branch_grants bg where bg.gym_user_id=u.id and bg.archived_at is null),'[]')) order by p.display_name)
     from gym_private.gym_users u join gym_private.profiles p on p.id=u.profile_id where u.role<>'owner'),'[]'),
    'invites',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,'role',role,'branch',branch_id)) from gym_private.invitations where gym_id=g and state='pending' and expires>now()),'[]'),
    'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'trainer',s.trainer,'name',m.name,'start',s.begins at time zone zone_name,'end',s.ends at time zone zone_name) order by s.begins)
     from gym_private.training_sessions s join gym_private.members m on m.id=s.member_id where s.branch_id=b and not s.cancelled and s.ends>now()),'[]'));
 elsif op='report' then
   with reports as materialized(select id,public.gymos_analytics(g,id,jsonb_build_object('action','summary','from',p_data->>'from','to',p_data->>'to')) r from gym_private.branches where archived_at is null),
   totals as (select id,r->>'due' due,sum((m->>'collected')::numeric) cash,sum((m->>'spent')::numeric) spend from reports cross join lateral jsonb_array_elements(r->'months') m group by id,r)
   select jsonb_build_object('cash',sum(cash)::text,'spend',sum(spend)::text,'due',sum(due::numeric)::text) into result from totals;
   return result;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(g::text,12));
 if (select count(*) from gym_private.audit_logs where action like 'team.%' and created_at>now()-interval '1 minute')>=100 then raise exception 'Team rate limit';end if;
 if op='accept' then
   update gym_private.invitations set state='accepted' where id=target and state='pending' and expires>clock_timestamp();
   if not found then raise insufficient_privilege;end if;
   if not exists(select from gym_private.profiles where id=uid) then insert into gym_private.profiles(id,display_name) values(uid,title); end if;
   insert into gym_private.gym_users(gym_id,profile_id,role,collect) values(g,uid,inv.role,false) returning id into who;
   insert into gym_private.branch_grants(gym_id,branch_id,gym_user_id) values(g,b,who);
 elsif op='invite' then
   update gym_private.invitations set state='revoked' where gym_id=g and email=addr and state='pending';
   insert into gym_private.invitations(gym_id,branch_id,email,role,gym_name,branch_name) values(g,b,addr,job,(select name from gym_private.gyms where id=g),(select name from gym_private.branches where id=b)) returning id into target;
 elsif op='revoke' then
   update gym_private.invitations set state='revoked' where gym_id=g and id=target and state='pending';
   if not found then raise insufficient_privilege;end if;
 elsif op='branch' then
   if target is null then insert into gym_private.branches(gym_id,name,code) values(g,title,upper(btrim(p_data->>'code'))) returning id into target;
   else update gym_private.branches set name=title,code=upper(btrim(p_data->>'code')) where id=target and archived_at is null;
   if not found then raise insufficient_privilege; end if;end if;
 elsif op='staff' then
   if jsonb_typeof(p_data->'active') is distinct from 'boolean' then raise check_violation;end if;
   update gym_private.gym_users set role=job,collect=coalesce((p_data->>'collect')::boolean,false) and job in ('manager','receptionist'),
    archived_at=case when (p_data->>'active')::boolean then null else now() end
    where id=target and role<>'owner' and job in ('manager','trainer','receptionist','authorized');
   if not found then raise insufficient_privilege;end if;
   update gym_private.branch_grants set archived_at=now() where gym_user_id=target;
   insert into gym_private.branch_grants(gym_id,branch_id,gym_user_id)
    select g,v::uuid,target from jsonb_array_elements_text(p_data->'branches') v
    on conflict(gym_id,gym_user_id,branch_id) do update set archived_at=null;
   if not found then raise check_violation;end if;
   update gym_private.members set trainer_grant_id=null where trainer_grant_id in
    (select id from gym_private.branch_grants where gym_user_id=target and (archived_at is not null or job<>'trainer' or not (p_data->>'active')::boolean));
   update gym_private.training_sessions set cancelled=true where begins>now() and not cancelled and trainer in
    (select id from gym_private.branch_grants where gym_user_id=target and (archived_at is not null or job<>'trainer' or not (p_data->>'active')::boolean));
 elsif op='availability' then
   update gym_private.branch_grants bg set specialty=btrim(p_data->>'specialty'),weekdays=p_data->>'days',available_from=(p_data->>'start')::time,available_to=(p_data->>'end')::time
   from gym_private.gym_users u where bg.id=target and bg.branch_id=b and bg.archived_at is null and u.id=bg.gym_user_id and u.role='trainer' and u.archived_at is null;
   if not found then raise insufficient_privilege;end if;
 elsif op='book' then
   select bg.* into strict tr from gym_private.branch_grants bg join gym_private.gym_users u on u.id=bg.gym_user_id
    where bg.id=target and bg.branch_id=b and bg.archived_at is null and u.role='trainer' and u.archived_at is null;
   select id into strict mid from gym_private.members where branch_id=b and code=p_data->>'code' and trainer_grant_id=target and archived_at is null for update;
   local_start:=(p_data->>'start')::timestamp;
   ts:=local_start at time zone zone_name;
   finish:=ts+make_interval(mins=>(p_data->>'minutes')::int);
   local_end:=finish at time zone zone_name;
   select * into hours from gym_private.gym_schedules where branch_id=b and iso_weekday=extract(isodow from local_start)
    and effective<=local_start::date order by effective desc,opens_at limit 1;
   if ts<=now() or local_start<>ts at time zone zone_name or local_end::date<>local_start::date or local_end<=local_start
    or finish-ts>interval '4 hours' or tr.weekdays is null or tr.available_from is null or tr.available_to is null
    or position(extract(isodow from local_start)::int::text in tr.weekdays)=0 or local_start::time<tr.available_from or local_end::time>tr.available_to
    or coalesce(hours.closed,false) or local_start::time<coalesce(hours.opens_at,'06:00') or local_end::time>coalesce(hours.closes_at,'22:00')
    or exists(select from gym_private.holidays where branch_id=b and local_date=local_start::date and not removed)
    or exists(select from gym_private.training_sessions s join gym_private.branch_grants bg on bg.id=s.trainer
     where not s.cancelled and (bg.gym_user_id=tr.gym_user_id or member_id=mid) and begins<finish and ends>ts)
    then raise check_violation;end if;
   insert into gym_private.training_sessions(gym_id,branch_id,trainer,member_id,begins,ends) values(g,b,target,mid,ts,finish) returning id into target;
 elsif op='cancel' then
   update gym_private.training_sessions set cancelled=true where id=target and branch_id=b and begins>now() and not cancelled;
   if not found then raise insufficient_privilege;end if;
 else raise insufficient_privilege;end if;
 insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id) values(g,b,who,'team.'||op,target,gen_random_uuid());
 return jsonb_build_object('id',target);
end $$;
alter function public.gymos_team(jsonb) owner to gymos_team;
revoke all on function public.gymos_team(jsonb) from public,anon;
grant execute on function public.gymos_team(jsonb) to authenticated;
revoke create on schema public from gymos_team;

create or replace function public.gymos_contexts() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=gym_private.verified();
begin
  if uid is null then raise insufficient_privilege; end if;
  return jsonb_build_object('userId',uid,
    'profile',(select jsonb_build_object('name',display_name,'phone',phone,'version',version)
      from gym_private.profiles where id=uid),
    'contexts',coalesce((select jsonb_agg(jsonb_build_object(
      'gymId',g.id,'gym',g.name,'branchId',b.id,'branch',b.name,'role',u.role,'collect',u.collect,
      'currency',g.currency,'timezone',g.timezone,'version',g.version,
      'address',case when u.role='owner' then g.address end,
      'phone',case when u.role='owner' then g.contact_phone end
    ) order by g.name,b.name,b.id)
    from gym_private.gym_users u join gym_private.gyms g on g.id=u.gym_id
    join gym_private.branches b on b.gym_id=g.id where u.profile_id=uid),'[]'::jsonb));
end $$;
