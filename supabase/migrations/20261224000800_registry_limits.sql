-- Per-actor, per-branch rolling budget. Rows count only committed audit events.
create index audit_member_budget on gym_private.audit_logs(gym_id,branch_id,actor_id,created_at);
grant select(gym_id,branch_id,actor_id,created_at,action) on gym_private.audit_logs to gymos_registry;
create policy registry_own_events on gym_private.audit_logs for select to gymos_registry
  using (branch_id is not null and actor_id=gym_private.actor(gym_id,branch_id,'members.read'));

create function gym_private.registry_budget() returns trigger
language plpgsql set search_path='' as $$
declare cap integer;
begin
  if current_user<>'gymos_registry' then return new; end if;
  cap:=case new.action when 'member.import' then 300 when 'member.photo' then 20
        when 'member.export' then 100 else 60 end;
  perform pg_advisory_xact_lock(hashtextextended(new.actor_id::text, 5));
  if (select count(*) from gym_private.audit_logs
      where gym_id=new.gym_id and branch_id=new.branch_id and actor_id=new.actor_id
        and action=new.action and created_at>=statement_timestamp()-interval '1 minute')>=cap then
    raise exception 'Member operation rate limit' using errcode='P0429';
  end if;
  return new;
end $$;
revoke all on function gym_private.registry_budget() from public,anon,authenticated;
create trigger registry_budget before insert on gym_private.audit_logs
  for each row when (new.action like 'member.%') execute function gym_private.registry_budget();
