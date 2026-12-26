create table gym_private.coaching (
 id uuid primary key default gen_random_uuid(), gym_id uuid not null,branch_id uuid not null,member_id uuid not null,
 foreign key(gym_id,branch_id,member_id) references gym_private.members(gym_id,branch_id,id),
 author uuid not null,foreign key(gym_id,author) references gym_private.gym_users(gym_id,id),
 kind text not null check(kind in ('consent','progress','diet','workout','freeze')),
 body text check(length(body) between 1 and 1500),kg numeric(5,2) check(kg>0 and kg<=600),waist numeric(5,2) check(waist>0 and waist<=400),
 term uuid references gym_private.memberships(id),decision text check(decision in ('pending','approved','declined')),
 created_at timestamptz not null default statement_timestamp(),updated_at timestamptz not null default statement_timestamp(),version integer not null default 1
);
create index coaching_history on gym_private.coaching(gym_id,branch_id,member_id,created_at desc);
create unique index coaching_one on gym_private.coaching(member_id,kind) where kind='consent' or decision='pending';
alter table gym_private.coaching enable row level security;
alter table gym_private.coaching force row level security;
create trigger stamp before insert or update on gym_private.coaching for each row execute function gym_private.stamp();
grant select,insert,delete,update(decision) on gym_private.coaching to gymos_registry;
create policy coaching_access on gym_private.coaching to gymos_registry using(
 (gym_private.actor(gym_id,branch_id,'audit.read') is not null or
 (gym_private.actor(gym_id,branch_id,'registry.assigned') is not null and
 exists(select from gym_private.members m where m.id=member_id and m.archived_at is null))
 or (kind='freeze' and gym_private.actor(gym_id,branch_id,'registry.manage') is not null)));
grant select on gym_private.training_sessions to gymos_registry;
create policy coaching_history on gym_private.training_sessions for select to gymos_registry using(
 gym_private.actor(gym_id,branch_id,'registry.manage') is not null or
 exists(select from gym_private.members m where m.id=member_id and m.trainer_grant_id=trainer and m.archived_at is null));
create policy coaching_audit on gym_private.audit_logs to gymos_registry using(
 action like 'coach.%' and actor_id=coalesce(gym_private.actor(gym_id,branch_id,'registry.manage'),gym_private.actor(gym_id,branch_id,'registry.assigned')));
grant create on schema public to gymos_registry;
create function public.gymos_coach(p_gym uuid,p_branch uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 g uuid:=p_gym;b uuid:=p_branch;op text:=p_data->>'action';
 manager uuid:=gym_private.actor(g,b,'registry.manage');trainer uuid:=gym_private.actor(g,b,'registry.assigned');
 who uuid:=coalesce(manager,trainer);is_owner boolean:=gym_private.actor(g,b,'audit.read') is not null;
 mid uuid; archived boolean; consented boolean;target uuid;tid uuid;v int;today date;z text;note text:=nullif(btrim(p_data->>'body'),'');
begin
 if who is null or b is null or op is null then raise insufficient_privilege;end if;
 select id,archived_at is not null into strict mid,archived from gym_private.members
 where gym_id=g and branch_id=b and code=p_data->>'code';
 if archived and not (is_owner and op in ('read','withdraw')) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(mid::text,17));
 select timezone into strict z from gym_private.gyms where id=g;
 today:=(statement_timestamp() at time zone z)::date;
 consented:=exists(select from gym_private.coaching where member_id=mid and kind='consent');
 if op='read' then
  return jsonb_build_object('consent',consented,
   'records',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'body',body,'kg',kg,'waist',waist,'decision',decision,'date',created_at at time zone z,'updated',updated_at at time zone z) order by created_at desc)
    from gym_private.coaching where member_id=mid and (kind='freeze' or consented)),'[]'),
   'sessions',coalesce((select jsonb_agg(jsonb_build_object('start',begins at time zone z,'end',ends at time zone z,'cancelled',cancelled) order by begins desc)
    from gym_private.training_sessions where member_id=mid and (begins<=now() or cancelled)),'[]'));
 end if;
 if (select count(*) from gym_private.audit_logs where actor_id=who and action like 'coach.%' and created_at>now()-interval '1 minute')>=60 then raise check_violation;end if;
 if op='consent' and is_owner and p_data->'confirmed'='true'::jsonb then
   insert into gym_private.coaching(gym_id,branch_id,member_id,author,kind) values(g,b,mid,who,op);
 elsif op='withdraw' and is_owner then
   delete from gym_private.coaching where member_id=mid and kind<>'freeze';
 elsif consented and ((op='progress' and (trainer is not null or is_owner)) or (op in ('diet','workout') and trainer is not null)) then
   if note is null and (op<>'progress' or (p_data->>'kg' is null and p_data->>'waist' is null)) then raise check_violation;end if;
   insert into gym_private.coaching(gym_id,branch_id,member_id,author,kind,body,kg,waist)
   values(g,b,mid,who,op,note,case when op='progress' then (p_data->>'kg')::numeric end,case when op='progress' then (p_data->>'waist')::numeric end);
 elsif op='request' then
   select id into strict tid from gym_private.memberships where member_id=mid and cancelled_at is null and frozen_on is null and today>=start_date and today<end_date;
   insert into gym_private.coaching(gym_id,branch_id,member_id,author,kind,term,decision) values(g,b,mid,who,'freeze',tid,'pending');
 elsif op in ('approve','decline') and manager is not null then
   update gym_private.coaching set decision=case when op='approve' then 'approved' else 'declined' end
    where member_id=mid and kind='freeze' and id=(p_data->>'id')::uuid and decision='pending' returning term into strict tid;
   if op='approve' then
     select version into strict v from gym_private.memberships where id=tid and member_id=mid;
     perform public.gymos_terms(g,b,jsonb_build_object('action','freeze','member',mid,'term',tid,'version',v));
   end if;
 else raise insufficient_privilege;end if;
 target:=mid;
 insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id) values(g,b,who,'coach.'||op,target,gen_random_uuid());
 return '{}'::jsonb;
end $$;
alter function public.gymos_coach(uuid,uuid,jsonb) owner to gymos_registry;
revoke all on function public.gymos_coach(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_coach(uuid,uuid,jsonb) to authenticated;
revoke create on schema public from gymos_registry;
