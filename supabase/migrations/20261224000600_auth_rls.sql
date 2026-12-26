-- Managed Auth tables enforce RLS even for SELECT grantees. The migration
-- administrator owns only this fixed, zero-argument Auth predicate.
-- It returns the verified caller UUID or NULL, never an Auth record.
alter function gym_private.verified() owner to postgres;
revoke all on function gym_private.verified() from public,anon,authenticated;
grant execute on function gym_private.verified() to gymos_acl,gymos_setup;
revoke select (id,email_confirmed_at,banned_until,deleted_at) on auth.users from gymos_acl;
revoke select (id,user_id,not_after) on auth.sessions from gymos_acl;

create or replace function gym_private.actor(g uuid, b uuid, permission_name text) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from gym_private.gym_users u
  join gym_private.profiles p on p.id = u.profile_id
  join gym_private.gyms t on t.id = u.gym_id
  join gym_private.role_permissions rp on rp.role = u.role
  where p.id = gym_private.verified() and u.gym_id = g and rp.permission = permission_name
    and ((b is null and u.role = 'owner') or exists
      (select from gym_private.branches br where br.gym_id = g and br.id = b))
$$;
