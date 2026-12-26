set timezone='Asia/Kolkata';
set search_path=gym_private,public;
create temporary table seed as select gen_random_uuid() g,gen_random_uuid() b,gen_random_uuid() u,gen_random_uuid() actor,gen_random_uuid() plan,n from generate_series(1,3) n;
insert into auth.users(id) select u from seed;
insert into profiles(id,display_name) select u,'Fixture owner' from seed;
insert into gyms(id,name) select g,'Pilot '||n from seed;
insert into branches(id,gym_id,code,name) select b,g,'MAIN','Main' from seed;
insert into gym_users(id,gym_id,profile_id,role) select actor,g,u,'owner' from seed;
insert into membership_plans(id,gym_id,branch_id,name,days,price_minor,currency) select plan,g,b,'Quarter',92,120000,'INR' from seed;
insert into members(gym_id,branch_id,code,name,joined_on)
 select g,b,'M-'||i,'Fixture Member '||i,current_date-90 from seed cross join generate_series(1,100) i;
insert into memberships(gym_id,branch_id,member_id,plan_id,label,days,price_minor,currency,start_date,end_date)
 select g,b,m.id,plan,'Quarter',92,120000,'INR',current_date-90,current_date+2 from seed join members m on m.gym_id=g;
insert into invoices(gym_id,branch_id,membership_id,number,amount_minor,currency,due_date,issued_on)
 select gym_id,branch_id,id,id::text,price_minor,currency,start_date,start_date from memberships;
insert into payments(gym_id,branch_id,invoice_id,currency,amount_minor,method,local_date,actor_id,request_id)
 select g,b,i.id,'INR',60000,'cash',due_date+gap,actor,gen_random_uuid() from seed join invoices i on i.gym_id=g
 join memberships t on t.id=i.membership_id join members m on m.id=t.member_id cross join unnest(array[0,30]) gap
 where gap=0 or split_part(m.code,'-',2)::integer%5<>0;
insert into attendance_records(gym_id,branch_id,member_id,membership_id,source,local_date,status)
 select t.gym_id,t.branch_id,m.id,t.id,'manual',current_date-i,
 case when (split_part(m.code,'-',2)::int+i)%5=0 then 'Absent' else 'Present' end
 from memberships t join members m on m.id=t.member_id cross join generate_series(1,90) i
 where extract(isodow from current_date-i)<>7;
analyze;
select count(*) visits from attendance_records;
select count(*) payments from payments;
select sum(pg_total_relation_size(oid)) as table_bytes from pg_class where relnamespace='gym_private'::regnamespace and relkind='r';
select g,b,u,m.id as mid from seed join members m on m.gym_id=g and m.code='M-1' where n=1 \gset
select format('set request.jwt.claim.sub=%L;set role authenticated;select public.gymos_qr(%L,%L,%L)->>''result'';',:'u',:'g',:'b','{"action":"checkin","code":"M-2","confirmed":"M-2"}') \g /tmp/race.sql
set request.jwt.claim.sub=:'u';
set role authenticated;
\timing on
select 'dashboard',public.gymos_analytics(:'g',:'b','{"action":"summary"}')->'total' from generate_series(1,1);
select 'search',public.gymos_directory(:'g',:'b','{"q":"Member 9"}')->'total';
select 'page 8',jsonb_array_length(public.gymos_directory(:'g',:'b','{"page":8}')->'items');
select 'mark',public.gymos_attendance(:'g',:'b',jsonb_build_object('action','mark','status','Present','items',jsonb_build_array(jsonb_build_object('id',:'mid','version',0)))) is not null;
select 'reminders',public.gymos_reminders(:'g',:'b','{"action":"run"}')->'result';
\timing off
reset role;
explain (costs off) select * from attendance_records where gym_id=:'g' and branch_id=:'b' and local_date=current_date;
explain (costs off) select id from members where gym_id=:'g' and branch_id=:'b' and strpos(lower(name),'member 9')>0;
