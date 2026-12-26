-- Verified identity and narrow setup privileges. No browser table grants.
create role gymos_setup nologin noinherit nobypassrls;
grant gymos_setup to postgres;
grant usage on schema gym_private,auth,public to gymos_setup;
grant usage on schema public to gymos_acl;
grant create on schema gym_private,public to gymos_setup,gymos_acl;
grant execute on function auth.uid() to gymos_setup;
grant execute on function auth.jwt() to gymos_acl;
grant select (id,email_confirmed_at,banned_until,deleted_at) on auth.users to gymos_acl;
grant select (id,user_id,not_after) on auth.sessions to gymos_acl;

alter table gym_private.profiles add column phone text check(phone ~ '^[+][1-9][0-9]{6,14}$');
alter table gym_private.gyms
  add column contact_phone text check(contact_phone ~ '^[+][1-9][0-9]{6,14}$'),
  add column address text check(length(btrim(address)) between 1 and 300);

create function gym_private.verified() returns uuid
language sql stable security definer set search_path='' as $$
  select u.id from auth.users u join auth.sessions s on s.user_id=u.id
  where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=now())
    and s.id=(auth.jwt()->>'session_id')::uuid
    and (s.not_after is null or s.not_after>now())
    and (auth.jwt()->>'exp')::bigint > extract(epoch from now())
$$;
alter function gym_private.verified() owner to gymos_acl;
revoke all on function gym_private.verified() from public,anon,authenticated;
grant execute on function gym_private.verified() to gymos_setup;

-- Applies to the existing member lookup and private financial checks too.
alter policy self_assignment on gym_private.gym_users
  using (profile_id=gym_private.verified() and archived_at is null
    and exists(select from gym_private.profiles p where p.id=profile_id));

create function gym_private.owner_actor(g uuid) returns uuid
language sql stable security definer set search_path='' as $$
  select u.id from gym_private.gym_users u
  join gym_private.gyms t on t.id=u.gym_id
  where u.gym_id=g and u.role='owner' and u.profile_id=gym_private.verified()
$$;
alter function gym_private.owner_actor(uuid) owner to gymos_acl;
revoke all on function gym_private.owner_actor(uuid) from public,anon,authenticated;
grant execute on function gym_private.owner_actor(uuid) to gymos_setup;

create table gym_private.bootstrap_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references gym_private.profiles(id),
  request_key uuid not null,
  gym_id uuid not null unique references gym_private.gyms(id),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1,
  unique(profile_id,request_key)
);
alter table gym_private.bootstrap_requests enable row level security;
alter table gym_private.bootstrap_requests force row level security;
revoke all on gym_private.bootstrap_requests from public,anon,authenticated;
grant select,insert on gym_private.bootstrap_requests to gymos_setup;
create policy own_request on gym_private.bootstrap_requests to gymos_setup
  using (profile_id=gym_private.verified()) with check(profile_id=gym_private.verified());

grant select,insert on gym_private.profiles to gymos_setup;
grant update(display_name,phone) on gym_private.profiles to gymos_setup;
create policy own_profile on gym_private.profiles to gymos_setup
  using(id=gym_private.verified() and archived_at is null)
  with check(id=gym_private.verified() and archived_at is null);
grant insert on gym_private.gyms,gym_private.gym_users,gym_private.branches,gym_private.audit_logs to gymos_setup;
grant select on gym_private.gyms to gymos_setup;
grant update(name,contact_phone,address,timezone,currency) on gym_private.gyms to gymos_setup;
create policy new_gym on gym_private.gyms for insert to gymos_setup
  with check(gym_private.verified() is not null);
create policy owner_read on gym_private.gyms for select to gymos_setup
  using(gym_private.owner_actor(id) is not null);
create policy owner_edit on gym_private.gyms for update to gymos_setup
  using(gym_private.owner_actor(id) is not null)
  with check(gym_private.owner_actor(id) is not null);
create policy first_owner on gym_private.gym_users for insert to gymos_setup
  with check(profile_id=gym_private.verified() and role='owner' and exists(
    select from gym_private.bootstrap_requests r where r.gym_id=gym_users.gym_id and r.profile_id=gym_users.profile_id));
create policy first_branch on gym_private.branches for insert to gymos_setup
  with check(gym_private.owner_actor(gym_id) is not null);
create policy setup_audit on gym_private.audit_logs for insert to gymos_setup
  with check(actor_id=gym_private.owner_actor(gym_id) and action in ('gym.created','gym.updated'));

create function public.gymos_contexts() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=gym_private.verified();
begin
  if uid is null then raise insufficient_privilege; end if;
  return jsonb_build_object('userId',uid,
    'profile',(select jsonb_build_object('name',display_name,'phone',phone,'version',version)
      from gym_private.profiles where id=uid),
    'contexts',coalesce((select jsonb_agg(jsonb_build_object(
      'gymId',g.id,'gym',g.name,'branchId',b.id,'branch',b.name,'role',u.role,
      'currency',g.currency,'timezone',g.timezone,'version',g.version,
      'address',case when u.role='owner' then g.address end,
      'phone',case when u.role='owner' then g.contact_phone end
    ) order by g.name,b.name,b.id)
    from gym_private.gym_users u join gym_private.gyms g on g.id=u.gym_id
    join gym_private.branches b on b.gym_id=g.id where u.profile_id=uid),'[]'::jsonb));
end $$;
alter function public.gymos_contexts() owner to gymos_acl;

create function public.gymos_create_gym(p_key uuid,p_owner text,p_phone text,p_gym text,
  p_contact text,p_address text,p_branch text,p_zone text,p_currency text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=gym_private.verified();
  g uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  actor uuid:=gen_random_uuid();
  prior uuid;
begin
  if uid is null then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select gym_id into prior from gym_private.bootstrap_requests
    where profile_id=uid and request_key=p_key;
  if found then
    if gym_private.owner_actor(prior) is null then raise insufficient_privilege; end if;
    return prior;
  end if;
  if (select count(*) from gym_private.bootstrap_requests
      where profile_id=uid and created_at>now()-interval '1 hour')>=5 then
    raise exception 'Setup limit reached' using errcode='P0001';
  end if;
  if p_contact is null or p_address is null or p_phone is null then raise check_violation; end if;
  insert into gym_private.profiles(id,display_name,phone) values(uid,btrim(p_owner),p_phone)
    on conflict(id) do nothing;
  if not exists(select from gym_private.profiles where id=uid) then raise insufficient_privilege; end if;
  insert into gym_private.gyms(id,name,contact_phone,address,timezone,currency)
    values(g,btrim(p_gym),p_contact,btrim(p_address),p_zone,p_currency);
  insert into gym_private.bootstrap_requests(profile_id,request_key,gym_id) values(uid,p_key,g);
  insert into gym_private.gym_users(id,gym_id,profile_id,role) values(actor,g,uid,'owner');
  insert into gym_private.branches(id,gym_id,name,code) values(b,g,btrim(p_branch),'MAIN');
  insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
    values(g,b,actor,'gym.created',g,p_key);
  return g;
end $$;
alter function public.gymos_create_gym(uuid,text,text,text,text,text,text,text,text) owner to gymos_setup;

create function public.gymos_profile(p_name text,p_phone text,p_version integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid:=gym_private.verified();
begin
  if uid is null then raise insufficient_privilege; end if;
  update gym_private.profiles set display_name=btrim(p_name),phone=p_phone where id=uid and version=p_version;
  if not found then raise exception 'Stale profile' using errcode='40001'; end if;
  return uid;
end $$;
alter function public.gymos_profile(text,text,integer) owner to gymos_setup;

create function public.gymos_settings(p_gym uuid,p_name text,p_contact text,p_address text,
  p_zone text,p_currency text,p_version integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=gym_private.owner_actor(p_gym);
begin
  if actor is null then raise insufficient_privilege; end if;
  if p_contact is null or p_address is null then raise check_violation; end if;
  update gym_private.gyms set name=btrim(p_name),contact_phone=p_contact,address=btrim(p_address),
    timezone=p_zone,currency=p_currency where id=p_gym and version=p_version;
  if not found then raise exception 'Stale gym' using errcode='40001'; end if;
  insert into gym_private.audit_logs(gym_id,actor_id,action,target_id,request_id)
    values(p_gym,actor,'gym.updated',p_gym,gen_random_uuid());
  return p_gym;
end $$;
alter function public.gymos_settings(uuid,text,text,text,text,text,integer) owner to gymos_setup;

revoke create on schema gym_private,public from gymos_acl,gymos_setup;
revoke all on function public.gymos_contexts() from public,anon,authenticated;
grant execute on function public.gymos_contexts() to authenticated;
revoke all on function public.gymos_create_gym(uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.gymos_create_gym(uuid,text,text,text,text,text,text,text,text) to authenticated;
revoke all on function public.gymos_profile(text,text,integer) from public,anon,authenticated;
grant execute on function public.gymos_profile(text,text,integer) to authenticated;
revoke all on function public.gymos_settings(uuid,text,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.gymos_settings(uuid,text,text,text,text,text,integer) to authenticated;
