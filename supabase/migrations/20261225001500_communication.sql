create table gym_private.message_templates(
 id uuid primary key default gen_random_uuid(),gym_id uuid not null references gym_private.gyms(id),
 version integer not null default 1,created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(),kind text not null check(kind in ('welcome','payment','due','overdue','renew','expired','inactive','thaw')),
 body text not null check(length(btrim(body)) between 1 and 1000),unique(gym_id,kind)
);
create table gym_private.communications(
 id uuid primary key default gen_random_uuid(),gym_id uuid not null references gym_private.gyms(id),
 version integer not null default 1,created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(),branch_id uuid not null,member_id uuid not null,
 foreign key(gym_id,branch_id,member_id) references gym_private.members(gym_id,branch_id,id),
 actor_id uuid not null, foreign key(gym_id,actor_id) references gym_private.gym_users(gym_id,id),
 reminder_id uuid, payment_id uuid, kind text not null,
 foreign key(gym_id,branch_id,reminder_id) references gym_private.reminders(gym_id,branch_id,id),
 foreign key(gym_id,branch_id,payment_id) references gym_private.payments(gym_id,branch_id,id),
 check(num_nonnulls(reminder_id,payment_id)<=1),
 context_hash text not null,body_hash text not null,consent_at timestamptz not null,
 state text not null check(state in ('draft','approved','opened','sent','cancelled')),
 reserved_at timestamptz,opened_at timestamptz,sent_at timestamptz,
 history jsonb not null default '[]'
);
create table gym_private.consent_events(
 id uuid primary key default gen_random_uuid(),gym_id uuid not null references gym_private.gyms(id),
 version integer not null default 1,created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(),branch_id uuid not null,member_id uuid not null,
 foreign key(gym_id,branch_id,member_id) references gym_private.members(gym_id,branch_id,id),actor_id uuid not null,foreign key(gym_id,actor_id) references gym_private.gym_users(gym_id,id),
 whatsapp boolean not null,sms boolean not null
);
create index consent_member on gym_private.consent_events(member_id,created_at desc);
create index communication_activity on gym_private.communications(gym_id,branch_id,updated_at desc);
create index communication_repeat on gym_private.communications(member_id,kind,reserved_at desc);
create unique index communication_open on gym_private.communications(member_id,kind,(coalesce(reminder_id,payment_id,member_id)))
 where state in ('draft','approved','opened');
alter table gym_private.message_templates enable row level security;
alter table gym_private.message_templates force row level security;
create trigger stamp before insert or update on gym_private.message_templates for each row execute function gym_private.stamp();
grant select,insert,update on gym_private.message_templates to gymos_retention;
create policy message_scope on gym_private.message_templates to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid);
alter table gym_private.communications enable row level security;
alter table gym_private.communications force row level security;
create trigger stamp before insert or update on gym_private.communications for each row execute function gym_private.stamp();
grant select,insert,update on gym_private.communications to gymos_retention;
create policy message_scope on gym_private.communications to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);
alter table gym_private.consent_events enable row level security;
alter table gym_private.consent_events force row level security;
create trigger stamp before insert or update on gym_private.consent_events for each row execute function gym_private.stamp();
grant select on gym_private.consent_events to gymos_retention;
create policy message_scope on gym_private.consent_events to gymos_retention using(
 gym_id=nullif(current_setting('gymos.reminder_gym',true),'')::uuid and branch_id=nullif(current_setting('gymos.reminder_branch',true),'')::uuid);
grant select(name) on gym_private.gyms to gymos_retention;
grant insert on gym_private.consent_events to gymos_registry;
create policy consent_post on gym_private.consent_events for insert to gymos_registry
 with check(actor_id=gym_private.actor(gym_id,branch_id,'members.read'));
create function gym_private.track_consent() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user='gymos_registry' and (tg_op='INSERT' or
  (old.whatsapp,old.sms,old.phone_e164) is distinct from (new.whatsapp,new.sms,new.phone_e164)) then
  insert into gym_private.consent_events(gym_id,branch_id,member_id,actor_id,whatsapp,sms)
  values(new.gym_id,new.branch_id,new.id,gym_private.actor(new.gym_id,new.branch_id,'members.read'),new.whatsapp,new.sms);
 end if;
 return new;
end $$;
revoke all on function gym_private.track_consent from public,anon,authenticated;
create trigger consent_changed after insert or update of whatsapp,sms,phone_e164 on gym_private.members
 for each row execute function gym_private.track_consent();

grant create on schema public to gymos_retention;
create function public.gymos_messages(p_gym uuid,p_branch uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 g uuid:=p_gym; b uuid:=p_branch; who uuid:=gym_private.actor(g,b,'audit.read');
 op text:=p_data->>'action'; k text:=p_data->>'kind'; msg text:=p_data->>'body';
 source_type text:=p_data->>'source'; target uuid:=(p_data->>'target')::uuid;
 cid uuid:=(p_data->>'id')::uuid; mid uuid; rid uuid; pid uuid;
 rec gym_private.communications; person gym_private.members; task gym_private.reminders;
 z text; gym_name text; details jsonb; fact text; digest text; value_minor bigint; currency_code text;
 next_state text; evt jsonb; output jsonb:='{}';
begin
 if who is null or op is null or op not in ('read','template','preview','draft','approve','launch','opened','sent','cancel') then raise insufficient_privilege; end if;
 perform set_config('gymos.reminder_gym',g::text,true);
 perform set_config('gymos.reminder_branch',b::text,true);
 select timezone,name into strict z,gym_name from gym_private.gyms where id=g;
 if op='read' then
   return jsonb_build_object('templates',coalesce((select jsonb_object_agg(kind,body) from gym_private.message_templates where gym_id=g),'{}'),
    'items',coalesce((select jsonb_agg(to_jsonb(x)) from (select c.id,c.version,c.kind,c.state,c.member_id,p.code,
      c.reminder_id,c.payment_id,c.updated_at,c.history from gym_private.communications c join gym_private.members p on p.id=c.member_id
      where c.gym_id=g and c.branch_id=b and (c.state in ('draft','approved','opened') or c.id in (select id from gym_private.communications where state in ('sent','cancelled') order by updated_at desc limit 100)) order by c.updated_at desc) x),'[]'));
 end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,91));
 if (select count(*) from gym_private.audit_logs where gym_id=g and branch_id=b and actor_id=who
   and action like 'reminder.message.%' and created_at>statement_timestamp()-interval '1 minute')>=90 then
   raise exception 'Rate limit' using errcode='P0429'; end if;
 if op='template' then
   if msg is null or msg !~ '[^[:space:]]' or regexp_replace(msg,
     case when k in ('due','overdue') then '\{(member|gym|amount|dueDate)\}'
          when k='payment' then '\{(member|gym|amount|paymentDate)\}'
          when k in ('renew','expired') then '\{(member|gym|expiry)\}'
          when k='thaw' then '\{(member|gym|resumeDate)\}' else '\{(member|gym)\}' end,'','g') ~ '[{}]' then raise check_violation; end if;
   insert into gym_private.message_templates(gym_id,kind,body) values(g,k,msg)
    on conflict(gym_id,kind) do update set body=excluded.body returning id into cid;
 else
   if op not in ('preview','draft') then
     select * into strict rec from gym_private.communications where id=cid for update;
     if rec.version is distinct from (p_data->>'version')::int then raise check_violation; end if;
     mid:=rec.member_id; rid:=rec.reminder_id; pid:=rec.payment_id;
     k:=rec.kind;
   elsif source_type='member' then mid:=target;
   elsif source_type='reminder' then
     select member_id into strict mid from gym_private.reminders where id=target;
     rid:=target;
   elsif source_type='payment' then
     select t.member_id into strict mid from gym_private.payments p join gym_private.invoices i on i.id=p.invoice_id
      join gym_private.memberships t on t.id=i.membership_id where p.id=target;
     pid:=target;
   else raise check_violation; end if;
   if mid is null then raise check_violation; end if;
   perform pg_advisory_xact_lock(hashtextextended(mid::text,17));
   if op='cancel' then
     if rec.state not in ('draft','approved','opened') then raise check_violation; end if;
     next_state:='cancelled';
   elsif op='opened' then
     if rec.state<>'approved' or rec.reserved_at is null or rec.reserved_at<statement_timestamp()-interval '2 minutes' then raise check_violation; end if;
     next_state:='opened';
   else
     select * into strict person from gym_private.members where id=mid;
     if person.archived_at is not null or not person.whatsapp or person.consent_at is null
       or person.phone_e164 is null or person.phone_e164 !~ '^[+][1-9][0-9]{7,14}$' then
       return jsonb_build_object('error','consent'); end if;
     details:=jsonb_build_object('member',person.name,'gym',gym_name);
     if rid is not null then
       perform gym_private.reconcile(g,b,mid,(statement_timestamp() at time zone z)::date,z,false);
       select * into strict task from gym_private.reminders where id=rid;
       if task.state<>'approved' or not exists(select from gym_private.notification_outbox o
         where o.reminder_id=rid and o.channel='whatsapp' and o.state='ready' and o.consent_at=person.consent_at)
         then return jsonb_build_object('error','stale'); end if;
       k:=case when task.kind in ('absence3','absence7') then 'inactive' else task.kind end;
       if k in ('due','overdue') then
         value_minor:=(task.detail->>'balance')::bigint;currency_code:=task.detail->>'currency';
         details:=details||jsonb_build_object('dueDate',task.detail->>'date');
       elsif k in ('expired','renew') then details:=details||jsonb_build_object('expiry',task.detail->>'date');
       elsif k='thaw' then details:=details||jsonb_build_object('resumeDate',task.detail->>'date'); end if;
     elsif pid is not null then
       k:='payment';
       select p.amount_minor,p.currency,details||jsonb_build_object('paymentDate',p.local_date)
       into value_minor,currency_code,details from gym_private.payments p where p.id=pid
       and not exists(select from gym_private.adjustments a where a.payment_id=p.id);
       if not found then return jsonb_build_object('error','stale'); end if;
     else k:='welcome'; end if;
     if value_minor is not null then details:=details||jsonb_build_object('amount',
       currency_code||' '||(value_minor/100)::text||'.'||lpad((value_minor%100)::text,2,'0')); end if;
     fact:=encode(sha256(convert_to(jsonb_build_array(mid,k,rid,pid,details,person.phone_e164,person.consent_at,task.version)::text,'UTF8')),'hex');
     if op='preview' then
       return jsonb_build_object('kind',k,'vars',details,'phone',person.phone_e164,'context',fact,
        'template',(select body from gym_private.message_templates where gym_id=g and kind=k));
     end if;
     if fact is distinct from coalesce(rec.context_hash,p_data->>'context') then return jsonb_build_object('error','stale'); end if;
     if op in ('draft','approve','launch') then
       if msg is null or length(msg) not between 1 and 1500 or msg !~ '[^[:space:]]' then raise check_violation; end if;
       digest:=encode(sha256(convert_to(msg,'UTF8')),'hex');
       if op<>'draft' and digest is distinct from rec.body_hash then raise check_violation; end if;
     end if;
     if op='draft' then
       if exists(select from gym_private.communications where member_id=mid and kind=k
         and coalesce(reminder_id,payment_id,member_id)=target and state in ('draft','approved','opened')) then
         return jsonb_build_object('error','pending'); end if;
       insert into gym_private.communications(gym_id,branch_id,member_id,actor_id,reminder_id,payment_id,kind,
         context_hash,body_hash,consent_at,state) values(g,b,mid,who,rid,pid,k,fact,digest,person.consent_at,'draft') returning * into rec;
       cid:=rec.id;next_state:='draft';
     elsif op='approve' and rec.state='draft' then next_state:='approved';
     elsif op='launch' and rec.state='approved' then
       if (select count(*) from gym_private.communications c where c.member_id=mid and c.reminder_id is not null and c.reserved_at>statement_timestamp()-interval '24 hours')>=3 and rid is not null
       or exists(select from gym_private.communications c where c.member_id=mid and c.kind=k
         and (pid is null or c.payment_id=pid) and c.reserved_at>statement_timestamp()-interval '24 hours') then
         return jsonb_build_object('error','cooldown'); end if;
       next_state:='approved';
       output:=jsonb_build_object('phone',person.phone_e164);
     elsif op='sent' and rec.state='opened' then
       if rid is not null then
         if public.gymos_reminders(g,b,jsonb_build_object('action','contacted','id',rid,'version',task.version))->>'result'<>'ok'
           then raise check_violation; end if;
       end if;
       next_state:='sent';
     else raise check_violation; end if;
   end if;
   evt:=jsonb_build_object('state',case when op='launch' then 'reserved' else next_state end,'at',statement_timestamp(),'actor',who);
   update gym_private.communications set state=next_state,history=history||jsonb_build_array(evt),
    reserved_at=case when op='launch' then statement_timestamp() else reserved_at end,
    opened_at=case when op='opened' then statement_timestamp() else opened_at end,
    sent_at=case when op='sent' then statement_timestamp() else sent_at end
    where id=cid returning * into strict rec;
   output:=output||jsonb_build_object('id',cid,'version',rec.version,'state',rec.state);
 end if;
 insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
 values(g,b,who,'reminder.message.'||op,cid,gen_random_uuid());
 return output;
end $$;
alter function public.gymos_messages(uuid,uuid,jsonb) owner to gymos_retention;
revoke all on function public.gymos_messages(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_messages(uuid,uuid,jsonb) to authenticated;
revoke create on schema public from gymos_retention;
