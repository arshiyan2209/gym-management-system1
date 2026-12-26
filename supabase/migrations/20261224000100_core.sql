-- Supabase provides auth.users, auth.uid(), anon and authenticated.
create schema gym_private;
revoke all on schema gym_private from public, anon, authenticated;
create role gymos_acl nologin noinherit nobypassrls;
create role gymos_api nologin noinherit nobypassrls;
grant gymos_acl, gymos_api to postgres;
grant usage on schema gym_private, auth to gymos_acl, gymos_api;
grant execute on function auth.uid() to gymos_acl, gymos_api;

create function gym_private.stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.version := old.version + 1;
  else
    new.created_at := statement_timestamp();
    new.version := 1;
  end if;
  new.updated_at := statement_timestamp();
  return new;
end $$;



create table gym_private.profiles (
  id uuid primary key references auth.users(id),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  archived_at timestamptz
);
alter table gym_private.profiles enable row level security;
alter table gym_private.profiles force row level security;
create trigger stamp before insert or update on gym_private.profiles
  for each row execute function gym_private.stamp();

create table gym_private.gyms (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  name text not null check (length(btrim(name)) between 1 and 120),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'Asia/Kolkata',
  suspended_at timestamptz,
  archived_at timestamptz,
  unique (id, currency)
);
alter table gym_private.gyms enable row level security;
alter table gym_private.gyms force row level security;
create trigger stamp before insert or update on gym_private.gyms
  for each row execute function gym_private.stamp();

create function gym_private.check_zone() returns trigger language plpgsql set search_path='' as $$
begin
  if not exists (select from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone' using errcode='23514';
  end if;
  return new;
end $$;
create trigger validate_zone before insert or update on gym_private.gyms
  for each row execute function gym_private.check_zone();

create table gym_private.branches (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  name text not null check (length(btrim(name)) between 1 and 120),
  code text not null check (length(code) between 1 and 32),
  archived_at timestamptz,
  unique (gym_id, code)
);
alter table gym_private.branches enable row level security;
alter table gym_private.branches force row level security;
create trigger stamp before insert or update on gym_private.branches
  for each row execute function gym_private.stamp();

create table gym_private.gym_users (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  profile_id uuid not null references gym_private.profiles(id),
  role text not null check (role in ('owner','manager','receptionist','trainer','authorized')),
  archived_at timestamptz,
  unique (gym_id, profile_id)
);
alter table gym_private.gym_users enable row level security;
alter table gym_private.gym_users force row level security;
create trigger stamp before insert or update on gym_private.gym_users
  for each row execute function gym_private.stamp();
create index gym_users_identity on gym_private.gym_users(profile_id,gym_id);

create table gym_private.branch_grants (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  gym_user_id uuid not null,
  archived_at timestamptz,
  foreign key (gym_id,gym_user_id) references gym_private.gym_users(gym_id,id),
  unique (gym_id,gym_user_id,branch_id)
);
alter table gym_private.branch_grants enable row level security;
alter table gym_private.branch_grants force row level security;
create trigger stamp before insert or update on gym_private.branch_grants
  for each row execute function gym_private.stamp();

create table gym_private.role_permissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  role text not null check (role in ('owner','manager','receptionist','trainer','authorized')),
  permission text not null,
  unique (role,permission)
);
alter table gym_private.role_permissions enable row level security;
alter table gym_private.role_permissions force row level security;
create trigger stamp before insert or update on gym_private.role_permissions
  for each row execute function gym_private.stamp();

insert into gym_private.role_permissions(role,permission)
select r, p from unnest(array['owner','manager','receptionist']) r
cross join unnest(array['members.read','plans.read','attendance.read','finance.read','finance.collect']) p;
insert into gym_private.role_permissions(role,permission) values ('owner','audit.read');

create table gym_private.members (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  name text not null check (length(btrim(name)) between 1 and 120),
  code text not null check (length(code) between 1 and 32),
  phone_e164 text check (phone_e164 ~ '^[+][1-9][0-9]{6,14}$'),
  consent_at timestamptz check (consent_at is null or phone_e164 is not null),
  archived_at timestamptz,
  unique (gym_id,branch_id,code)
);
alter table gym_private.members enable row level security;
alter table gym_private.members force row level security;
create trigger stamp before insert or update on gym_private.members
  for each row execute function gym_private.stamp();
create index members_search on gym_private.members(gym_id,branch_id,lower(name) text_pattern_ops);
create index members_phone on gym_private.members(gym_id,branch_id,phone_e164);

create table gym_private.membership_plans (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  name text not null check (length(btrim(name)) between 1 and 120),
  price_minor bigint not null check (price_minor > 0),
  days integer not null check (days between 1 and 36500),
  currency text not null,
  foreign key (gym_id,currency) references gym_private.gyms(id,currency),
  archived_at timestamptz
);
alter table gym_private.membership_plans enable row level security;
alter table gym_private.membership_plans force row level security;
create trigger stamp before insert or update on gym_private.membership_plans
  for each row execute function gym_private.stamp();
create unique index active_plan on gym_private.membership_plans(gym_id,branch_id,lower(name)) where archived_at is null;

create table gym_private.memberships (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  member_id uuid not null,
  foreign key (gym_id,branch_id,member_id) references gym_private.members(gym_id,branch_id,id),
  plan_id uuid not null,
  foreign key (gym_id,branch_id,plan_id) references gym_private.membership_plans(gym_id,branch_id,id),
  label text not null,
  price_minor bigint not null check (price_minor > 0),
  days integer not null check (days between 1 and 36500),
  currency text not null,
  foreign key (gym_id,currency) references gym_private.gyms(id,currency),
  start_date date not null,
  end_date date not null check (end_date = start_date + days and isfinite(end_date)),
  cancelled_at timestamptz,
  unique (gym_id,branch_id,member_id,id),
  unique (gym_id,branch_id,id,price_minor)
);
alter table gym_private.memberships enable row level security;
alter table gym_private.memberships force row level security;
create trigger stamp before insert or update on gym_private.memberships
  for each row execute function gym_private.stamp();
create index term_expiry on gym_private.memberships(gym_id,branch_id,end_date);
create index term_plan on gym_private.memberships(gym_id,branch_id,plan_id);

create table gym_private.invoices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  membership_id uuid not null,
  number text not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null,
  foreign key (gym_id,currency) references gym_private.gyms(id,currency),
  due_date date not null,
  foreign key (gym_id,branch_id,membership_id,amount_minor)
    references gym_private.memberships(gym_id,branch_id,id,price_minor),
  unique (gym_id,number),
  unique (gym_id,branch_id,membership_id)
);
alter table gym_private.invoices enable row level security;
alter table gym_private.invoices force row level security;
create trigger stamp before insert or update on gym_private.invoices
  for each row execute function gym_private.stamp();
create index invoice_due on gym_private.invoices(gym_id,branch_id,due_date);

create table gym_private.payments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  invoice_id uuid not null,
  foreign key (gym_id,branch_id,invoice_id) references gym_private.invoices(gym_id,branch_id,id),
  currency text not null,
  foreign key (gym_id,currency) references gym_private.gyms(id,currency),
  amount_minor bigint not null check (amount_minor > 0),
  method text not null check (method in ('cash','upi','bank')),
  local_date date not null,
  actor_id uuid not null,
  foreign key (gym_id,actor_id) references gym_private.gym_users(gym_id,id),
  request_id uuid not null,
  unique (gym_id,actor_id,request_id)
);
alter table gym_private.payments enable row level security;
alter table gym_private.payments force row level security;
create trigger stamp before insert or update on gym_private.payments
  for each row execute function gym_private.stamp();
create index payment_invoice on gym_private.payments(gym_id,branch_id,invoice_id);
create index payment_day on gym_private.payments(gym_id,branch_id,local_date);

create table gym_private.attendance_records (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  member_id uuid not null,
  membership_id uuid not null,
  foreign key (gym_id,branch_id,member_id,membership_id)
    references gym_private.memberships(gym_id,branch_id,member_id,id),
  local_date date not null,
  source text not null check (source in ('manual','qr')),
  voided_at timestamptz
);
alter table gym_private.attendance_records enable row level security;
alter table gym_private.attendance_records force row level security;
create trigger stamp before insert or update on gym_private.attendance_records
  for each row execute function gym_private.stamp();
create unique index one_visit on gym_private.attendance_records(gym_id,branch_id,member_id,local_date) where voided_at is null;
create index attendance_day on gym_private.attendance_records(gym_id,branch_id,local_date);

create table gym_private.gym_schedules (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  iso_weekday smallint not null check (iso_weekday between 1 and 7),
  opens_at time not null,
  closes_at time not null check (closes_at > opens_at),
  unique (gym_id,branch_id,iso_weekday,opens_at)
);
alter table gym_private.gym_schedules enable row level security;
alter table gym_private.gym_schedules force row level security;
create trigger stamp before insert or update on gym_private.gym_schedules
  for each row execute function gym_private.stamp();

create table gym_private.holidays (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid not null,
  foreign key (gym_id, branch_id) references gym_private.branches(gym_id, id),
  unique (gym_id, branch_id, id),
  name text not null check (length(btrim(name)) between 1 and 120),
  local_date date not null,
  unique (gym_id,branch_id,local_date)
);
alter table gym_private.holidays enable row level security;
alter table gym_private.holidays force row level security;
create trigger stamp before insert or update on gym_private.holidays
  for each row execute function gym_private.stamp();

create table gym_private.audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  version integer not null default 1 check (version > 0),
  gym_id uuid not null references gym_private.gyms(id),
  unique (gym_id, id),
  branch_id uuid,
  foreign key (gym_id,branch_id) references gym_private.branches(gym_id,id),
  actor_id uuid not null,
  foreign key (gym_id,actor_id) references gym_private.gym_users(gym_id,id),
  action text not null,
  target_id uuid not null,
  request_id uuid not null
);
alter table gym_private.audit_logs enable row level security;
alter table gym_private.audit_logs force row level security;
create trigger stamp before insert or update on gym_private.audit_logs
  for each row execute function gym_private.stamp();
create index audit_history on gym_private.audit_logs(gym_id,branch_id,created_at);
create index audit_actor on gym_private.audit_logs(gym_id,actor_id);

revoke all on all tables in schema gym_private from public,anon,authenticated;
revoke execute on all functions in schema gym_private from public,anon,authenticated;
