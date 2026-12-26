create function gym_private.billing_owner(g uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from gym_private.gym_users u join gym_private.profiles p on p.id=u.profile_id
 where u.gym_id=g and u.profile_id=gym_private.verified() and u.archived_at is null and p.archived_at is null and u.role='owner')
$$;
alter function gym_private.billing_owner(uuid) owner to gymos_platform;
revoke all on function gym_private.billing_owner(uuid) from public,authenticated,anon;
grant execute on function gym_private.billing_owner(uuid) to gymos_gate;

create function public.gymos_platform(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=gym_private.verified();op text:=p_data->>'action';g uuid:=(p_data->>'gym')::uuid;
 target uuid:=(p_data->>'id')::uuid;plan uuid:=(p_data->>'plan')::uuid;
 staff_ok boolean;is_customer boolean;result jsonb;meta jsonb:='{}';reason text:=nullif(btrim(p_data->>'reason'),'');
 key_id uuid:=(p_data->>'key')::uuid; sub gym_private.subscriptions; rec gym_private.subscription_payments;
 quote gym_private.saas_plans;local_day date;admin_view boolean;skip_count int:=coalesce((p_data->>'offset')::int,0);
begin
 if uid is null or op is null or skip_count<0 then raise insufficient_privilege;end if;
 staff_ok:=exists(select from gym_private.platform_admins where user_id=uid and active);
 is_customer:=gym_private.billing_owner(g);
 if op='access' then return jsonb_build_object('admin',staff_ok,'billing',exists(select from gym_private.gym_users where profile_id=uid and role='owner' and archived_at is null));end if;
 admin_view:=op not in ('accounts','account','request');
 if (admin_view and not staff_ok) or (not admin_view and op<>'accounts' and not is_customer) then raise insufficient_privilege;end if;
 if op='accounts' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id) from gym_private.gyms
   where gym_private.billing_owner(id) and archived_at is null),'[]');
 end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,14));
 if (select count(*) from gym_private.platform_events where actor=uid and created_at>now()-interval '1 minute')>=120 then raise exception 'Rate limit' using errcode='P0429';end if;
 if op='overview' then
   g:=null;
   select jsonb_build_object(
    'total',(select count(*) from gym_private.gyms where archived_at is null),
    'onboarded',(select count(*) from gym_private.gyms where created_at>=now()-interval '30 days' and archived_at is null),
    'active',(select count(*) from gym_private.gyms where gym_private.licensed(id,'core')),
    'members',(select count(*) from gym_private.members where archived_at is null),
    'branches',(select count(*) from gym_private.branches where archived_at is null),
    'opened',(select count(*) from gym_private.communications where opened_at is not null),
    'sent',(select count(*) from gym_private.communications where sent_at is not null),
    'dbBytes',pg_database_size(current_database())::text,
    'connections',pg_stat_get_db_numbackends((select oid from pg_database where datname=current_database())),
    'maxConnections',current_setting('max_connections')::int,
    'pending',(select count(*) from gym_private.support_cases where state<>'resolved'),
    'plans',(select jsonb_agg(to_jsonb(p) order by price_minor) from gym_private.saas_plans p),
    'gyms',coalesce((select jsonb_agg(to_jsonb(x)) from (
      select t.id,t.name,t.created_at,t.suspended_at is not null suspended,p.name plan,s.ends,
      case when s.state in ('closed','paused') then s.state when d<s.starts then 'scheduled' when d>=s.ends then 'expired' else s.state end status,
      (select count(*) from gym_private.support_cases c where c.gym_id=t.id and c.state<>'resolved') tickets
      from gym_private.gyms t join gym_private.subscriptions s on s.gym_id=t.id join gym_private.saas_plans p on p.id=s.plan_id
      cross join lateral(select (statement_timestamp() at time zone 'Asia/Kolkata')::date d) dates
      where t.archived_at is null order by t.created_at desc,t.id offset skip_count limit 25)x),'[]'),
    'events',coalesce((select jsonb_agg(to_jsonb(e)) from (select actor,action,gym_id,platform_events.target,created_at,detail from gym_private.platform_events order by created_at desc limit 50)e),'[]')
   ) into result;
 elsif op='plan' then
   g:=null;
   if target is not null then
    select * into strict quote from gym_private.saas_plans where id=target and version=(p_data->>'version')::int for update;
    if (quote.trial_days>0) is distinct from ((p_data->>'trial_days')::int>0) then raise check_violation;end if;
   elsif (p_data->>'trial_days')::int<>0 then raise check_violation;end if;
   insert into gym_private.saas_plans(id,name,price_minor,members,branches,staff,qr,reminders,analytics,trial_days)
    values(coalesce(target,gen_random_uuid()),btrim(p_data->>'name'),(p_data->>'price_minor')::int,(p_data->>'members')::int,(p_data->>'branches')::int,(p_data->>'staff')::int,(p_data->>'qr')::boolean,(p_data->>'reminders')::boolean,(p_data->>'analytics')::boolean,(p_data->>'trial_days')::int)
    on conflict(id) do update set name=excluded.name,price_minor=excluded.price_minor,members=excluded.members,branches=excluded.branches,staff=excluded.staff,qr=excluded.qr,reminders=excluded.reminders,analytics=excluded.analytics,trial_days=excluded.trial_days
    returning * into quote;
   target:=quote.id;meta:=to_jsonb(quote);
 else
   select (statement_timestamp() at time zone 'Asia/Kolkata')::date into strict local_day from gym_private.gyms where id=g and archived_at is null;
   select * into strict sub from gym_private.subscriptions where gym_id=g for update;
   if op in ('account','inspect') then
    select jsonb_build_object('id',t.id,'name',t.name,'suspended',t.suspended_at is not null,'today',local_day,
     'subscription',to_jsonb(sub),'plan',to_jsonb(p),
     'status',case when sub.state in ('closed','paused') then sub.state when local_day<sub.starts then 'scheduled' when local_day>=sub.ends then 'expired' else sub.state end,
     'members',(select count(*) from gym_private.members where gym_id=g and archived_at is null),
     'branches',(select count(*) from gym_private.branches where gym_id=g and archived_at is null),
     'staff',(select count(*) from gym_private.gym_users where gym_id=g and role<>'owner' and archived_at is null),
     'opened',(select count(*) from gym_private.communications where gym_id=g and opened_at is not null),
     'sent',(select count(*) from gym_private.communications where gym_id=g and sent_at is not null),
     'payments',coalesce((select jsonb_agg(to_jsonb(r)) from (select id,amount_minor,method,paid_on,created_at from gym_private.subscription_payments where gym_id=g order by created_at desc limit 100)r),'[]'),
     'cases',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from gym_private.support_cases where gym_id=g order by (state='resolved'),created_at desc limit 100)c),'[]'))
     into result from gym_private.gyms t join gym_private.saas_plans p on p.id=sub.plan_id where t.id=g;
   elsif op='request' then
    if (select count(*) from gym_private.support_cases where gym_id=g and created_at>now()-interval '1 hour')>=10 then raise check_violation;end if;
    insert into gym_private.support_cases(gym_id,topic,details) values(g,p_data->>'topic',btrim(p_data->>'details')) returning id into target;
   elsif op='reply' then
    update gym_private.support_cases set state=p_data->>'state',reply=btrim(p_data->>'reply') where gym_id=g and id=target and version=(p_data->>'version')::int and state<>'resolved';
    if not found then raise check_violation;end if;
   elsif op in ('suspend','activate','close','subscribe') then
    if reason is null or length(reason)>180 or sub.state='closed' or sub.version is distinct from (p_data->>'version')::int then raise check_violation;end if;
    if op='subscribe' then
     if p_data->>'state' not in ('active','paused','trial') then raise check_violation;end if;
     select * into strict quote from gym_private.saas_plans where id=plan;
     update gym_private.subscriptions set plan_id=plan,price_minor=quote.price_minor,starts=(p_data->>'starts')::date,ends=(p_data->>'ends')::date,state=p_data->>'state' where gym_id=g returning * into sub;
    else
     if op='close' then
      update gym_private.support_cases set state='resolved',reply='Account closed. Data retained.' where gym_id=g and id=target and topic='closure' and state<>'resolved';
      if not found then raise insufficient_privilege;end if;
     end if;
     update gym_private.gyms set suspended_at=case when op<>'activate' then statement_timestamp() end where id=g;
     update gym_private.subscriptions set state=case when op='close' then 'closed' else state end where gym_id=g returning * into sub;
    end if;
    meta:=jsonb_build_object('subscription',sub,'reason',reason);
   elsif op='payment' then
    if sub.state='closed' or (p_data->>'paid_on')::date>local_day then raise check_violation;end if;
    insert into gym_private.subscription_payments(request_id,gym_id,plan_id,amount_minor,paid_on,method,actor)
     values(key_id,g,sub.plan_id,(p_data->>'amount_minor')::int,(p_data->>'paid_on')::date,p_data->>'method',uid)
     on conflict(request_id) do nothing returning * into rec;
    if not found then
      select * into strict rec from gym_private.subscription_payments where request_id=key_id and actor=uid and gym_id=g
       and amount_minor=(p_data->>'amount_minor')::int and method=p_data->>'method' and paid_on=(p_data->>'paid_on')::date;
      return jsonb_build_object('id',rec.id);
    end if;
    target:=rec.id;meta:=jsonb_build_object('amount_minor',rec.amount_minor,'paid_on',rec.paid_on);
   else raise insufficient_privilege;end if;
 end if;
 insert into gym_private.platform_events(gym_id,actor,action,target,detail) values(g,uid,op,target,meta);
 return coalesce(result,jsonb_build_object('id',target));
end $$;
alter function public.gymos_platform(jsonb) owner to gymos_platform;
revoke all on function public.gymos_platform(jsonb) from public,anon;
grant execute on function public.gymos_platform(jsonb) to authenticated;
-- Separate owner-only data portability path. No platform grant to tenant content.
grant select(id,suspended_at,archived_at) on gym_private.gyms to gymos_gate;
create policy portability on gym_private.gyms for select to gymos_gate using(gym_private.billing_owner(id) and suspended_at is null and archived_at is null);
grant insert on gym_private.platform_events to gymos_gate;
grant execute on function gym_private.verified() to gymos_gate;
create policy portability on gym_private.platform_events for insert to gymos_gate with check(actor=gym_private.verified() and action='export' and gym_private.billing_owner(gym_id));
grant select(gym_id,id,branch_id,code,name,phone_e164,joined_on,archived_at) on gym_private.members to gymos_gate;
create policy portability on gym_private.members for select to gymos_gate using(gym_id=nullif(current_setting('gymos.export',true),'')::uuid);
grant select(gym_id,id,member_id,label,start_date,end_date,frozen_on,cancelled_at) on gym_private.memberships to gymos_gate;
create policy portability on gym_private.memberships for select to gymos_gate using(gym_id=nullif(current_setting('gymos.export',true),'')::uuid);
grant select(gym_id,id,membership_id,number,currency,due_date,amount_minor) on gym_private.invoices to gymos_gate;
create policy portability on gym_private.invoices for select to gymos_gate using(gym_id=nullif(current_setting('gymos.export',true),'')::uuid);
grant select(gym_id,id,invoice_id,currency,local_date,method,amount_minor) on gym_private.payments to gymos_gate;
create policy portability on gym_private.payments for select to gymos_gate using(gym_id=nullif(current_setting('gymos.export',true),'')::uuid);
grant select(gym_id,id,kind,payment_id,local_date,amount_minor) on gym_private.adjustments to gymos_gate;
create policy portability on gym_private.adjustments for select to gymos_gate using(gym_id=nullif(current_setting('gymos.export',true),'')::uuid);
grant select(gym_id,id,member_id,branch_id,local_date,status,voided_at) on gym_private.attendance_records to gymos_gate;
create policy portability on gym_private.attendance_records for select to gymos_gate using(gym_id=nullif(current_setting('gymos.export',true),'')::uuid);
create function public.gymos_portability(p_gym uuid,p_kind text,p_after uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(select from gym_private.gyms where id=p_gym) then raise insufficient_privilege;end if;
 perform set_config('gymos.export',p_gym::text,true);
 if p_after is null or p_after='00000000-0000-0000-0000-000000000000' then
  insert into gym_private.platform_events(actor,action,gym_id,detail) values(gym_private.verified(),'export',p_gym,jsonb_build_object('dataset',p_kind));
 end if;
 case p_kind
 when 'members' then select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into result from (select id,branch_id,code,name,phone_e164,joined_on,archived_at from gym_private.members where gym_id=p_gym and (p_after is null or id>p_after) order by id limit 500)x;
when 'memberships' then select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into result from (select id,member_id,label,start_date,end_date,frozen_on,cancelled_at from gym_private.memberships where gym_id=p_gym and (p_after is null or id>p_after) order by id limit 500)x;
when 'invoices' then select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into result from (select id,membership_id,number,currency,due_date,amount_minor::text from gym_private.invoices where gym_id=p_gym and (p_after is null or id>p_after) order by id limit 500)x;
when 'payments' then select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into result from (select id,invoice_id,currency,local_date,method,amount_minor::text from gym_private.payments where gym_id=p_gym and (p_after is null or id>p_after) order by id limit 500)x;
when 'adjustments' then select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into result from (select id,kind,payment_id,local_date,amount_minor::text from gym_private.adjustments where gym_id=p_gym and (p_after is null or id>p_after) order by id limit 500)x;
when 'attendance_records' then select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into result from (select id,member_id,branch_id,local_date,status,voided_at from gym_private.attendance_records where gym_id=p_gym and (p_after is null or id>p_after) order by id limit 500)x;
 else raise check_violation;end case;
 return result;
end $$;
alter function public.gymos_portability(uuid,text,uuid) owner to gymos_gate;
revoke all on function public.gymos_portability(uuid,text,uuid) from public,anon;
grant execute on function public.gymos_portability(uuid,text,uuid) to authenticated;
revoke create on schema public,gym_private from gymos_platform,gymos_gate;
create policy reminder_entitlement on gym_private.reminders as restrictive for select to gymos_retention
 using(gym_private.licensed(gym_id,'reminders',branch_id));

create or replace function public.gymos_contexts() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=gym_private.verified();
begin
  if uid is null then raise insufficient_privilege; end if;
  return jsonb_build_object('userId',uid,
    'profile',(select jsonb_build_object('name',display_name,'phone',phone,'version',version)
      from gym_private.profiles where id=uid),
    'contexts',coalesce((select jsonb_agg(jsonb_build_object(
      'gymId',g.id,'gym',g.name,'branchId',b.id,'branch',b.name,'role',u.role,'collect',u.collect,'qr',gym_private.licensed(g.id,'qr',b.id),'analytics',gym_private.licensed(g.id,'analytics',b.id),'reminders',gym_private.licensed(g.id,'reminders',b.id),
      'currency',g.currency,'timezone',g.timezone,'version',g.version,
      'address',case when u.role='owner' then g.address end,
      'phone',case when u.role='owner' then g.contact_phone end
    ) order by g.name,b.name,b.id)
    from gym_private.gym_users u join gym_private.gyms g on g.id=u.gym_id
    join gym_private.branches b on b.gym_id=g.id where u.profile_id=uid),'[]'::jsonb));
end $$;
