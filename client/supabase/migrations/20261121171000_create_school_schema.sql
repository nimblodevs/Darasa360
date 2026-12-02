do $$
begin
  create type public.tenant_status as enum ('ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.scope_level as enum ('TENANT', 'BRANCH');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.grading_type as enum ('PERCENTAGE', 'GPA', 'RUBRIC');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.student_status as enum ('APPLICANT', 'ACTIVE', 'TRANSFERRED', 'GRADUATED', 'WITHDRAWN');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.invoice_status as enum ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID');
exception
  when duplicate_object then null;
end;
$$;

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  domain text unique,
  status public.tenant_status not null default 'ACTIVE',
  school_type text not null default 'STANDALONE'
    check (school_type in ('STANDALONE', 'MULTI_BRANCH')),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  code text not null,
  timezone text not null default 'Africa/Nairobi',
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  address jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code),
  unique (tenant_id, id)
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  scope_level public.scope_level not null default 'BRANCH',
  permissions jsonb not null default '[]'::jsonb
    check (jsonb_typeof(permissions) = 'array'),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (tenant_id, name),
  unique (tenant_id, id)
);

create table if not exists public.curricula (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  code text not null,
  grading_type public.grading_type not null default 'PERCENTAGE',
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, code),
  unique (tenant_id, id)
);

create table if not exists public.branch_curricula (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  curriculum_id uuid not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, branch_id, curriculum_id),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  foreign key (tenant_id, curriculum_id)
    references public.curricula (tenant_id, id) on delete cascade
);

create table if not exists public.grading_scales (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  curriculum_id uuid not null,
  name text not null,
  is_default boolean not null default false,
  foreign key (tenant_id, curriculum_id)
    references public.curricula (tenant_id, id) on delete cascade,
  unique (tenant_id, id)
);

create table if not exists public.grade_boundaries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  grading_scale_id uuid not null,
  symbol text not null,
  label text not null,
  min_score numeric(7, 3),
  max_score numeric(7, 3),
  gpa_points numeric(5, 3),
  sort_order integer not null default 0,
  check (min_score is null or max_score is null or min_score <= max_score),
  foreign key (tenant_id, grading_scale_id)
    references public.grading_scales (tenant_id, id) on delete cascade,
  unique (tenant_id, grading_scale_id, symbol)
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  curriculum_id uuid not null,
  code text not null,
  name text not null,
  is_core boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  foreign key (tenant_id, curriculum_id)
    references public.curricula (tenant_id, id) on delete cascade,
  unique (tenant_id, curriculum_id, code)
);

create table if not exists public.grade_levels (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  curriculum_id uuid not null,
  name text not null,
  sequence_order integer not null default 0,
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  foreign key (tenant_id, curriculum_id)
    references public.curricula (tenant_id, id) on delete cascade,
  unique (tenant_id, branch_id, curriculum_id, name),
  unique (tenant_id, branch_id, id)
);

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  check (start_date <= end_date),
  unique (tenant_id, name),
  unique (tenant_id, id)
);

create table if not exists public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  academic_year_id uuid not null,
  name text not null,
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  check (start_date <= end_date),
  foreign key (tenant_id, academic_year_id)
    references public.academic_years (tenant_id, id) on delete cascade,
  unique (tenant_id, academic_year_id, name)
);

create table if not exists public.classrooms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  grade_level_id uuid not null,
  name text not null,
  capacity integer not null default 30 check (capacity > 0),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  foreign key (tenant_id, branch_id, grade_level_id)
    references public.grade_levels (tenant_id, branch_id, id) on delete cascade,
  unique (tenant_id, branch_id, name)
);

create unique index if not exists classrooms_tenant_branch_id_uidx
  on public.classrooms (tenant_id, branch_id, id);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  admission_number text not null,
  first_name text not null,
  last_name text not null,
  date_of_birth date not null,
  gender text not null default '',
  status public.student_status not null default 'ACTIVE',
  sensitive_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  unique (tenant_id, branch_id, admission_number),
  unique (tenant_id, branch_id, id)
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  student_id uuid not null,
  academic_year_id uuid not null,
  grade_level_id uuid not null,
  classroom_id uuid,
  enrolled_at date not null default current_date,
  is_active boolean not null default true,
  foreign key (tenant_id, branch_id, student_id)
    references public.students (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, academic_year_id)
    references public.academic_years (tenant_id, id) on delete restrict,
  foreign key (tenant_id, branch_id, grade_level_id)
    references public.grade_levels (tenant_id, branch_id, id) on delete restrict,
  foreign key (tenant_id, branch_id, classroom_id)
    references public.classrooms (tenant_id, branch_id, id),
  unique (tenant_id, student_id, academic_year_id)
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  student_id uuid not null,
  invoice_number text not null,
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  paid_amount numeric(12, 2) not null default 0 check (paid_amount >= 0),
  status public.invoice_status not null default 'DRAFT',
  due_date date not null,
  created_at timestamptz not null default now(),
  check (paid_amount <= total_amount),
  foreign key (tenant_id, branch_id, student_id)
    references public.students (tenant_id, branch_id, id) on delete restrict,
  unique (tenant_id, invoice_number)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  old_values jsonb,
  new_values jsonb,
  ip_address inet,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade
);

alter table public.profiles
  add column if not exists is_platform_admin boolean not null default false,
  add column if not exists active_tenant_id uuid;

do $$
begin
  alter table public.profiles
    add constraint profiles_tenant_id_fkey
    foreign key (tenant_id) references public.tenants (id) on delete set null;
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.profiles
    add constraint profiles_active_tenant_id_fkey
    foreign key (active_tenant_id) references public.tenants (id) on delete set null;
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.profiles
    add constraint profiles_tenant_id_id_key unique (tenant_id, id);
exception
  when duplicate_object then null;
end;
$$;

create table if not exists public.user_branch_roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null,
  role_id uuid not null,
  branch_id uuid,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, user_id)
    references public.profiles (tenant_id, id) on delete cascade,
  foreign key (tenant_id, role_id)
    references public.roles (tenant_id, id) on delete cascade,
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade
);

create unique index if not exists user_branch_roles_assignment_uidx
  on public.user_branch_roles (
    tenant_id,
    user_id,
    role_id,
    coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create table if not exists public.invoice_counters (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  invoice_year integer not null,
  last_value integer not null default 0 check (last_value >= 0),
  primary key (tenant_id, invoice_year)
);

create index if not exists branches_tenant_id_idx on public.branches (tenant_id);
create index if not exists user_branch_roles_user_id_idx on public.user_branch_roles (user_id);
create index if not exists students_tenant_branch_idx on public.students (tenant_id, branch_id);
create index if not exists enrollments_tenant_branch_idx on public.enrollments (tenant_id, branch_id);
create index if not exists invoices_tenant_branch_idx on public.invoices (tenant_id, branch_id);
create index if not exists audit_logs_tenant_created_at_idx on public.audit_logs (tenant_id, created_at desc);
create unique index if not exists academic_years_one_current_per_tenant_uidx
  on public.academic_years (tenant_id) where is_current;
create unique index if not exists academic_terms_one_current_per_year_uidx
  on public.academic_terms (tenant_id, academic_year_id) where is_current;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

drop trigger if exists tenants_set_updated_at on public.tenants;
create trigger tenants_set_updated_at
before update on public.tenants
for each row execute function public.set_updated_at();

drop trigger if exists branches_set_updated_at on public.branches;
create trigger branches_set_updated_at
before update on public.branches
for each row execute function public.set_updated_at();

drop trigger if exists students_set_updated_at on public.students;
create trigger students_set_updated_at
before update on public.students
for each row execute function public.set_updated_at();

create or replace function private.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(profile.active_tenant_id, profile.tenant_id)
  from public.profiles as profile
  where profile.id = (select auth.uid())
    and profile.is_active;
$function$;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.is_platform_admin
      and profile.is_active
  );
$function$;

create or replace function private.is_tenant_admin(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.is_active
      and (
        profile.is_platform_admin
        or (
          profile.role = 'admin'
          and coalesce(profile.active_tenant_id, profile.tenant_id) = p_tenant_id
        )
      )
  );
$function$;

create or replace function private.can_access_tenant(
  p_tenant_id uuid,
  p_module text,
  p_branch_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.is_active
      and coalesce(profile.active_tenant_id, profile.tenant_id) = p_tenant_id
      and (
        profile.is_platform_admin
        or (
          not profile.is_platform_admin
          and profile.tenant_id = p_tenant_id
          and (
            profile.role = 'admin'
            or exists (
              select 1
              from public.user_branch_roles as assignment
              join public.roles as assigned_role
                on assigned_role.tenant_id = assignment.tenant_id
               and assigned_role.id = assignment.role_id
              where assignment.tenant_id = p_tenant_id
                and assignment.user_id = profile.id
                and assigned_role.permissions ? p_module
                and (
                  (p_branch_id is null
                    and assigned_role.scope_level = 'TENANT'
                    and assignment.branch_id is null)
                  or
                  (p_branch_id is not null
                    and (
                      (assigned_role.scope_level = 'TENANT' and assignment.branch_id is null)
                      or assignment.branch_id = p_branch_id
                    ))
                )
            )
          )
        )
      )
  );
$function$;

create or replace function private.can_access_branch_membership(
  p_tenant_id uuid,
  p_branch_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.is_active
      and coalesce(profile.active_tenant_id, profile.tenant_id) = p_tenant_id
      and (
        profile.is_platform_admin
        or (
          profile.tenant_id = p_tenant_id
          and (
            profile.role = 'admin'
            or exists (
              select 1
              from public.user_branch_roles as assignment
              join public.roles as assigned_role
                on assigned_role.tenant_id = assignment.tenant_id
               and assigned_role.id = assignment.role_id
              where assignment.tenant_id = p_tenant_id
                and assignment.user_id = profile.id
                and (
                  (assigned_role.scope_level = 'TENANT' and assignment.branch_id is null)
                  or assignment.branch_id = p_branch_id
                )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.current_tenant_id() from public, anon;
revoke all on function private.is_platform_admin() from public, anon;
revoke all on function private.is_tenant_admin(uuid) from public, anon;
revoke all on function private.can_access_tenant(uuid, text, uuid) from public, anon;
revoke all on function private.can_access_branch_membership(uuid, uuid) from public, anon;
grant execute on function private.current_tenant_id() to authenticated, service_role;
grant execute on function private.is_platform_admin() to authenticated, service_role;
grant execute on function private.is_tenant_admin(uuid) to authenticated, service_role;
grant execute on function private.can_access_tenant(uuid, text, uuid) to authenticated, service_role;
grant execute on function private.can_access_branch_membership(uuid, uuid) to authenticated, service_role;

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if old.id = (select auth.uid())
    and new.tenant_id is distinct from old.tenant_id
    and not private.is_platform_admin()
  then
    raise exception 'Only a platform administrator may change a user home school';
  end if;

  if new.is_platform_admin is distinct from old.is_platform_admin
    and (select auth.uid()) is not null
    and not private.is_platform_admin()
  then
    raise exception 'Only a platform administrator may change platform access';
  end if;

  if new.active_tenant_id is distinct from old.active_tenant_id
    and (select auth.uid()) is not null
    and not private.is_platform_admin()
  then
    raise exception 'Only a platform administrator may switch the active school';
  end if;

  if old.id = (select auth.uid())
    and not private.is_tenant_admin(old.tenant_id)
    and not private.is_platform_admin()
    and (
      new.id is distinct from old.id
      or new.tenant_id is distinct from old.tenant_id
      or new.email is distinct from old.email
      or new.first_name is distinct from old.first_name
      or new.last_name is distinct from old.last_name
      or new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.created_at is distinct from old.created_at
    )
  then
    raise exception 'Users may only update their own last login timestamp';
  end if;

  new.updated_at = now();
  return new;
end;
$function$;

create or replace function public.switch_school(p_tenant_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  selected_tenant_id uuid;
begin
  if not private.is_platform_admin() then
    raise exception 'Only platform administrators may switch schools';
  end if;

  if p_tenant_id is not null and not exists (
    select 1 from public.tenants where id = p_tenant_id
  ) then
    raise exception 'School not found';
  end if;

  update public.profiles
  set active_tenant_id = p_tenant_id
  where id = (select auth.uid())
  returning coalesce(active_tenant_id, tenant_id) into selected_tenant_id;

  return selected_tenant_id;
end;
$function$;

create or replace function public.list_school_directory()
returns table (
  school_id uuid,
  school_name text,
  school_slug text,
  school_domain text,
  school_status text,
  structure text,
  onboarded_at timestamptz,
  branch_count bigint,
  active_branch_count bigint,
  admin_count bigint,
  student_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not private.is_platform_admin() then
    raise exception 'Only platform administrators may view the school directory';
  end if;

  return query
  select
    tenant.id,
    tenant.name,
    tenant.slug,
    tenant.domain,
    tenant.status::text,
    tenant.school_type,
    coalesce(
      nullif(tenant.settings ->> 'onboarded_at', '')::timestamptz,
      tenant.created_at
    ),
    (select count(*) from public.branches branch where branch.tenant_id = tenant.id),
    (select count(*) from public.branches branch
      where branch.tenant_id = tenant.id and branch.is_active),
    (select count(*) from public.profiles profile
      where profile.tenant_id = tenant.id and profile.role = 'admin' and profile.is_active),
    (select count(*) from public.students student where student.tenant_id = tenant.id)
  from public.tenants tenant
  order by tenant.name;
end;
$function$;

create or replace function public.set_current_academic_year(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid;
begin
  select tenant_id into target_tenant_id
  from public.academic_years
  where id = p_id;

  if target_tenant_id is null
    or not private.can_access_tenant(target_tenant_id, 'calendar', null)
  then
    raise exception 'Academic year not found or access denied';
  end if;

  update public.academic_years
  set is_current = false
  where tenant_id = target_tenant_id and is_current;

  update public.academic_years
  set is_current = true
  where id = p_id;
end;
$function$;

create or replace function public.set_current_term(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid;
  target_academic_year_id uuid;
begin
  select tenant_id, academic_year_id
  into target_tenant_id, target_academic_year_id
  from public.academic_terms
  where id = p_id;

  if target_tenant_id is null
    or not private.can_access_tenant(target_tenant_id, 'calendar', null)
  then
    raise exception 'Academic term not found or access denied';
  end if;

  update public.academic_terms
  set is_current = false
  where tenant_id = target_tenant_id
    and academic_year_id = target_academic_year_id
    and is_current;

  update public.academic_terms
  set is_current = true
  where tenant_id = target_tenant_id
    and academic_year_id = target_academic_year_id
    and id = p_id;
end;
$function$;

create or replace function public.next_invoice_number()
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  target_year integer := extract(year from current_date)::integer;
  next_value integer;
begin
  if target_tenant_id is null
    or (
      not private.can_access_tenant(target_tenant_id, 'invoices', null)
      and not exists (
        select 1
        from public.branches branch
        where branch.tenant_id = target_tenant_id
          and private.can_access_tenant(target_tenant_id, 'invoices', branch.id)
      )
    )
  then
    raise exception 'Invoice access denied';
  end if;

  insert into public.invoice_counters (tenant_id, invoice_year, last_value)
  values (target_tenant_id, target_year, 1)
  on conflict (tenant_id, invoice_year)
  do update set last_value = public.invoice_counters.last_value + 1
  returning last_value into next_value;

  return 'INV-' || target_year::text || '-' || lpad(next_value::text, 5, '0');
end;
$function$;

create or replace function public.record_invoice_payment(p_invoice_id uuid, p_amount numeric)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_invoice public.invoices%rowtype;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  select * into target_invoice
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found
    or not private.can_access_tenant(
      target_invoice.tenant_id,
      'invoices',
      target_invoice.branch_id
    )
  then
    raise exception 'Invoice not found or access denied';
  end if;

  if target_invoice.status in ('DRAFT', 'VOID') then
    raise exception 'Payments cannot be recorded for draft or void invoices';
  end if;

  if target_invoice.paid_amount + p_amount > target_invoice.total_amount then
    raise exception 'Payment exceeds the invoice balance';
  end if;

  update public.invoices
  set paid_amount = paid_amount + p_amount,
      status = case
        when paid_amount + p_amount = total_amount then 'PAID'::public.invoice_status
        else 'PARTIALLY_PAID'::public.invoice_status
      end
  where id = p_invoice_id
  returning * into target_invoice;

  return target_invoice;
end;
$function$;

create or replace function public.log_audit(
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_branch_id uuid default null,
  p_old_values jsonb default null,
  p_new_values jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
begin
  if target_tenant_id is null
    or not private.can_access_tenant(target_tenant_id, 'audit', p_branch_id)
  then
    raise exception 'Audit access denied';
  end if;

  insert into public.audit_logs (
    tenant_id,
    branch_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    old_values,
    new_values
  )
  values (
    target_tenant_id,
    p_branch_id,
    (select auth.uid()),
    p_action,
    p_entity_type,
    p_entity_id,
    p_old_values,
    p_new_values
  );
end;
$function$;

revoke all on function public.switch_school(uuid) from public, anon;
revoke all on function public.list_school_directory() from public, anon;
revoke all on function public.set_current_academic_year(uuid) from public, anon;
revoke all on function public.set_current_term(uuid) from public, anon;
revoke all on function public.next_invoice_number() from public, anon;
revoke all on function public.record_invoice_payment(uuid, numeric) from public, anon;
revoke all on function public.log_audit(text, text, text, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.switch_school(uuid) to authenticated, service_role;
grant execute on function public.list_school_directory() to authenticated, service_role;
grant execute on function public.set_current_academic_year(uuid) to authenticated, service_role;
grant execute on function public.set_current_term(uuid) to authenticated, service_role;
grant execute on function public.next_invoice_number() to authenticated, service_role;
grant execute on function public.record_invoice_payment(uuid, numeric) to authenticated, service_role;
grant execute on function public.log_audit(text, text, text, uuid, jsonb, jsonb) to authenticated, service_role;

alter table public.tenants enable row level security;
drop policy if exists tenant_scope on public.tenants;
create policy tenant_scope
on public.tenants for all to authenticated
using (private.can_access_tenant(id, 'organization', null))
with check (private.can_access_tenant(id, 'organization', null));
drop policy if exists current_tenant_read on public.tenants;
create policy current_tenant_read
on public.tenants for select to authenticated
using (id = (select private.current_tenant_id()));

alter table public.profiles enable row level security;
drop policy if exists profiles_read_self_or_tenant_admin on public.profiles;
drop policy if exists profiles_update_self_or_tenant_admin on public.profiles;
drop policy if exists profiles_tenant_scope on public.profiles;
create policy profiles_tenant_scope
on public.profiles for all to authenticated
using (
  id = (select auth.uid())
  or (
    tenant_id = (select private.current_tenant_id())
    and private.can_access_tenant(tenant_id, 'users', null)
  )
)
with check (
  id = (select auth.uid())
  or (
    tenant_id = (select private.current_tenant_id())
    and private.can_access_tenant(tenant_id, 'users', null)
  )
);

drop policy if exists assigned_role_read on public.roles;
create policy assigned_role_read
on public.roles for select to authenticated
using (
  exists (
    select 1
    from public.user_branch_roles assignment
    where assignment.tenant_id = roles.tenant_id
      and assignment.role_id = roles.id
      and assignment.user_id = (select auth.uid())
  )
);

drop policy if exists assignment_self_read on public.user_branch_roles;
create policy assignment_self_read
on public.user_branch_roles for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists branch_membership_read on public.branches;
create policy branch_membership_read
on public.branches for select to authenticated
using (private.can_access_branch_membership(tenant_id, id));

do $$
declare
  config record;
  branch_expression text;
begin
  for config in
    select *
    from (values
      ('branches', 'organization', 'id'),
      ('roles', 'roles', null),
      ('user_branch_roles', 'users', 'branch_id'),
      ('curricula', 'curricula', null),
      ('branch_curricula', 'curricula', 'branch_id'),
      ('grading_scales', 'curricula', null),
      ('grade_boundaries', 'curricula', null),
      ('subjects', 'curricula', null),
      ('grade_levels', 'grade_levels', 'branch_id'),
      ('academic_years', 'calendar', null),
      ('academic_terms', 'calendar', null),
      ('classrooms', 'classrooms', 'branch_id'),
      ('students', 'students', 'branch_id'),
      ('enrollments', 'enrollments', 'branch_id'),
      ('invoices', 'invoices', 'branch_id'),
      ('audit_logs', 'audit', 'branch_id')
    ) as policies(table_name, module_name, branch_column)
  loop
    branch_expression := case
      when config.branch_column is null then 'null::uuid'
      else format('%I', config.branch_column)
    end;

    execute format('alter table public.%I enable row level security', config.table_name);
    execute format('drop policy if exists tenant_scope on public.%I', config.table_name);
    execute format(
      'create policy tenant_scope on public.%I for all to authenticated '
      'using (private.can_access_tenant(tenant_id, %L, %s)) '
      'with check (private.can_access_tenant(tenant_id, %L, %s))',
      config.table_name,
      config.module_name,
      branch_expression,
      config.module_name,
      branch_expression
    );
  end loop;
end;
$$;

grant select, insert, update, delete on
  public.tenants,
  public.branches,
  public.roles,
  public.user_branch_roles,
  public.curricula,
  public.branch_curricula,
  public.grading_scales,
  public.grade_boundaries,
  public.subjects,
  public.grade_levels,
  public.academic_years,
  public.academic_terms,
  public.classrooms,
  public.students,
  public.enrollments,
  public.invoices,
  public.audit_logs
to authenticated;
grant select, update on public.profiles to authenticated;
grant all on
  public.tenants,
  public.branches,
  public.roles,
  public.user_branch_roles,
  public.curricula,
  public.branch_curricula,
  public.grading_scales,
  public.grade_boundaries,
  public.subjects,
  public.grade_levels,
  public.academic_years,
  public.academic_terms,
  public.classrooms,
  public.students,
  public.enrollments,
  public.invoices,
  public.audit_logs,
  public.invoice_counters
to service_role;
revoke all on public.invoice_counters from public, anon, authenticated;

notify pgrst, 'reload schema';
