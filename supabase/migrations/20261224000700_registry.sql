-- Keep the registry behind a non-login role and explicit RPC projections.
create role gymos_registry nologin noinherit nobypassrls;
grant gymos_registry to postgres;
grant usage,create on schema public,gym_private to gymos_registry;
grant execute on function gym_private.actor(uuid,uuid,text) to gymos_registry;

alter table gym_private.members
  add column email text check (length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  add column joined_on date,
  add column birth_date date,
  add column emergency_phone text check (emergency_phone ~ '^[+][1-9][0-9]{6,14}$'),
  add column notes text check(length(notes)<=2000),
  add column trainer_grant_id uuid,
  add column whatsapp boolean not null default false,
  add column sms boolean not null default false,
  add foreign key (gym_id,branch_id,trainer_grant_id) references gym_private.branch_grants(gym_id,branch_id,id),
  add check (birth_date is null or (birth_date >= date '1900-01-01' and birth_date<=joined_on)),
  add check (not (whatsapp or sms) or consent_at is not null);
update gym_private.members m set joined_on=(m.created_at at time zone g.timezone)::date
from gym_private.gyms g where m.gym_id=g.id;
alter table gym_private.members alter column joined_on set default current_date,
  alter column joined_on set not null;
create index members_joined on gym_private.members(gym_id,branch_id,joined_on desc,id);
create index members_trainer on gym_private.members(gym_id,branch_id,trainer_grant_id);
create index members_email on gym_private.members(gym_id,branch_id,lower(email)) where email is not null;
create unique index member_code_per_gym on gym_private.members(gym_id,code)
  where code ~ '^M-[A-F0-9]{12}$';

insert into gym_private.role_permissions(role,permission) values
 ('owner','registry.manage'),('manager','registry.manage'),
 ('owner','registry.csv'),('trainer','registry.assigned'),('authorized','registry.lookup');

grant select on gym_private.members,gym_private.memberships,gym_private.branch_grants,
  gym_private.gym_users to gymos_registry;
grant select(id,timezone) on gym_private.gyms to gymos_registry;
grant select(id,display_name,archived_at) on gym_private.profiles to gymos_registry;
grant insert on gym_private.members,gym_private.audit_logs to gymos_registry;
grant update(name,phone_e164,email,joined_on,birth_date,emergency_phone,notes,trainer_grant_id,
 whatsapp,sms,consent_at,archived_at) on gym_private.members to gymos_registry;

create policy registry_context on gym_private.gyms for select to gymos_registry using (
  exists(select from gym_private.gym_users u where u.gym_id=gyms.id));
-- Verify actor membership with the same ACL helper used by Phase 03.
grant execute on function gym_private.verified() to gymos_registry;
create policy registry_users on gym_private.gym_users for select to gymos_registry using (
 archived_at is null and (profile_id=gym_private.verified() or (role='trainer' and exists(select from gym_private.branch_grants x where x.gym_user_id=gym_users.id and x.gym_id=gym_users.gym_id))));
create policy registry_grants on gym_private.branch_grants for select to gymos_registry using (
 archived_at is null and (gym_private.actor(gym_id,branch_id,'registry.manage') is not null
 or gym_user_id=gym_private.actor(gym_id,branch_id,'registry.assigned')));
create policy trainer_names on gym_private.profiles for select to gymos_registry using (
 archived_at is null and exists(select from gym_private.gym_users u
 join gym_private.branch_grants bg on bg.gym_user_id=u.id and bg.gym_id=u.gym_id
 where u.profile_id=profiles.id and u.role='trainer'));
create policy registry_read on gym_private.members for select to gymos_registry using (
 gym_private.actor(gym_id,branch_id,'members.read') is not null
 or gym_private.actor(gym_id,branch_id,'registry.lookup') is not null
 or exists(select from gym_private.branch_grants bg where bg.id=trainer_grant_id
    and bg.gym_user_id=gym_private.actor(members.gym_id,members.branch_id,'registry.assigned')));
create policy registry_terms on gym_private.memberships for select to gymos_registry using (
 exists(select from gym_private.members m where m.id=memberships.member_id));
create policy registry_create on gym_private.members for insert to gymos_registry
 with check (gym_private.actor(gym_id,branch_id,'members.read') is not null);
create policy registry_edit on gym_private.members for update to gymos_registry
 using (gym_private.actor(gym_id,branch_id,'members.read') is not null)
 with check (gym_private.actor(gym_id,branch_id,'members.read') is not null);
create policy registry_log on gym_private.audit_logs for insert to gymos_registry
 with check(actor_id=gym_private.actor(gym_id,branch_id,'members.read') and
 action in ('member.create','member.update','member.archive','member.restore','member.import','member.export','member.photo'));

create function gym_private.trainers(g uuid,b uuid) returns table(id uuid,name text)
language sql stable set search_path='' as $$
 select bg.id,p.display_name from gym_private.branch_grants bg
 join gym_private.gym_users u on u.gym_id=bg.gym_id and u.id=bg.gym_user_id
 join gym_private.profiles p on p.id=u.profile_id
 where bg.gym_id=g and bg.branch_id=b and u.role='trainer'
   and gym_private.actor(g,b,'registry.manage') is not null
$$;
revoke all on function gym_private.trainers(uuid,uuid) from public,anon,authenticated;
grant execute on function gym_private.trainers(uuid,uuid) to gymos_registry;

create function public.gymos_directory(p_gym uuid,p_branch uuid,p_filter jsonb)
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
     when exists(select from gym_private.memberships s where s.member_id=m.id and s.cancelled_at is null
       and s.start_date<=day and s.end_date>day) then 'Active'
     when exists(select from gym_private.memberships s where s.member_id=m.id and s.cancelled_at is null
       and s.start_date>day) then 'Scheduled'
     when exists(select from gym_private.memberships s where s.member_id=m.id and s.cancelled_at is null)
       then 'Expired' else 'No plan' end as status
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
       case when m.status='Active' then 'Active' else 'Inactive' end else m.status end)
     || case when actor is null then '{}'::jsonb else
        jsonb_build_object('id',m.id,'joined',m.joined_on,'phone',m.phone_e164,'email',m.email,'version',m.version)
        || case when target is null then '{}'::jsonb else jsonb_build_object(
          'birth',m.birth_date,'emergency',m.emergency_phone,'whatsapp',m.whatsapp,'sms',m.sms)
          || case when manage then jsonb_build_object('notes',m.notes,'trainer',m.trainer_grant_id)
             else '{}'::jsonb end end end order by m.joined_on desc,m.id)
    from portion m),'[]')) into result;
 return result;
end $$;
alter function public.gymos_directory(uuid,uuid,jsonb) owner to gymos_registry;
revoke all on function public.gymos_directory(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_directory(uuid,uuid,jsonb) to authenticated;
create function public.gymos_members_write(p_gym uuid,p_branch uuid,p_action text,p_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=gym_private.actor(p_gym,p_branch,'members.read');
 manage boolean:=gym_private.actor(p_gym,p_branch,'registry.manage') is not null;
 day date;
 entry jsonb;
 oldrow gym_private.members%rowtype;
 target uuid;
 request uuid:=gen_random_uuid();
 trainer uuid;
 joined date;
 born date;
 phone text;
 email_address text;
 wa boolean;
 sms_ok boolean;
begin
 if actor is null or p_action is null or p_action not in ('create','update','archive','restore','import','photo')
    or (p_action in ('archive','restore') and not manage)
    or (p_action='import' and gym_private.actor(p_gym,p_branch,'registry.csv') is null)
 then raise insufficient_privilege; end if;
 if p_data is null or jsonb_typeof(p_data)<>'array' or jsonb_array_length(p_data) not between 1 and 100
    or (p_action<>'import' and jsonb_array_length(p_data)<>1) or pg_column_size(p_data)>500000
 then raise check_violation; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_branch::text,4));
 select (now() at time zone timezone)::date into strict day from gym_private.gyms where id=p_gym;
 for entry in select value from jsonb_array_elements(p_data) loop
   if jsonb_typeof(entry)<>'object' or entry - array['id','version','name','phone','email','joined','birth','emergency',
       'notes','trainer','whatsapp','sms','ack'] <> '{}'::jsonb then raise check_violation; end if;
   if not manage and entry ?| array['trainer','notes'] then raise insufficient_privilege; end if;
   target:=null;
   if p_action not in ('create','import') then
     select * into oldrow from gym_private.members where gym_id=p_gym and branch_id=p_branch
       and id=(entry->>'id')::uuid for update;
     if not found then raise insufficient_privilege; end if;
     target:=oldrow.id;
     if oldrow.version is distinct from (entry->>'version')::int then raise serialization_failure; end if;
     if (oldrow.archived_at is not null)<>(p_action='restore') then raise check_violation; end if;
   elsif entry ?| array['id','version'] then raise check_violation;
   end if;
   if p_action in ('archive','restore') then
     update gym_private.members set archived_at=case when p_action='archive' then now() end
      where id=target;
   elsif p_action<>'photo' then
     phone:=btrim(entry->>'phone');
     email_address:=nullif(lower(btrim(entry->>'email')),'');
     joined:=(entry->>'joined')::date;
     born:=nullif(entry->>'birth','')::date;
     wa:=coalesce(entry->'whatsapp'='true'::jsonb,false);
     sms_ok:=coalesce(entry->'sms'='true'::jsonb,false);
     if phone is null or joined is null or joined>day or joined<date '1900-01-01' or not isfinite(joined)
       or jsonb_typeof(entry->'name') is distinct from 'string' or btrim(entry->>'name')=''
       or (entry->>'name') ~ '[[:cntrl:]]'
       or exists (select from jsonb_each(entry) kv where jsonb_typeof(kv.value) <>
         case when kv.key in ('sms','whatsapp','ack') then 'boolean'
              when kv.key='version' then 'number' else 'string' end)
       or not (entry->>'joined' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
       or (born is not null and not (entry->>'birth' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))
     then raise check_violation; end if;
     trainer:=nullif(entry->>'trainer','')::uuid;
     if trainer is not null and not exists(select from gym_private.trainers(p_gym,p_branch) t where t.id=trainer)
       then raise insufficient_privilege; end if;
     if (target is null or phone is distinct from oldrow.phone_e164 or email_address is distinct from oldrow.email)
       and (p_action='import' or entry->'ack' is distinct from 'true'::jsonb)
       and exists(select from gym_private.members m where m.gym_id=p_gym and m.branch_id=p_branch
         and m.id is distinct from target and (m.phone_e164=phone or m.email=email_address))
       then raise exception 'Duplicate contact' using errcode='P0401'; end if;
     if target is null then
       target:=gen_random_uuid();
       insert into gym_private.members(id,gym_id,branch_id,code,name,phone_e164,email,joined_on,birth_date,
         emergency_phone,notes,trainer_grant_id,whatsapp,sms,consent_at)
       values(target,p_gym,p_branch,'M-'||upper(left(replace(target::text,'-',''),12)),btrim(entry->>'name'),
         phone,email_address,joined,born,nullif(entry->>'emergency',''),nullif(entry->>'notes',''),trainer,
         wa,sms_ok,case when wa or sms_ok then now() end);
     else
       update gym_private.members set name=btrim(entry->>'name'),phone_e164=phone,email=email_address,
         joined_on=joined,birth_date=born,emergency_phone=nullif(entry->>'emergency',''),
         notes=case when manage then nullif(entry->>'notes','') else notes end,
         trainer_grant_id=case when manage then trainer else trainer_grant_id end,
         whatsapp=wa,sms=sms_ok,consent_at=case when wa or sms_ok then
           case when wa=whatsapp and sms_ok=sms and phone=phone_e164 then consent_at else now() end end
       where id=target;
     end if;
   end if;
   insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
   values(p_gym,p_branch,actor,'member.'||p_action,target,request);
 end loop;
 return target;
end $$;
alter function public.gymos_members_write(uuid,uuid,text,jsonb) owner to gymos_registry;
revoke all on function public.gymos_members_write(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.gymos_members_write(uuid,uuid,text,jsonb) to authenticated;
revoke create on schema public,gym_private from gymos_registry;
