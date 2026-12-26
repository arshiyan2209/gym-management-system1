-- Owners of the two function families are separate from table owners.
grant create on schema gym_private to gymos_acl, gymos_api;
grant usage, create on schema public to gymos_api;
grant select on gym_private.profiles, gym_private.gym_users, gym_private.gyms,
  gym_private.branches, gym_private.branch_grants, gym_private.role_permissions to gymos_acl;

create policy self_profile on gym_private.profiles for select to gymos_acl
  using (id = auth.uid() and archived_at is null);
create policy self_assignment on gym_private.gym_users for select to gymos_acl
  using (profile_id = auth.uid() and archived_at is null);
create policy active_tenant on gym_private.gyms for select to gymos_acl
  using (archived_at is null and suspended_at is null and exists (
    select from gym_private.gym_users u where u.gym_id = gyms.id));
create policy self_grants on gym_private.branch_grants for select to gymos_acl
  using (archived_at is null and exists (
    select from gym_private.gym_users u where u.gym_id = branch_grants.gym_id and u.id = gym_user_id));
create policy active_branch on gym_private.branches for select to gymos_acl
  using (archived_at is null and exists (
    select from gym_private.gym_users u where u.gym_id = branches.gym_id and
      (u.role = 'owner' or exists (select from gym_private.branch_grants bg
        where bg.gym_id = branches.gym_id and bg.branch_id = branches.id and bg.gym_user_id = u.id))));
create policy read_matrix on gym_private.role_permissions for select to gymos_acl using (true);

-- No client identity argument. Every lookup starts at the verified session subject.
create function gym_private.actor(g uuid, b uuid, permission_name text) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from gym_private.gym_users u
  join gym_private.profiles p on p.id = u.profile_id
  join gym_private.gyms t on t.id = u.gym_id
  join gym_private.role_permissions rp on rp.role = u.role
  where p.id = auth.uid() and u.gym_id = g and rp.permission = permission_name
    and ((b is null and u.role = 'owner') or exists
      (select from gym_private.branches br where br.gym_id = g and br.id = b))
$$;
alter function gym_private.actor(uuid,uuid,text) owner to gymos_acl;
revoke all on function gym_private.actor(uuid,uuid,text) from public, anon, authenticated;
grant execute on function gym_private.actor(uuid,uuid,text) to gymos_api;

grant select (id,timezone) on gym_private.gyms to gymos_api;
create policy tenant_zone on gym_private.gyms for select to gymos_api
  using (exists (select from gym_private.invoices i where i.gym_id = gyms.id));
grant select on gym_private.members to gymos_api;
create policy scoped_read on gym_private.members for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'members.read') is not null);
grant select on gym_private.membership_plans to gymos_api;
create policy scoped_read on gym_private.membership_plans for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'plans.read') is not null);
grant select on gym_private.memberships to gymos_api;
create policy scoped_read on gym_private.memberships for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'plans.read') is not null);
grant select on gym_private.invoices to gymos_api;
create policy scoped_read on gym_private.invoices for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'finance.read') is not null);
grant select on gym_private.payments to gymos_api;
create policy scoped_read on gym_private.payments for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'finance.read') is not null);
grant select on gym_private.attendance_records to gymos_api;
create policy scoped_read on gym_private.attendance_records for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'attendance.read') is not null);
grant select on gym_private.gym_schedules to gymos_api;
create policy scoped_read on gym_private.gym_schedules for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'attendance.read') is not null);
grant select on gym_private.holidays to gymos_api;
create policy scoped_read on gym_private.holidays for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'attendance.read') is not null);
grant select on gym_private.audit_logs to gymos_api;
create policy scoped_read on gym_private.audit_logs for select to gymos_api
  using (gym_private.actor(gym_id,branch_id,'audit.read') is not null);

grant update (version) on gym_private.invoices to gymos_api;
create policy lock_invoice on gym_private.invoices for update to gymos_api
  using (gym_private.actor(gym_id,branch_id,'finance.collect') is not null)
  with check (gym_private.actor(gym_id,branch_id,'finance.collect') is not null);
grant insert on gym_private.payments, gym_private.audit_logs to gymos_api;
create policy collect on gym_private.payments for insert to gymos_api
  with check (actor_id = gym_private.actor(gym_id,branch_id,'finance.collect'));
create policy log_collection on gym_private.audit_logs for insert to gymos_api
  with check (action = 'payment.recorded' and branch_id is not null
    and actor_id = gym_private.actor(gym_id,branch_id,'finance.collect'));

-- A bounded read projection for integration tests and later clients.
create function public.gymos_member_name(p_gym uuid,p_branch uuid,p_member uuid) returns text
language sql stable security definer set search_path = '' as $$
  select name from gym_private.members where gym_id=p_gym and branch_id=p_branch
    and id=p_member and archived_at is null
$$;
alter function public.gymos_member_name(uuid,uuid,uuid) owner to gymos_api;
revoke all on function public.gymos_member_name(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.gymos_member_name(uuid,uuid,uuid) to authenticated;

-- Internal only until the finance phase adds receipts, rate limits and API validation.
create function gym_private.record_payment(
  p_gym uuid,p_branch uuid,p_invoice uuid,p_amount bigint,p_method text,p_request uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := gym_private.actor(p_gym,p_branch,'finance.collect');
  bill gym_private.invoices%rowtype;
  prior gym_private.payments%rowtype;
  payment_id uuid := gen_random_uuid();
  paid numeric;
  zone_name text;
begin
  if actor is null then raise insufficient_privilege; end if;
  if p_amount is null or p_amount <= 0 or p_request is null then raise check_violation; end if;

  -- Serialize the ledger per invoice. Bump the version for stale snapshot detection.
  select * into bill from gym_private.invoices
    where gym_id=p_gym and branch_id=p_branch and id=p_invoice for update;
  if not found then raise insufficient_privilege; end if;
  select * into prior from gym_private.payments
    where gym_id=p_gym and actor_id=actor and request_id=p_request;
  if found then
    if prior.invoice_id <> p_invoice or prior.amount_minor <> p_amount
       or prior.method is distinct from p_method then raise unique_violation; end if;
    return prior.id;
  end if;
  if not exists (select from gym_private.memberships where gym_id=p_gym and branch_id=p_branch
    and id=bill.membership_id and cancelled_at is null) then raise check_violation; end if;
  select coalesce(sum(amount_minor),0) into paid from gym_private.payments
    where gym_id=p_gym and branch_id=p_branch and invoice_id=p_invoice;
  if paid + p_amount > bill.amount_minor then raise check_violation; end if;
  select timezone into strict zone_name from gym_private.gyms where id=p_gym;
  update gym_private.invoices set version=version+1 where id=p_invoice;
  insert into gym_private.payments
    (id,gym_id,branch_id,invoice_id,amount_minor,currency,method,local_date,actor_id,request_id)
    values(payment_id,p_gym,p_branch,p_invoice,p_amount,bill.currency,p_method,
      (statement_timestamp() at time zone zone_name)::date,actor,p_request);
  insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
    values(p_gym,p_branch,actor,'payment.recorded',payment_id,p_request);
  return payment_id;
end $$;
alter function gym_private.record_payment(uuid,uuid,uuid,bigint,text,uuid) owner to gymos_api;
revoke all on function gym_private.record_payment(uuid,uuid,uuid,bigint,text,uuid) from public,anon,authenticated;
revoke create on schema gym_private from gymos_api,gymos_acl;
revoke create on schema public from gymos_api;
