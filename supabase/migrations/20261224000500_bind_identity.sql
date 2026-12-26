-- Bind Auth references at migration time. Managed Auth schemas may not
-- delegate USAGE to custom roles. Execution still requires column and
-- function privileges and runs as the existing restricted gymos_acl role.
create or replace function gym_private.verified() returns uuid
language sql stable security definer set search_path=''
begin atomic
  select u.id from auth.users u join auth.sessions s on s.user_id=u.id
  where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=now())
    and s.id=(auth.jwt()->>'session_id')::uuid
    and (s.not_after is null or s.not_after>now())
    and (auth.jwt()->>'exp')::bigint > extract(epoch from now());
end;
