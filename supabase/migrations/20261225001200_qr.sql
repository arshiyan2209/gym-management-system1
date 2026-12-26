create table gym_private.qr_tokens(
 id uuid primary key default gen_random_uuid(),
 gym_id uuid not null, branch_id uuid not null, member_id uuid not null,
 token_digest text not null unique check(token_digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null, revoked_at timestamptz,
 created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(),
 version integer not null default 1,
 foreign key(gym_id,branch_id,member_id) references gym_private.members(gym_id,branch_id,id),
 check(expires_at>created_at)
);
create unique index qr_active on gym_private.qr_tokens(member_id) where revoked_at is null;
create index qr_scope on gym_private.qr_tokens(gym_id,branch_id,member_id);
alter table gym_private.qr_tokens enable row level security;
alter table gym_private.qr_tokens force row level security;
create trigger stamp before insert or update on gym_private.qr_tokens for each row execute function gym_private.stamp();
grant select,insert,update(revoked_at) on gym_private.qr_tokens to gymos_registry;
create policy qr_read on gym_private.qr_tokens for select to gymos_registry using(
 gym_private.actor(gym_id,branch_id,'attendance.read') is not null or
 gym_private.actor(gym_id,branch_id,'registry.lookup') is not null);
create policy qr_manage on gym_private.qr_tokens to gymos_registry using(
 gym_private.actor(gym_id,branch_id,'attendance.read') is not null);
create policy qr_log on gym_private.audit_logs for insert to gymos_registry with check(
 actor_id=gym_private.desk(gym_id,branch_id) and action like 'qr.%');
create policy qr_budget on gym_private.audit_logs for select to gymos_registry using(
 actor_id=gym_private.desk(gym_id,branch_id) and action like 'qr.%');

create function gym_private.archive_card() returns trigger language plpgsql set search_path='' as $$
begin
 update gym_private.qr_tokens set revoked_at=statement_timestamp() where member_id=new.id and revoked_at is null;
 return new;
end $$;
revoke all on function gym_private.archive_card from public,anon,authenticated;
create trigger retire_card after update of archived_at on gym_private.members for each row
 when (old.archived_at is null and new.archived_at is not null) execute function gym_private.archive_card();

grant create on schema public to gymos_registry;
create function public.gymos_qr(p_gym uuid,p_branch uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 g uuid:=p_gym; b uuid:=p_branch;
 issuer uuid:=gym_private.actor(g,b,'attendance.read');
 who uuid:=coalesce(issuer,gym_private.actor(g,b,'registry.lookup'));
 op text:=p_data->>'action'; token text:=p_data->>'token';
 manual text:=upper(btrim(p_data->>'code'));
 mid uuid; card gym_private.qr_tokens; person record;
 day date; z text; result text; output jsonb:='{}'; source_name text;
begin
 if who is null or op is null or op not in ('status','issue','revoke','preview','checkin') then raise insufficient_privilege; end if;
 if op in ('status','issue','revoke') and issuer is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(who::text,81));
 if (select count(*) from gym_private.audit_logs where gym_id=g and branch_id=b and actor_id=who
  and action like 'qr.%' and created_at>=statement_timestamp()-interval '1 minute')>=60 then
  return jsonb_build_object('result','limited');
 end if;
 -- Same branch lock order as all daily marks, including manual fallback.
 perform pg_advisory_xact_lock(hashtextextended(b::text,71));
 if op in ('status','issue','revoke') then
   mid:=(p_data->>'member')::uuid;
   perform 1 from gym_private.members where gym_id=g and branch_id=b and id=mid and archived_at is null for update;
   if not found then raise insufficient_privilege; end if;
   select * into card from gym_private.qr_tokens where member_id=mid and revoked_at is null;
   if op='status' then
     return jsonb_build_object('result',case when card.id is null then 'none'
       when card.expires_at<=clock_timestamp() then 'expired' else 'active' end,
       'expires',card.expires_at,'id',card.id);
   end if;
   if card.id is distinct from (p_data->>'previous')::uuid then return jsonb_build_object('result','stale'); end if;
   update gym_private.qr_tokens set revoked_at=clock_timestamp() where id=card.id;
   if op='issue' then
     token:='GYMOS:1:'||replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
     insert into gym_private.qr_tokens(gym_id,branch_id,member_id,token_digest,expires_at)
     values(g,b,mid,encode(sha256(convert_to(token,'UTF8')),'hex'),statement_timestamp()+interval '365 days') returning * into card;
     output:=jsonb_build_object('token',token,'expires',card.expires_at,'id',card.id);
     result:='issued';
   else result:='revoked'; end if;
 else
   source_name:=case when token is null then 'manual' else 'qr' end;
   if token is not null and manual is null and token ~ '^GYMOS:1:[0-9a-f]{64}$' then
     select * into card from gym_private.qr_tokens where gym_id=g and branch_id=b and revoked_at is null
       and token_digest=encode(sha256(convert_to(token,'UTF8')),'hex');
     mid:=card.member_id;
   elsif token is null and length(manual) between 1 and 32 then
     select id into mid from gym_private.members where gym_id=g and branch_id=b and code=manual and archived_at is null;
   end if;
   result:='invalid';
   if mid is not null then
     perform pg_advisory_xact_lock(hashtextextended(mid::text,17));
     select timezone into strict z from gym_private.gyms where id=g;
     day:=(statement_timestamp() at time zone z)::date;
     select * into person from gym_private.roll(g,b,day,day,z,mid,null);
     if found and (token is null or card.expires_at>clock_timestamp()) then
       if person.blocked is not null then result:='ineligible';
       elsif person.mark='Present' then result:='duplicate';
       elsif person.mark<>'Not marked' then result:='marked';
       elsif exists(select from gym_private.attendance_days where gym_id=g and branch_id=b and local_date=day and finalized) then result:='locked';
       elsif op='preview' then result:='ready';
       elsif p_data->>'confirmed' is distinct from person.member_code then result:='confirm';
       else
         perform public.gymos_attendance(g,b,jsonb_build_object('action','mark','mode','daily','date',day,
           'code',person.member_code,'status','Present','items',jsonb_build_array(jsonb_build_object('id',mid,'version',person.rev))));
         update gym_private.attendance_records set source=source_name where gym_id=g and branch_id=b
           and member_id=mid and local_date=day and voided_at is null;
         result:='checked';
       end if;
       output:=jsonb_build_object('name',person.display_name,'code',person.member_code,'date',day);
     end if;
   end if;
 end if;
 insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
 values(g,b,who,'qr.'||coalesce(source_name||'.','')||op||'.'||result,coalesce(mid,b),gen_random_uuid());
 return output||jsonb_build_object('result',result);
end $$;
alter function public.gymos_qr(uuid,uuid,jsonb) owner to gymos_registry;
revoke all on function public.gymos_qr(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_qr(uuid,uuid,jsonb) to authenticated;
revoke create on schema public from gymos_registry;
