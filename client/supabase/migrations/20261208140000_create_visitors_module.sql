-- Visitors Management & Gate Safeguarding Module Schema

create table if not exists public.visitor_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  is_enabled boolean not null default true,
  require_id_verification boolean not null default true,
  require_host_approval boolean not null default false,
  overstay_threshold_minutes integer not null default 120 check (overstay_threshold_minutes >= 15 and overstay_threshold_minutes <= 720),
  badge_prefix text not null default 'VIS-' check (length(btrim(badge_prefix)) > 0),
  gate_names jsonb not null default '["Main Gate", "Administration Reception", "Boarding Gate"]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.visitor_preregistrations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  full_name text not null check (length(btrim(full_name)) > 0),
  phone text not null default '',
  id_number text,
  category text not null default 'PARENT' check (category in ('PARENT', 'CONTRACTOR', 'OFFICIAL', 'PROSPECTIVE', 'DELIVERY', 'GUEST')),
  company text,
  host_staff_id uuid references public.profiles (id) on delete set null,
  host_name text not null default '',
  student_id uuid references public.students (id) on delete set null,
  student_name text,
  purpose text not null check (length(btrim(purpose)) > 0),
  expected_date date not null default current_date,
  expected_time text not null default '09:00',
  gate_name text not null default 'Main Gate',
  status text not null default 'SCHEDULED' check (status in ('SCHEDULED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_visitor_preregs_tenant_date
  on public.visitor_preregistrations (tenant_id, expected_date, status);

create table if not exists public.visitor_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  preregistration_id uuid references public.visitor_preregistrations (id) on delete set null,
  badge_number text not null check (length(btrim(badge_number)) > 0),
  full_name text not null check (length(btrim(full_name)) > 0),
  phone text not null default '',
  id_number text not null default '',
  category text not null default 'GUEST' check (category in ('PARENT', 'CONTRACTOR', 'OFFICIAL', 'PROSPECTIVE', 'DELIVERY', 'GUEST')),
  company text,
  vehicle_reg text,
  host_staff_id uuid references public.profiles (id) on delete set null,
  host_name text not null default '',
  student_id uuid references public.students (id) on delete set null,
  student_name text,
  purpose text not null check (length(btrim(purpose)) > 0),
  gate_name text not null default 'Main Gate',
  check_in_at timestamptz not null default now(),
  check_out_at timestamptz,
  expected_duration_minutes integer not null default 60 check (expected_duration_minutes >= 5 and expected_duration_minutes <= 720),
  status text not null default 'CHECKED_IN' check (status in ('CHECKED_IN', 'CHECKED_OUT', 'FLAGGED')),
  watchlist_flagged boolean not null default false,
  notes text,
  recorded_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_visitor_logs_tenant_checkin
  on public.visitor_logs (tenant_id, status, check_in_at desc);

create table if not exists public.visitor_watchlist (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  full_name text not null check (length(btrim(full_name)) > 0),
  id_number text,
  phone text,
  alert_level text not null default 'ESCORT_REQUIRED' check (alert_level in ('ESCORT_REQUIRED', 'RESTRICTED', 'BANNED')),
  reason text not null check (length(btrim(reason)) > 0),
  instructions text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_visitor_watchlist_tenant
  on public.visitor_watchlist (tenant_id, is_active, alert_level);

do $$
declare
  tbl text;
  tbls text[] := array[
    'visitor_settings',
    'visitor_preregistrations',
    'visitor_logs',
    'visitor_watchlist'
  ];
begin
  foreach tbl in array tbls loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists %I_tenant_all on public.%I;', tbl, tbl);
    execute format(
      'create policy %I_tenant_all on public.%I for all to authenticated using (tenant_id = (select tenant_id from public.profiles where id = auth.uid()) or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_platform_admin = true)) with check (tenant_id = (select tenant_id from public.profiles where id = auth.uid()) or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_platform_admin = true));',
      tbl, tbl
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role;', tbl);
  end loop;
end;
$$;

-- Grant visitors module to system administrator roles
update public.roles
set permissions = permissions || '["visitors"]'::jsonb
where name in ('School Administrator', 'School Administrator / Principal')
  and is_system = true
  and not (permissions ? 'visitors');

notify pgrst, 'reload schema';
