-- Calendar offers and immutable contract snapshots. Legacy plans remain day-based.
alter table gym_private.membership_plans
 drop constraint membership_plans_price_minor_check,
 alter column days drop not null,
 add column months integer check(months between 1 and 120),
 add check(num_nonnulls(days,months)=1),
 add column description text not null default '' check(length(description)<=500),
 add column trial boolean not null default false,
 add column joining_minor bigint not null default 0 check(joining_minor between 0 and 99999999999),
 add column discount integer not null default 0 check(discount between 0 and 99),
 add check((trial and price_minor=0 and joining_minor=0 and discount=0) or (not trial and price_minor>0));

alter table gym_private.memberships
 drop constraint memberships_price_minor_check,
 add check(price_minor>=0),
 drop constraint memberships_days_check,
 add check(days>0),
 add column snapshot jsonb not null default '{}',
 add column frozen_on date check(frozen_on is null or (frozen_on>=start_date and frozen_on<end_date and cancelled_at is null)),
 add column history jsonb not null default '[]';

grant select(currency) on gym_private.gyms to gymos_registry;
grant select,insert,update on gym_private.membership_plans to gymos_registry;
grant insert,update(frozen_on,cancelled_at,days,end_date,history) on gym_private.memberships to gymos_registry;
create policy offer_read on gym_private.membership_plans for select to gymos_registry
 using(gym_private.actor(gym_id,branch_id,'plans.read') is not null);
create policy offer_manage on gym_private.membership_plans to gymos_registry
 using(gym_private.actor(gym_id,branch_id,'registry.manage') is not null);
create policy term_create on gym_private.memberships for insert to gymos_registry
 with check(gym_private.actor(gym_id,branch_id,'plans.read') is not null);
create policy term_manage on gym_private.memberships for update to gymos_registry
 using(gym_private.actor(gym_id,branch_id,'registry.manage') is not null);
create policy contract_audit on gym_private.audit_logs for insert to gymos_registry
 with check(actor_id=gym_private.actor(gym_id,branch_id,'plans.read') and action in ('member.plan','member.term'));

create function gym_private.term_state(t gym_private.memberships,d date) returns text
language sql immutable set search_path='' as $$
 select case when t.cancelled_at is not null then 'Cancelled'
 when t.frozen_on is not null then 'Frozen'
 when d<t.start_date then 'Pending'
 when d>=t.end_date then 'Expired'
 when t.end_date-d<=7 then 'Expiring soon' else 'Active' end
$$;
revoke all on function gym_private.term_state from public,anon,authenticated;
grant execute on function gym_private.term_state to gymos_registry;

grant create on schema public to gymos_registry;
create function public.gymos_terms(p_gym uuid,p_branch uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who uuid:=gym_private.actor(p_gym,p_branch,'plans.read');
 manager boolean:=gym_private.actor(p_gym,p_branch,'registry.manage') is not null;
 op text:=p_data->>'action';
 mid uuid:=(p_data->>'member')::uuid;
 pid uuid:=(p_data->>'plan')::uuid;
 tid uuid:=(p_data->>'term')::uuid;
 today date; money_code text; joined date; person text; archived boolean;
 offer gym_private.membership_plans;
 term gym_private.memberships;
 first_day date; last_day date; extra bigint; total bigint; delta integer:=0;
 event jsonb; target uuid; br uuid;
begin
 if who is null or op is null or (not manager and op not in ('read','assign','renew')) then
   raise insufficient_privilege;
 end if;
 select (statement_timestamp() at time zone timezone)::date,currency into strict today,money_code
 from gym_private.gyms where id=p_gym;
 if mid is not null then
   if op<>'read' then perform pg_advisory_xact_lock(hashtextextended(mid::text,17)); end if;
   select joined_on,name,archived_at is not null into strict joined,person,archived
   from gym_private.members where gym_id=p_gym and branch_id=p_branch and id=mid;
   if archived and op<>'read' then raise insufficient_privilege; end if;
 end if;
 if op='read' then
   return jsonb_build_object('today',today,'joined',joined,'name',person,'archived',archived,
   'plans',coalesce((select jsonb_agg(jsonb_build_object('id',id,'version',version,'name',name,
     'fee',price_minor::text,'joining',joining_minor::text,'discount',discount,'trial',trial,
     'months',months,'days',days,'description',description,'active',archived_at is null)
     order by archived_at nulls first,name) from gym_private.membership_plans
     where gym_id=p_gym and branch_id=p_branch),'[]'),
   'terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'plan',plan_id,'name',label,
     'version',version,'fee',price_minor::text,'start',start_date,'expiry',end_date,
     'due',case when price_minor>0 then start_date end,'snapshot',snapshot,'history',history,
     'status',gym_private.term_state(t,today)) order by start_date desc,created_at desc)
     from gym_private.memberships t where gym_id=p_gym and branch_id=p_branch and member_id=mid),'[]'));
 end if;
 if op='save' then
   if (p_data->>'fee')::bigint>99999999999 or p_data->>'unit' is null or
      p_data->>'unit' not in ('days','months') or p_data->>'active' is null then raise check_violation; end if;
   offer.name:=btrim(p_data->>'name');
   offer.description:=coalesce(p_data->>'description','');
   offer.trial:=(p_data->>'trial')::boolean;
   offer.price_minor:=(p_data->>'fee')::bigint;
   offer.joining_minor:=(p_data->>'joining')::bigint;
   offer.discount:=(p_data->>'discount')::integer;
   offer.archived_at:=case when not (p_data->>'active')::boolean then statement_timestamp() end;
   if p_data->>'unit'='days' then offer.days:=(p_data->>'duration')::integer;
   else offer.months:=(p_data->>'duration')::integer; end if;
   -- Publish independent branch offers in one transaction.
   for br in select p_branch union select value::uuid from jsonb_array_elements_text(p_data->'also') loop
     if gym_private.actor(p_gym,br,'registry.manage') is null then raise insufficient_privilege; end if;
     if pid is null then
       insert into gym_private.membership_plans(gym_id,branch_id,name,description,trial,price_minor,
         joining_minor,discount,days,months,archived_at,currency)
       values(p_gym,br,offer.name,offer.description,offer.trial,offer.price_minor,
         offer.joining_minor,offer.discount,offer.days,offer.months,offer.archived_at,money_code) returning id into target;
     else
       if br<>p_branch then raise insufficient_privilege; end if;
       update gym_private.membership_plans set name=offer.name,description=offer.description,trial=offer.trial,
         price_minor=offer.price_minor,joining_minor=offer.joining_minor,discount=offer.discount,
         days=offer.days,months=offer.months,archived_at=offer.archived_at
       where gym_id=p_gym and branch_id=br and id=pid and version=(p_data->>'version')::integer
       returning id into strict target;
     end if;
     insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
     values(p_gym,br,who,'member.plan',target,gen_random_uuid());
   end loop;
   return '{}'::jsonb;
 end if;
 if mid is null then raise check_violation; end if;
 event:=jsonb_build_object('action',op,'date',today);
 if op in ('assign','renew','upgrade','downgrade') then
   select * into strict offer from gym_private.membership_plans
    where gym_id=p_gym and branch_id=p_branch and id=pid and archived_at is null
    and version=(p_data->>'version')::integer;
   select * into term from gym_private.memberships where gym_id=p_gym and branch_id=p_branch
     and member_id=mid and cancelled_at is null order by end_date desc limit 1;
   if term.id is distinct from tid or (term.id is null)<>(op='assign') or term.frozen_on is not null
     or (op in ('upgrade','downgrade') and term.plan_id=pid)
     or (op='renew' and term.plan_id<>pid) then raise check_violation; end if;
   first_day:=greatest(today,term.end_date);
   if p_data->>'start' is not null then
     if p_data->>'start' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (p_data->>'start')::date<first_day then raise check_violation; end if;
     first_day:=(p_data->>'start')::date;
   end if;
   last_day:=coalesce(first_day+offer.days,(first_day+make_interval(months=>offer.months))::date);
   extra:=case when term.id is null then offer.joining_minor else 0 end;
   total:=case when offer.trial then 0 else greatest(1,round(offer.price_minor::numeric*(100-offer.discount)/100))::bigint+extra end;
   insert into gym_private.memberships(gym_id,branch_id,member_id,plan_id,label,price_minor,currency,
     days,start_date,end_date,snapshot,history)
   values(p_gym,p_branch,mid,pid,offer.name,total,money_code,last_day-first_day,first_day,last_day,
     jsonb_build_object('fee',offer.price_minor::text,'joining',extra::text,'discount',offer.discount,
       'description',offer.description,'trial',offer.trial,'duration',coalesce(offer.months,offer.days),
       'unit',case when offer.months is null then 'days' else 'months' end,'previous',term.id),
     jsonb_build_array(event||jsonb_build_object('expiry',last_day))) returning id into target;
 elsif op in ('freeze','resume','cancel') then
   select * into strict term from gym_private.memberships where gym_id=p_gym and branch_id=p_branch
    and member_id=mid and id=tid and cancelled_at is null and version=(p_data->>'version')::integer;
   if term.frozen_on is null and today>=term.end_date then raise check_violation; end if;
   if op='freeze' then
     if term.frozen_on is not null or today<term.start_date or exists(select from gym_private.memberships
       where member_id=mid and cancelled_at is null and start_date>=term.end_date) then raise check_violation; end if;
   elsif op='resume' then
     if term.frozen_on is null or today<term.frozen_on then raise check_violation; end if;
     delta:=today-term.frozen_on;
   end if;
   update gym_private.memberships set frozen_on=case when op='freeze' then today end,
     cancelled_at=case when op='cancel' then statement_timestamp() end,
     days=days+delta,end_date=end_date+delta,
     history=history||jsonb_build_array(event||jsonb_build_object('expiry',end_date+delta))
     where id=tid returning id into strict target;
 else raise check_violation; end if;
 insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
 values(p_gym,p_branch,who,'member.term',target,gen_random_uuid());
 return jsonb_build_object('id',target);
end $$;
alter function public.gymos_terms(uuid,uuid,jsonb) owner to gymos_registry;
revoke all on function public.gymos_terms(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_terms(uuid,uuid,jsonb) to authenticated;
revoke create on schema public from gymos_registry;

create or replace function public.gymos_directory(p_gym uuid,p_branch uuid,p_filter jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=gym_private.actor(p_gym,p_branch,'members.read');
 manage boolean:=gym_private.actor(p_gym,p_branch,'registry.manage') is not null;
 lookup boolean:=gym_private.actor(p_gym,p_branch,'registry.lookup') is not null;
 exporting boolean:=coalesce((p_filter->>'export')::boolean,false);
 target uuid:=(p_filter->>'id')::uuid;
 q text:=btrim(coalesce(p_filter->>'q',''));
 day date;
 n integer:=coalesce((p_filter->>'page')::int,1);
 size integer:=case when exporting then 100 else 10 end;
 result jsonb;
begin
 if actor is null and not lookup and gym_private.actor(p_gym,p_branch,'registry.assigned') is null then
   raise insufficient_privilege;
 end if;
 if exporting and gym_private.actor(p_gym,p_branch,'registry.csv') is null then raise insufficient_privilege; end if;
 if n not between 1 and 1000000 or length(q)>120 then raise check_violation; end if;
 select (statement_timestamp() at time zone timezone)::date into strict day from gym_private.gyms where id=p_gym;
 if exporting then
   insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
    values(p_gym,p_branch,actor,'member.export',p_branch,gen_random_uuid());
 end if;
 with scoped as (
   select m.*,case
     when m.archived_at is not null then 'Archived'
     else coalesce((select gym_private.term_state(s,day)
       from gym_private.memberships s where s.member_id=m.id
       order by case when s.cancelled_at is not null then 3
         when s.frozen_on is not null or day>=s.start_date and day<s.end_date then 0
         when s.start_date>day then 1 else 2 end,
         case when s.start_date>day then s.start_date end,s.end_date desc limit 1),'No plan') end as status
   from gym_private.members m where m.gym_id=p_gym and m.branch_id=p_branch
     and (target is null or (actor is not null and m.id=target))
     and (actor is not null or m.archived_at is null)
     and (case when lookup then upper(m.code)=upper(q)
          else strpos(lower(m.name),lower(q))>0 or strpos(lower(m.code),lower(q))>0
          or (actor is not null and strpos(m.phone_e164,q)>0) end)
     and (actor is null or (coalesce((p_filter->>'from')::date,m.joined_on)<=m.joined_on
       and coalesce((p_filter->>'to')::date,m.joined_on)>=m.joined_on))
 ), filtered as (
   select * from scoped where actor is null or coalesce(p_filter->>'status','All')='All'
     or status=p_filter->>'status'
 ), portion as (select * from filtered order by joined_on desc,id limit size offset (n-1)*size)
 select jsonb_build_object('total',(select count(*) from filtered),'today',day,
   'trainers',coalesce((select jsonb_agg(t order by t.name) from gym_private.trainers(p_gym,p_branch) t),'[]'),
   'items',coalesce((select jsonb_agg(
     jsonb_build_object('name',m.name,'code',m.code,'status',case when actor is null then
       case when m.status in ('Active','Expiring soon') then 'Active' else 'Inactive' end else m.status end)
     || case when actor is null then '{}'::jsonb else
        jsonb_build_object('id',m.id,'joined',m.joined_on,'phone',m.phone_e164,'email',m.email,'version',m.version)
        || case when target is null then '{}'::jsonb else jsonb_build_object(
          'birth',m.birth_date,'emergency',m.emergency_phone,'whatsapp',m.whatsapp,'sms',m.sms)
          || case when manage then jsonb_build_object('notes',m.notes,'trainer',m.trainer_grant_id)
             else '{}'::jsonb end end end order by m.joined_on desc,m.id)
    from portion m),'[]')) into result;
 return result;
end $$;
