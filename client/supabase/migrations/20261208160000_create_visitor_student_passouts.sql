-- Student Gate Passouts & Authorized Pickups schema

create table if not exists public.visitor_student_passouts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  passout_code text not null check (length(btrim(passout_code)) > 0),
  student_id uuid references public.students (id) on delete set null,
  student_name text not null check (length(btrim(student_name)) > 0),
  admission_number text not null default '',
  passout_type text not null default 'EARLY_PICKUP' check (passout_type in ('EARLY_PICKUP', 'MEDICAL', 'WEEKEND_EXEAT', 'OFFICIAL_TRIP', 'OTHER')),
  reason text not null check (length(btrim(reason)) > 0),
  collector_name text not null check (length(btrim(collector_name)) > 0),
  collector_id_number text not null default '',
  collector_phone text not null default '',
  relationship text not null default 'Parent / Guardian',
  approved_by_name text not null default 'Deputy Principal',
  gate_name text not null default 'Main Gate',
  status text not null default 'PENDING_PICKUP' check (status in ('PENDING_PICKUP', 'RELEASED', 'RETURNED', 'CANCELLED')),
  released_at timestamptz,
  expected_return_at timestamptz,
  returned_at timestamptz,
  watchlist_flagged boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_visitor_passouts_tenant_status
  on public.visitor_student_passouts (tenant_id, status, created_at desc);

alter table public.visitor_student_passouts enable row level security;

drop policy if exists visitor_student_passouts_tenant_all on public.visitor_student_passouts;
create policy visitor_student_passouts_tenant_all on public.visitor_student_passouts
  for all to authenticated
  using (
    tenant_id = (select tenant_id from public.profiles where id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_platform_admin = true)
  )
  with check (
    tenant_id = (select tenant_id from public.profiles where id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_platform_admin = true)
  );

grant select, insert, update, delete on public.visitor_student_passouts to authenticated, service_role;

notify pgrst, 'reload schema';
