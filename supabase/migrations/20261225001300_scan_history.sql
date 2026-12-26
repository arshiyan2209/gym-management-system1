grant usage,create on schema public to gymos_api;
create index recent_scans on gym_private.audit_logs(gym_id,branch_id,created_at desc)
 where action like 'qr.%';
create function public.gymos_scan_history(p_gym uuid,p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if gym_private.actor(p_gym,p_branch,'audit.read') is null then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'at',x.created_at,'actor',x.actor_id,
  'event',x.action,'code',m.code) order by x.created_at desc,x.id),'[]')
 from (select id,created_at,actor_id,action,target_id from gym_private.audit_logs
   where gym_id=p_gym and branch_id=p_branch and action like 'qr.%' order by created_at desc,id limit 50) x
 left join gym_private.members m on m.gym_id=p_gym and m.branch_id=p_branch and m.id=x.target_id);
end $$;
alter function public.gymos_scan_history(uuid,uuid) owner to gymos_api;
revoke all on function public.gymos_scan_history(uuid,uuid) from public,anon;
grant execute on function public.gymos_scan_history(uuid,uuid) to authenticated;
revoke create on schema public from gymos_api;
