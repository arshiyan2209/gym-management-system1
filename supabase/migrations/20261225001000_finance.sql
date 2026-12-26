-- One invoice per paid contract. Existing imported invoices keep their identifiers.
alter table gym_private.invoices add column issued_on date;
update gym_private.invoices i set issued_on=(i.created_at at time zone g.timezone)::date
 from gym_private.gyms g where g.id=i.gym_id;
insert into gym_private.invoices(gym_id,branch_id,membership_id,number,amount_minor,currency,due_date,issued_on)
select t.gym_id,t.branch_id,t.id,'INV-'||t.id,t.price_minor,t.currency,t.start_date,(t.created_at at time zone g.timezone)::date
from gym_private.memberships t join gym_private.gyms g on g.id=t.gym_id
where t.price_minor>0 on conflict(gym_id,branch_id,membership_id) do nothing;
alter table gym_private.invoices alter issued_on set default current_date, alter issued_on set not null;
grant insert on gym_private.invoices to gymos_registry;
create policy issue on gym_private.invoices for insert to gymos_registry
 with check(gym_private.actor(gym_id,branch_id,'finance.collect') is not null);
create function gym_private.issue_bill() returns trigger language plpgsql set search_path='' as $$
begin
 insert into gym_private.invoices(gym_id,branch_id,membership_id,number,amount_minor,currency,due_date,issued_on)
 select new.gym_id,new.branch_id,new.id,'INV-'||new.id,new.price_minor,new.currency,new.start_date,
 (statement_timestamp() at time zone timezone)::date from gym_private.gyms where id=new.gym_id;
 if not found then raise insufficient_privilege; end if;
 return new;
end $$;
revoke all on function gym_private.issue_bill from public,anon,authenticated;
create trigger auto_bill after insert on gym_private.memberships for each row
 when (new.price_minor>0 and current_user='gymos_registry') execute function gym_private.issue_bill();

alter table gym_private.payments drop constraint payments_method_check,
 add check(method in ('cash','upi','bank','card','other')),
 add column reference text check(reference ~ '^[a-zA-Z0-9._/-]{1,48}$' and reference !~ '[0-9]{13,}'),
 add column receipt jsonb;
create table gym_private.adjustments(
 id uuid primary key default gen_random_uuid(),
 gym_id uuid not null, branch_id uuid not null, actor_id uuid not null, request_id uuid not null,
 kind text not null check(kind in ('expense','voidExpense','refund','reverse')),
 payment_id uuid, expense_id uuid,
 category text check(length(btrim(category)) between 1 and 60),
 reason text not null check(length(btrim(reason)) between 1 and 200),
 amount_minor bigint not null check(amount_minor>0), currency text not null, local_date date not null,
 created_at timestamptz not null default statement_timestamp(), updated_at timestamptz not null default statement_timestamp(),
 version integer not null default 1,
 unique(gym_id,branch_id,id),unique(gym_id,actor_id,request_id),
 foreign key(gym_id,branch_id) references gym_private.branches(gym_id,id),
 foreign key(gym_id,currency) references gym_private.gyms(id,currency),
 foreign key(gym_id,actor_id) references gym_private.gym_users(gym_id,id),
 foreign key(gym_id,branch_id,payment_id) references gym_private.payments(gym_id,branch_id,id),
 foreign key(gym_id,branch_id,expense_id) references gym_private.adjustments(gym_id,branch_id,id),
 check((kind in ('refund','reverse'))=(payment_id is not null)),
 check((kind='voidExpense')=(expense_id is not null)),
 check((kind in ('expense','voidExpense'))=(category is not null))
);
create unique index one_expense_void on gym_private.adjustments(expense_id);
create index payment_changes on gym_private.adjustments(payment_id);
create index adjustment_dates on gym_private.adjustments(gym_id,branch_id,local_date);
alter table gym_private.adjustments enable row level security;
alter table gym_private.adjustments force row level security;
grant select,insert on gym_private.adjustments to gymos_api;
create policy changes_read on gym_private.adjustments for select to gymos_api using(
 gym_private.actor(gym_id,branch_id,case when payment_id is null then 'registry.manage' else 'finance.read' end) is not null);
create policy changes_post on gym_private.adjustments for insert to gymos_api with check(
 actor_id=gym_private.actor(gym_id,branch_id,case when kind='expense' then 'registry.manage' else 'audit.read' end));
grant select(id,gym_id,name) on gym_private.branches to gymos_api;
create policy desk_branch on gym_private.branches for select to gymos_api using(
 gym_private.actor(gym_id,id,'finance.read') is not null);
grant select(name,address,currency,contact_phone) on gym_private.gyms to gymos_api;
create policy desk_gym on gym_private.gyms for select to gymos_api using(
 exists(select from gym_private.branches b where b.gym_id=gyms.id));
create policy finance_audit on gym_private.audit_logs for insert to gymos_api with check(
 action like 'finance.%' and actor_id=gym_private.actor(gym_id,branch_id,'finance.collect'));
create policy own_budget on gym_private.audit_logs for select to gymos_api using(
 action like 'finance.%' and actor_id=gym_private.actor(gym_id,branch_id,'finance.collect'));

grant usage,create on schema public to gymos_api;
create function public.gymos_finance(p_gym uuid,p_branch uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who uuid:=gym_private.actor(p_gym,p_branch,'finance.read');
 owner_ok boolean:=gym_private.actor(p_gym,p_branch,'audit.read') is not null;
 manager_ok boolean:=gym_private.actor(p_gym,p_branch,'registry.manage') is not null;
 op text:=p_data->>'action';
 target uuid:=(p_data->>'target')::uuid;
 req uuid:=(p_data->>'key')::uuid;
 amt bigint:=(p_data->>'amount')::bigint;
 memo text:=btrim(p_data->>'reason'); cat text:=btrim(p_data->>'category');
 ref text:=nullif(btrim(p_data->>'reference'),'');
 method_name text:=p_data->>'method';
 day date; cur text; info jsonb; bills jsonb; entries jsonb; changes jsonb;
 pay gym_private.payments; adj gym_private.adjustments; bill gym_private.invoices;
 result uuid:=gen_random_uuid(); used numeric; member uuid;
begin
 if who is null or op is null or op not in ('read','receipt','export','pay','expense','voidExpense','refund','reverse')
 or (op in ('refund','reverse','voidExpense','export') and not owner_ok)
 or (op='expense' and not manager_ok) then raise insufficient_privilege; end if;
 select (statement_timestamp() at time zone g.timezone)::date,g.currency,
 jsonb_build_object('gym',g.name,'branch',b.name,'address',g.address,'phone',g.contact_phone)
 into strict day,cur,info from gym_private.gyms g join gym_private.branches b on b.gym_id=g.id
 where g.id=p_gym and b.id=p_branch;
 if op<>'read' then
   perform pg_advisory_xact_lock(hashtextextended(who::text,62));
   if (select count(*) from gym_private.audit_logs where gym_id=p_gym and branch_id=p_branch
     and actor_id=who and action like 'finance.%' and created_at>=statement_timestamp()-interval '1 minute')>=60
   then raise exception 'Rate limit' using errcode='P0429'; end if;
 end if;
 if op in ('read','export') then
   -- One statement snapshot for balances, history and reports.
   select
    (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'number',i.number,'issued',i.issued_on,
      'version',i.version,'member',m.id,'code',m.code,'name',m.name,'plan',t.label,'due',i.due_date,
      'amount',i.amount_minor::text,'cancelled',t.cancelled_at is not null,'joining',coalesce(t.snapshot->>'joining','0'),
      'discount',coalesce(t.snapshot->>'discount','0')) order by i.due_date,i.id),'[]')
      from gym_private.invoices i join gym_private.memberships t on t.id=i.membership_id
      join gym_private.members m on m.id=t.member_id where i.gym_id=p_gym and i.branch_id=p_branch),
    (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'invoice',p.invoice_id,'amount',p.amount_minor::text,
      'method',p.method,'date',p.local_date,'reference',p.reference) order by p.created_at desc),'[]')
      from gym_private.payments p where p.gym_id=p_gym and p.branch_id=p_branch),
    (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'kind',a.kind,'amount',a.amount_minor::text,
      'payment',a.payment_id,'expense',a.expense_id,'date',a.local_date,'reason',case when manager_ok then a.reason end,
      'category',a.category) order by a.created_at desc),'[]')
      from gym_private.adjustments a where a.gym_id=p_gym and a.branch_id=p_branch)
   into bills,entries,changes;
   if op='export' then
    insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
    values(p_gym,p_branch,who,'finance.export',p_branch,result);
   end if;
   return jsonb_build_object('today',day,'currency',cur,'bills',bills,'payments',entries,'changes',changes);
 end if;
 if op='receipt' then
   select * into strict pay from gym_private.payments where gym_id=p_gym and branch_id=p_branch and id=target;
   select coalesce(sum(amount_minor),0),bool_or(kind='reverse')::text into used,memo
    from gym_private.adjustments where payment_id=target;
   insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
   values(p_gym,p_branch,who,'finance.receipt',target,result);
   return pay.receipt||jsonb_build_object('number','R-'||pay.id,'amount',pay.amount_minor::text,
     'currency',pay.currency,'date',pay.local_date,'method',pay.method,'reference',pay.reference,
     'reversed',coalesce(memo::boolean,false),'refunded',used::text);
 end if;
 if req is null or gym_private.actor(p_gym,p_branch,'finance.collect') is null then raise insufficient_privilege; end if;
 select * into pay from gym_private.payments where gym_id=p_gym and actor_id=who and request_id=req;
 if found then
   if op<>'pay' or pay.branch_id<>p_branch or pay.invoice_id is distinct from target or pay.method is distinct from method_name
     or pay.reference is distinct from ref or pay.amount_minor is distinct from amt then raise unique_violation; end if;
   return to_jsonb(pay.id);
 end if;
 select * into adj from gym_private.adjustments where gym_id=p_gym and actor_id=who and request_id=req;
 if found then
   if op<>adj.kind or adj.branch_id<>p_branch or adj.reason is distinct from memo
     or coalesce(adj.payment_id,adj.expense_id) is distinct from target
     or (op in ('expense','refund') and adj.amount_minor is distinct from amt)
     or (op='expense' and adj.category is distinct from cat) then raise unique_violation; end if;
   return to_jsonb(adj.id);
 end if;
 if op='pay' then
   select t.member_id into strict member from gym_private.invoices i join gym_private.memberships t on t.id=i.membership_id
    where i.id=target and i.gym_id=p_gym and i.branch_id=p_branch;
   perform pg_advisory_xact_lock(hashtextextended(member::text,17));
   select * into strict bill from gym_private.invoices where id=target for update;
   if bill.version is distinct from (p_data->>'version')::integer then raise check_violation; end if;
   select info||jsonb_build_object('name',m.name,'code',m.code,'plan',t.label,'start',t.start_date,
    'expiry',t.end_date,'invoice',bill.number,'total',bill.amount_minor::text,'joining',coalesce(t.snapshot->>'joining','0'),
    'discount',coalesce(t.snapshot->>'discount','0')) into strict info
    from gym_private.memberships t join gym_private.members m on m.id=t.member_id
    where t.id=bill.membership_id and t.cancelled_at is null;
   select coalesce(sum(p.amount_minor-coalesce((select sum(a.amount_minor) from gym_private.adjustments a
     where a.payment_id=p.id),0)),0) into used from gym_private.payments p where p.invoice_id=target;
   if amt+used>bill.amount_minor then raise check_violation; end if;
   insert into gym_private.payments(id,gym_id,branch_id,invoice_id,currency,amount_minor,method,reference,receipt,local_date,actor_id,request_id)
    values(result,p_gym,p_branch,target,cur,amt,method_name,ref,info,day,who,req);
   update gym_private.invoices set version=version+1 where id=target;
 else
   if op in ('reverse','refund') then
     select * into strict pay from gym_private.payments where gym_id=p_gym and branch_id=p_branch and id=target;
     update gym_private.invoices set version=version+1 where id=pay.invoice_id;
     select coalesce(sum(amount_minor),0) into used from gym_private.adjustments where payment_id=target;
     if op='reverse' then
       if used<>0 then raise check_violation; end if;
       amt:=pay.amount_minor;
     end if;
     if used+amt>pay.amount_minor then raise check_violation; end if;
     cat:=null;
   elsif op='voidExpense' then
     select category,amount_minor into strict cat,amt from gym_private.adjustments
     where id=target and kind='expense' and gym_id=p_gym and branch_id=p_branch;
   elsif target is not null then raise check_violation;
   end if;
   insert into gym_private.adjustments(id,gym_id,branch_id,actor_id,request_id,kind,payment_id,expense_id,
     category,reason,amount_minor,currency,local_date)
   values(result,p_gym,p_branch,who,req,op,case when op in ('reverse','refund') then target end,
     case when op='voidExpense' then target end,cat,memo,amt,cur,day);
 end if;
 insert into gym_private.audit_logs(gym_id,branch_id,actor_id,action,target_id,request_id)
 values(p_gym,p_branch,who,'finance.'||op,result,req);
 return to_jsonb(result);
end $$;
alter function public.gymos_finance(uuid,uuid,jsonb) owner to gymos_api;
revoke all on function public.gymos_finance(uuid,uuid,jsonb) from public,anon;
grant execute on function public.gymos_finance(uuid,uuid,jsonb) to authenticated;
revoke create on schema public from gymos_api;
