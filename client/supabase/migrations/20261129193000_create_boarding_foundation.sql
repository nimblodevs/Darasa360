do $$
begin
  create type public.boarding_hostel_gender as enum ('MALE', 'FEMALE');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.boarding_room_type as enum ('DORM', 'CUBICLE', 'SICK_ROOM', 'STAFF');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.boarding_bed_status as enum ('AVAILABLE', 'MAINTENANCE', 'RESERVED');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.boarding_type as enum ('FULL', 'DAY');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.boarding_profile_status as enum ('ACTIVE', 'SUSPENDED', 'ENDED');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.boarding_allocation_reason as enum ('NEW', 'TRANSFER', 'SWAP');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.boarding_staff_role as enum (
    'HOUSE_MASTER', 'MATRON', 'ASSISTANT', 'WARDEN', 'SECURITY'
  );
exception
  when duplicate_object then null;
end;
$$;

create table if not exists public.boarding_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  is_enabled boolean not null default false,
  roll_call_times jsonb not null default '["EVENING", "LIGHTS_OUT"]'::jsonb
    check (jsonb_typeof(roll_call_times) = 'array'),
  late_return_grace_minutes integer not null default 15
    check (late_return_grace_minutes between 0 and 1440),
  exeat_requires_approval boolean not null default true,
  max_exeats_per_term integer
    check (max_exeats_per_term is null or max_exeats_per_term >= 0),
  visiting_days jsonb not null default '[]'::jsonb
    check (jsonb_typeof(visiting_days) = 'array'),
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.boarding_hostels (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  name text not null check (length(btrim(name)) > 0),
  gender public.boarding_hostel_gender not null,
  head_staff_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  foreign key (tenant_id, head_staff_id)
    references public.profiles (tenant_id, id) on delete restrict,
  unique (tenant_id, branch_id, id),
  unique (tenant_id, branch_id, name)
);

create table if not exists public.boarding_rooms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  hostel_id uuid not null,
  name text not null check (length(btrim(name)) > 0),
  floor text not null default '',
  type public.boarding_room_type not null default 'DORM',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id, hostel_id)
    references public.boarding_hostels (tenant_id, branch_id, id) on delete cascade,
  unique (tenant_id, branch_id, hostel_id, id),
  unique (tenant_id, branch_id, hostel_id, name)
);

create table if not exists public.boarding_beds (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  hostel_id uuid not null,
  room_id uuid not null,
  label text not null check (length(btrim(label)) > 0),
  status public.boarding_bed_status not null default 'AVAILABLE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id, hostel_id, room_id)
    references public.boarding_rooms (tenant_id, branch_id, hostel_id, id) on delete cascade,
  unique (tenant_id, branch_id, hostel_id, id),
  unique (tenant_id, branch_id, room_id, label)
);

create table if not exists public.boarding_profiles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  student_id uuid not null,
  boarding_type public.boarding_type not null,
  status public.boarding_profile_status not null default 'ACTIVE',
  start_date date not null default current_date,
  end_date date,
  notes text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  foreign key (tenant_id, branch_id, student_id)
    references public.students (tenant_id, branch_id, id) on delete cascade,
  unique (tenant_id, branch_id, id)
);

create unique index if not exists boarding_profiles_one_active_per_student
  on public.boarding_profiles (tenant_id, branch_id, student_id)
  where status <> 'ENDED';

create table if not exists public.boarding_bed_allocations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  student_id uuid not null,
  hostel_id uuid not null,
  bed_id uuid not null,
  academic_year_id uuid not null,
  term_id uuid not null,
  start_date date not null default current_date,
  end_date date,
  allocated_by uuid,
  reason public.boarding_allocation_reason not null default 'NEW',
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  foreign key (tenant_id, branch_id, student_id)
    references public.students (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, branch_id, hostel_id, bed_id)
    references public.boarding_beds (tenant_id, branch_id, hostel_id, id) on delete restrict,
  foreign key (tenant_id, academic_year_id)
    references public.academic_years (tenant_id, id) on delete restrict,
  foreign key (tenant_id, academic_year_id, term_id)
    references public.academic_terms (tenant_id, academic_year_id, id) on delete restrict
);

create unique index if not exists boarding_allocations_one_active_per_bed
  on public.boarding_bed_allocations (tenant_id, branch_id, bed_id)
  where end_date is null;

create unique index if not exists boarding_allocations_one_active_per_student
  on public.boarding_bed_allocations (tenant_id, branch_id, student_id)
  where end_date is null;

create table if not exists public.boarding_staff_assignments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  hostel_id uuid not null,
  staff_id uuid not null,
  role public.boarding_staff_role not null,
  academic_year_id uuid not null,
  start_date date not null default current_date,
  end_date date,
  created_by uuid,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  foreign key (tenant_id, branch_id, hostel_id)
    references public.boarding_hostels (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, staff_id)
    references public.profiles (tenant_id, id) on delete cascade,
  foreign key (tenant_id, academic_year_id)
    references public.academic_years (tenant_id, id) on delete restrict
);

create unique index if not exists boarding_staff_one_active_role_per_hostel
  on public.boarding_staff_assignments (tenant_id, branch_id, hostel_id, staff_id, role)
  where end_date is null;

create index if not exists boarding_hostels_branch_idx
  on public.boarding_hostels (tenant_id, branch_id, is_active, name);

create index if not exists boarding_rooms_hostel_idx
  on public.boarding_rooms (tenant_id, branch_id, hostel_id, is_active, name);

create index if not exists boarding_beds_room_idx
  on public.boarding_beds (tenant_id, branch_id, hostel_id, room_id, label);

create index if not exists boarding_profiles_student_history_idx
  on public.boarding_profiles (tenant_id, branch_id, student_id, start_date desc);

create index if not exists boarding_allocations_student_history_idx
  on public.boarding_bed_allocations (tenant_id, branch_id, student_id, start_date desc);

create or replace function private.sync_boarding_enabled_setting()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.tenants
  set settings = jsonb_set(
    coalesce(settings, '{}'::jsonb),
    '{boardingEnabled}',
    to_jsonb(new.is_enabled),
    true
  ),
  updated_at = now()
  where id = new.tenant_id;
  return new;
end;
$function$;

drop trigger if exists boarding_settings_sync_tenant on public.boarding_settings;
create trigger boarding_settings_sync_tenant
after insert or update of is_enabled on public.boarding_settings
for each row execute function private.sync_boarding_enabled_setting();

create or replace function private.can_access_boarding_hostel(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_hostel_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.boarding_settings settings
    where settings.tenant_id = p_tenant_id
      and settings.is_enabled
  )
  and private.can_access_tenant(p_tenant_id, 'boarding', p_branch_id)
  and (
    private.can_access_tenant(p_tenant_id, 'boarding', null::uuid)
    or exists (
      select 1
      from public.boarding_staff_assignments assignment
      where assignment.tenant_id = p_tenant_id
        and assignment.branch_id = p_branch_id
        and assignment.hostel_id = p_hostel_id
        and assignment.staff_id = (select auth.uid())
        and assignment.end_date is null
    )
  );
$function$;

create or replace function private.can_access_boarding_student(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_student_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.boarding_settings settings
    where settings.tenant_id = p_tenant_id
      and settings.is_enabled
  )
  and private.can_access_tenant(p_tenant_id, 'boarding', p_branch_id)
  and (
    private.can_access_tenant(p_tenant_id, 'boarding', null::uuid)
    or exists (
      select 1
      from public.boarding_staff_assignments assignment
      join public.boarding_hostels hostel
        on hostel.tenant_id = assignment.tenant_id
       and hostel.branch_id = assignment.branch_id
       and hostel.id = assignment.hostel_id
      join public.students student
        on student.tenant_id = p_tenant_id
       and student.branch_id = p_branch_id
       and student.id = p_student_id
      where assignment.tenant_id = p_tenant_id
        and assignment.branch_id = p_branch_id
        and assignment.staff_id = (select auth.uid())
        and assignment.end_date is null
        and hostel.is_active
        and (
          exists (
            select 1
            from public.boarding_bed_allocations allocation
            where allocation.tenant_id = p_tenant_id
              and allocation.branch_id = p_branch_id
              and allocation.student_id = p_student_id
              and allocation.hostel_id = hostel.id
              and allocation.end_date is null
          )
          or (
            not exists (
              select 1
              from public.boarding_bed_allocations allocation
              where allocation.tenant_id = p_tenant_id
                and allocation.branch_id = p_branch_id
                and allocation.student_id = p_student_id
                and allocation.end_date is null
            )
            and exists (
              select 1
              from public.boarding_profiles profile
              where profile.tenant_id = p_tenant_id
                and profile.branch_id = p_branch_id
                and profile.student_id = p_student_id
                and profile.status <> 'ENDED'
            )
            and lower(btrim(student.gender)) = lower(hostel.gender::text)
          )
        )
    )
  );
$function$;

revoke all on function private.sync_boarding_enabled_setting() from public, anon, authenticated;
revoke all on function private.can_access_boarding_hostel(uuid, uuid, uuid) from public, anon;
revoke all on function private.can_access_boarding_student(uuid, uuid, uuid) from public, anon;
grant execute on function private.can_access_boarding_hostel(uuid, uuid, uuid) to authenticated, service_role;
grant execute on function private.can_access_boarding_student(uuid, uuid, uuid) to authenticated, service_role;

alter table public.boarding_settings enable row level security;
alter table public.boarding_hostels enable row level security;
alter table public.boarding_rooms enable row level security;
alter table public.boarding_beds enable row level security;
alter table public.boarding_profiles enable row level security;
alter table public.boarding_bed_allocations enable row level security;
alter table public.boarding_staff_assignments enable row level security;

drop policy if exists boarding_settings_select on public.boarding_settings;
create policy boarding_settings_select on public.boarding_settings
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'boarding', null::uuid)
  or exists (
    select 1
    from public.branches branch
    where branch.tenant_id = boarding_settings.tenant_id
      and private.can_access_tenant(branch.tenant_id, 'boarding', branch.id)
  )
);

drop policy if exists boarding_hostels_select on public.boarding_hostels;
create policy boarding_hostels_select on public.boarding_hostels
for select to authenticated
using (private.can_access_boarding_hostel(tenant_id, branch_id, id));

drop policy if exists boarding_rooms_select on public.boarding_rooms;
create policy boarding_rooms_select on public.boarding_rooms
for select to authenticated
using (private.can_access_boarding_hostel(tenant_id, branch_id, hostel_id));

drop policy if exists boarding_beds_select on public.boarding_beds;
create policy boarding_beds_select on public.boarding_beds
for select to authenticated
using (private.can_access_boarding_hostel(tenant_id, branch_id, hostel_id));

drop policy if exists boarding_profiles_select on public.boarding_profiles;
create policy boarding_profiles_select on public.boarding_profiles
for select to authenticated
using (private.can_access_boarding_student(tenant_id, branch_id, student_id));

drop policy if exists boarding_allocations_select on public.boarding_bed_allocations;
create policy boarding_allocations_select on public.boarding_bed_allocations
for select to authenticated
using (private.can_access_boarding_hostel(tenant_id, branch_id, hostel_id));

drop policy if exists boarding_staff_assignments_select on public.boarding_staff_assignments;
create policy boarding_staff_assignments_select on public.boarding_staff_assignments
for select to authenticated
using (private.can_access_boarding_hostel(tenant_id, branch_id, hostel_id));

drop policy if exists boarding_staff_can_read_students on public.students;
create policy boarding_staff_can_read_students on public.students
for select to authenticated
using (private.can_access_boarding_student(tenant_id, branch_id, id));

drop policy if exists boarding_staff_read_academic_years on public.academic_years;
create policy boarding_staff_read_academic_years on public.academic_years
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'boarding', null::uuid)
  or exists (
    select 1 from public.branches branch
    where branch.tenant_id = academic_years.tenant_id
      and private.can_access_tenant(branch.tenant_id, 'boarding', branch.id)
  )
);

drop policy if exists boarding_staff_read_academic_terms on public.academic_terms;
create policy boarding_staff_read_academic_terms on public.academic_terms
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'boarding', null::uuid)
  or exists (
    select 1 from public.branches branch
    where branch.tenant_id = academic_terms.tenant_id
      and private.can_access_tenant(branch.tenant_id, 'boarding', branch.id)
  )
);

grant select on public.boarding_settings, public.boarding_hostels, public.boarding_rooms,
  public.boarding_beds, public.boarding_profiles, public.boarding_bed_allocations,
  public.boarding_staff_assignments to authenticated;

revoke insert, update, delete on public.boarding_settings, public.boarding_hostels,
  public.boarding_rooms, public.boarding_beds, public.boarding_profiles,
  public.boarding_bed_allocations, public.boarding_staff_assignments from authenticated;

create or replace function private.write_boarding_audit(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_old_values jsonb default null,
  p_new_values jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, old_values, new_values
  )
  values (
    p_tenant_id, p_branch_id, (select auth.uid()), p_action, p_entity_type,
    p_entity_id, p_old_values, p_new_values
  );
end;
$function$;

revoke all on function private.write_boarding_audit(uuid, uuid, text, text, text, jsonb, jsonb)
  from public, anon, authenticated;

create or replace function public.set_boarding_enabled(p_enabled boolean)
returns public.boarding_settings
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  old_enabled boolean;
  result public.boarding_settings;
begin
  if target_tenant_id is null
    or not private.can_access_tenant(target_tenant_id, 'boarding', null::uuid)
  then
    raise exception 'Boarding settings access denied';
  end if;

  select settings.is_enabled into old_enabled
  from public.boarding_settings settings
  where settings.tenant_id = target_tenant_id;

  insert into public.boarding_settings (tenant_id, is_enabled, updated_by)
  values (target_tenant_id, p_enabled, (select auth.uid()))
  on conflict (tenant_id) do update
  set is_enabled = excluded.is_enabled,
      updated_by = excluded.updated_by,
      updated_at = now()
  returning * into result;

  perform private.write_boarding_audit(
    target_tenant_id, null, 'UPDATE', 'BoardingSettings', target_tenant_id::text,
    jsonb_build_object('is_enabled', old_enabled),
    jsonb_build_object('is_enabled', p_enabled)
  );
  return result;
end;
$function$;

create or replace function public.create_boarding_hostel(
  p_branch_id uuid,
  p_name text,
  p_gender public.boarding_hostel_gender,
  p_head_staff_id uuid default null
)
returns public.boarding_hostels
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  result public.boarding_hostels;
begin
  if target_tenant_id is null
    or not private.can_access_tenant(target_tenant_id, 'boarding', null::uuid)
    or not exists (
      select 1 from public.boarding_settings settings
      where settings.tenant_id = target_tenant_id and settings.is_enabled
    )
    or not private.can_access_tenant(target_tenant_id, 'boarding', p_branch_id)
  then
    raise exception 'Hostel setup access denied';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'Hostel name is required';
  end if;

  insert into public.boarding_hostels (tenant_id, branch_id, name, gender, head_staff_id)
  values (target_tenant_id, p_branch_id, btrim(p_name), p_gender, p_head_staff_id)
  returning * into result;

  perform private.write_boarding_audit(
    target_tenant_id, p_branch_id, 'CREATE', 'BoardingHostel', result.id::text, null,
    jsonb_build_object('name', result.name, 'gender', result.gender)
  );
  return result;
end;
$function$;

create or replace function public.update_boarding_hostel(
  p_hostel_id uuid,
  p_name text,
  p_head_staff_id uuid,
  p_is_active boolean
)
returns public.boarding_hostels
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  old_hostel public.boarding_hostels;
  result public.boarding_hostels;
begin
  if target_tenant_id is null then
    raise exception 'Hostel update access denied';
  end if;
  select * into old_hostel from public.boarding_hostels
  where tenant_id = target_tenant_id and id = p_hostel_id for update;
  if not found
    or not private.can_access_boarding_hostel(
      target_tenant_id, old_hostel.branch_id, old_hostel.id
    )
    or not private.can_access_tenant(target_tenant_id, 'boarding', null::uuid)
  then
    raise exception 'Hostel update access denied';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'Hostel name is required';
  end if;
  if not p_is_active and exists (
    select 1 from public.boarding_bed_allocations allocation
    where allocation.tenant_id = target_tenant_id
      and allocation.hostel_id = p_hostel_id
      and allocation.end_date is null
  ) then
    raise exception 'End active bed allocations before deactivating this hostel';
  end if;

  update public.boarding_hostels
  set name = btrim(p_name), head_staff_id = p_head_staff_id,
      is_active = p_is_active, updated_at = now()
  where tenant_id = target_tenant_id and id = p_hostel_id
  returning * into result;

  perform private.write_boarding_audit(
    target_tenant_id, result.branch_id, 'UPDATE', 'BoardingHostel', result.id::text,
    jsonb_build_object('name', old_hostel.name, 'head_staff_id', old_hostel.head_staff_id,
      'is_active', old_hostel.is_active),
    jsonb_build_object('name', result.name, 'head_staff_id', result.head_staff_id,
      'is_active', result.is_active)
  );
  return result;
end;
$function$;

create or replace function public.generate_boarding_rooms_and_beds(
  p_hostel_id uuid,
  p_room_prefix text,
  p_first_room_number integer,
  p_room_count integer,
  p_beds_per_room integer,
  p_floor text default '',
  p_room_type public.boarding_room_type default 'DORM'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  target_hostel public.boarding_hostels;
  room_id uuid;
  room_name text;
  room_index integer;
  bed_index integer;
begin
  if target_tenant_id is null then
    raise exception 'Room setup access denied';
  end if;
  select * into target_hostel from public.boarding_hostels
  where tenant_id = target_tenant_id and id = p_hostel_id;
  if not found or not target_hostel.is_active or not private.can_access_boarding_hostel(
    target_tenant_id, target_hostel.branch_id, target_hostel.id
  ) then
    raise exception 'Room setup access denied';
  end if;
  if p_room_prefix is null or btrim(p_room_prefix) = ''
    or p_first_room_number is null or p_first_room_number < 1
    or p_room_count is null or p_room_count < 1 or p_room_count > 100
    or p_beds_per_room is null or p_beds_per_room < 1 or p_beds_per_room > 20
  then
    raise exception 'Enter a room prefix, 1-100 rooms and 1-20 beds per room';
  end if;

  for room_index in 0..(p_room_count - 1) loop
    room_name := btrim(p_room_prefix) || ' ' || (p_first_room_number + room_index)::text;
    insert into public.boarding_rooms (
      tenant_id, branch_id, hostel_id, name, floor, type
    )
    values (
      target_tenant_id, target_hostel.branch_id, p_hostel_id, room_name,
      coalesce(p_floor, ''), p_room_type
    )
    returning id into room_id;

    for bed_index in 1..p_beds_per_room loop
      insert into public.boarding_beds (
        tenant_id, branch_id, hostel_id, room_id, label
      )
      values (
        target_tenant_id, target_hostel.branch_id, p_hostel_id, room_id,
        room_name || '-' || lpad(bed_index::text, 2, '0')
      );
    end loop;
  end loop;

  perform private.write_boarding_audit(
    target_tenant_id, target_hostel.branch_id, 'CREATE', 'BoardingRooms',
    p_hostel_id::text, null,
    jsonb_build_object(
      'hostel_id', p_hostel_id, 'room_count', p_room_count,
      'beds_per_room', p_beds_per_room, 'first_room_number', p_first_room_number
    )
  );
  return jsonb_build_object(
    'hostel_id', p_hostel_id,
    'rooms_created', p_room_count,
    'beds_created', p_room_count * p_beds_per_room
  );
end;
$function$;

create or replace function public.update_boarding_bed_status(
  p_bed_id uuid,
  p_status public.boarding_bed_status
)
returns public.boarding_beds
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  current_bed public.boarding_beds;
  result public.boarding_beds;
begin
  if target_tenant_id is null then
    raise exception 'Bed status access denied';
  end if;
  select * into current_bed from public.boarding_beds
  where tenant_id = target_tenant_id and id = p_bed_id
  for update;
  if not found or not private.can_access_boarding_hostel(
    target_tenant_id, current_bed.branch_id, current_bed.hostel_id
  ) then
    raise exception 'Bed status access denied';
  end if;
  if p_status <> 'AVAILABLE' and exists (
    select 1 from public.boarding_bed_allocations allocation
    where allocation.tenant_id = target_tenant_id
      and allocation.bed_id = p_bed_id
      and allocation.end_date is null
  ) then
    raise exception 'End the active allocation before changing this bed status';
  end if;

  update public.boarding_beds
  set status = p_status, updated_at = now()
  where id = p_bed_id
  returning * into result;

  perform private.write_boarding_audit(
    target_tenant_id, result.branch_id, 'UPDATE', 'BoardingBed', result.id::text,
    jsonb_build_object('status', current_bed.status),
    jsonb_build_object('status', result.status)
  );
  return result;
end;
$function$;

create or replace function public.set_boarding_profile(
  p_student_id uuid,
  p_boarding_type public.boarding_type,
  p_status public.boarding_profile_status,
  p_start_date date default current_date,
  p_notes text default ''
)
returns public.boarding_profiles
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  target_student public.students;
  current_profile public.boarding_profiles;
  result public.boarding_profiles;
  has_current_profile boolean := false;
begin
  if target_tenant_id is null then
    raise exception 'Boarding profile access denied';
  end if;
  select * into target_student from public.students
  where tenant_id = target_tenant_id and id = p_student_id;
  if not found or not private.can_access_boarding_student(
    target_tenant_id, target_student.branch_id, target_student.id
  ) then
    raise exception 'Boarding profile access denied';
  end if;
  if target_student.status <> 'ACTIVE' then
    raise exception 'Only active students can have an active boarding profile';
  end if;
  if p_boarding_type = 'FULL'
    and (
      target_student.gender is null
      or lower(btrim(target_student.gender)) not in ('male', 'female')
    )
  then
    raise exception 'Full boarders must have a known male or female student gender';
  end if;

  select * into current_profile from public.boarding_profiles
  where tenant_id = target_tenant_id and branch_id = target_student.branch_id
    and student_id = p_student_id and status <> 'ENDED'
  for update;
  has_current_profile := found;

  if (p_status in ('ENDED', 'SUSPENDED') or p_boarding_type = 'DAY') and exists (
    select 1 from public.boarding_bed_allocations allocation
    where allocation.tenant_id = target_tenant_id
      and allocation.branch_id = target_student.branch_id
      and allocation.student_id = p_student_id
      and allocation.end_date is null
  ) then
    raise exception 'End the active bed allocation before changing this profile to day, suspended or ended';
  end if;
  if has_current_profile and p_start_date < current_profile.start_date then
    raise exception 'Profile changes cannot predate the current profile';
  end if;

  if has_current_profile and p_start_date = current_profile.start_date then
    update public.boarding_profiles
    set boarding_type = p_boarding_type,
        status = p_status,
        end_date = case when p_status = 'ENDED' then p_start_date else null end,
        notes = coalesce(p_notes, '')
    where id = current_profile.id
    returning * into result;
  else
    if has_current_profile then
      update public.boarding_profiles
      set status = 'ENDED', end_date = p_start_date - 1
      where id = current_profile.id;
    end if;
    insert into public.boarding_profiles (
      tenant_id, branch_id, student_id, boarding_type, status, start_date,
      end_date, notes, created_by
    )
    values (
      target_tenant_id, target_student.branch_id, p_student_id, p_boarding_type,
      p_status, p_start_date,
      case when p_status = 'ENDED' then p_start_date else null end,
      coalesce(p_notes, ''), (select auth.uid())
    )
    returning * into result;
  end if;

  perform private.write_boarding_audit(
    target_tenant_id, target_student.branch_id, 'UPDATE', 'BoardingProfile',
    result.id::text,
    case when not has_current_profile then null else to_jsonb(current_profile) end,
    to_jsonb(result)
  );
  return result;
end;
$function$;

create or replace function public.assign_boarding_bed(
  p_student_id uuid,
  p_bed_id uuid,
  p_academic_year_id uuid,
  p_term_id uuid,
  p_start_date date default current_date,
  p_reason public.boarding_allocation_reason default 'NEW'
)
returns public.boarding_bed_allocations
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  target_student public.students;
  target_bed public.boarding_beds;
  target_room public.boarding_rooms;
  target_hostel public.boarding_hostels;
  target_profile public.boarding_profiles;
  current_allocation public.boarding_bed_allocations;
  result public.boarding_bed_allocations;
begin
  if target_tenant_id is null then
    raise exception 'Bed allocation access denied';
  end if;
  select * into target_student from public.students
  where tenant_id = target_tenant_id and id = p_student_id for update;
  if not found or target_student.status <> 'ACTIVE' then
    raise exception 'Only active students can be allocated a bed';
  end if;
  select * into target_bed from public.boarding_beds
  where tenant_id = target_tenant_id and id = p_bed_id for update;
  if not found then
    raise exception 'Bed not found';
  end if;
  select * into target_hostel from public.boarding_hostels
  where tenant_id = target_tenant_id and branch_id = target_bed.branch_id
    and id = target_bed.hostel_id;
  select * into target_room from public.boarding_rooms
  where tenant_id = target_tenant_id and branch_id = target_bed.branch_id
    and hostel_id = target_bed.hostel_id and id = target_bed.room_id;
  if not target_hostel.is_active or not target_room.is_active
    or target_room.type not in ('DORM', 'CUBICLE')
    or target_bed.status <> 'AVAILABLE'
  then
    raise exception 'This bed is unavailable because its hostel, room or bed is inactive';
  end if;
  if target_student.branch_id <> target_bed.branch_id
    or not private.can_access_boarding_hostel(
      target_tenant_id, target_bed.branch_id, target_bed.hostel_id
    )
    or not private.can_access_boarding_student(
      target_tenant_id, target_student.branch_id, target_student.id
    )
  then
    raise exception 'Bed allocation access denied';
  end if;
  if lower(btrim(target_student.gender))
    is distinct from lower(target_hostel.gender::text)
  then
    raise exception 'Student gender does not match this single-gender hostel';
  end if;
  select * into target_profile from public.boarding_profiles
  where tenant_id = target_tenant_id and branch_id = target_student.branch_id
    and student_id = p_student_id and status = 'ACTIVE'
  for update;
  if not found or target_profile.boarding_type <> 'FULL' then
    raise exception 'Only students with an active full-boarding profile can be allocated';
  end if;
  if p_start_date < target_profile.start_date then
    raise exception 'Bed allocation cannot predate the full-boarding profile';
  end if;
  if not exists (
    select 1 from public.academic_terms term
    where term.tenant_id = target_tenant_id
      and term.academic_year_id = p_academic_year_id
      and term.id = p_term_id
  ) then
    raise exception 'Academic term does not belong to the selected academic year';
  end if;

  select * into current_allocation from public.boarding_bed_allocations
  where tenant_id = target_tenant_id and branch_id = target_student.branch_id
    and student_id = p_student_id and end_date is null
  for update;
  if found then
    if p_reason <> 'TRANSFER' then
      raise exception 'Student already has an active bed allocation; use transfer';
    end if;
    if p_start_date <= current_allocation.start_date then
      raise exception 'A transfer must start after the current allocation begins';
    end if;
    update public.boarding_bed_allocations
    set end_date = p_start_date - 1
    where id = current_allocation.id;
  elsif p_reason = 'TRANSFER' then
    raise exception 'There is no active allocation to transfer';
  end if;

  insert into public.boarding_bed_allocations (
    tenant_id, branch_id, student_id, hostel_id, bed_id, academic_year_id,
    term_id, start_date, allocated_by, reason
  )
  values (
    target_tenant_id, target_student.branch_id, p_student_id, target_bed.hostel_id,
    p_bed_id, p_academic_year_id, p_term_id, p_start_date, (select auth.uid()), p_reason
  )
  returning * into result;

  perform private.write_boarding_audit(
    target_tenant_id, target_student.branch_id, 'ALLOCATE', 'BoardingBedAllocation',
    result.id::text,
    case when current_allocation.id is null then null else to_jsonb(current_allocation) end,
    to_jsonb(result)
  );
  return result;
end;
$function$;

create or replace function public.end_boarding_allocation(
  p_allocation_id uuid,
  p_end_date date,
  p_reason text
)
returns public.boarding_bed_allocations
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  current_allocation public.boarding_bed_allocations;
  result public.boarding_bed_allocations;
begin
  if target_tenant_id is null then
    raise exception 'Bed allocation access denied';
  end if;
  select * into current_allocation from public.boarding_bed_allocations
  where tenant_id = target_tenant_id and id = p_allocation_id for update;
  if not found or current_allocation.end_date is not null
    or not private.can_access_boarding_hostel(
      target_tenant_id, current_allocation.branch_id, current_allocation.hostel_id
    )
  then
    raise exception 'Active bed allocation not found or access denied';
  end if;
  if p_end_date < current_allocation.start_date or btrim(coalesce(p_reason, '')) = '' then
    raise exception 'Enter a valid end date and reason';
  end if;

  update public.boarding_bed_allocations
  set end_date = p_end_date
  where id = p_allocation_id
  returning * into result;

  perform private.write_boarding_audit(
    target_tenant_id, result.branch_id, 'END', 'BoardingBedAllocation',
    result.id::text, to_jsonb(current_allocation),
    jsonb_build_object('allocation', to_jsonb(result), 'end_reason', btrim(p_reason))
  );
  return result;
end;
$function$;

create or replace function public.assign_boarding_staff(
  p_hostel_id uuid,
  p_staff_id uuid,
  p_role public.boarding_staff_role,
  p_academic_year_id uuid,
  p_start_date date default current_date
)
returns public.boarding_staff_assignments
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  target_hostel public.boarding_hostels;
  result public.boarding_staff_assignments;
begin
  if target_tenant_id is null then
    raise exception 'Hostel staff assignment access denied';
  end if;
  select * into target_hostel from public.boarding_hostels
  where tenant_id = target_tenant_id and id = p_hostel_id;
  if not found
    or not private.can_access_tenant(target_tenant_id, 'boarding', null::uuid)
    or not private.can_access_boarding_hostel(
      target_tenant_id, target_hostel.branch_id, target_hostel.id
    )
    or not exists (
      select 1 from public.profiles profile
      where profile.tenant_id = target_tenant_id and profile.id = p_staff_id
        and profile.is_active
    )
      or not target_hostel.is_active
    or not exists (
      select 1 from public.academic_years academic_year
      where academic_year.tenant_id = target_tenant_id
        and academic_year.id = p_academic_year_id
    )
  then
    raise exception 'Hostel staff assignment access denied or staff/year is invalid';
  end if;

  insert into public.boarding_staff_assignments (
    tenant_id, branch_id, hostel_id, staff_id, role, academic_year_id,
    start_date, created_by
  )
  values (
    target_tenant_id, target_hostel.branch_id, p_hostel_id, p_staff_id, p_role,
    p_academic_year_id, p_start_date, (select auth.uid())
  )
  returning * into result;

  perform private.write_boarding_audit(
    target_tenant_id, target_hostel.branch_id, 'ASSIGN', 'BoardingStaffAssignment',
    result.id::text, null, to_jsonb(result)
  );
  return result;
end;
$function$;

create or replace function public.end_boarding_staff_assignment(
  p_assignment_id uuid,
  p_end_date date
)
returns public.boarding_staff_assignments
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  current_assignment public.boarding_staff_assignments;
  result public.boarding_staff_assignments;
begin
  if target_tenant_id is null then
    raise exception 'Hostel staff assignment access denied';
  end if;
  select * into current_assignment from public.boarding_staff_assignments
  where tenant_id = target_tenant_id and id = p_assignment_id for update;
  if not found
    or not private.can_access_tenant(target_tenant_id, 'boarding', null::uuid)
    or current_assignment.end_date is not null
  then
    raise exception 'Active hostel staff assignment not found or access denied';
  end if;
  if p_end_date < current_assignment.start_date then
    raise exception 'End date cannot be before the assignment start date';
  end if;

  update public.boarding_staff_assignments
  set end_date = p_end_date
  where id = p_assignment_id
  returning * into result;

  perform private.write_boarding_audit(
    target_tenant_id, result.branch_id, 'END', 'BoardingStaffAssignment',
    result.id::text, to_jsonb(current_assignment), to_jsonb(result)
  );
  return result;
end;
$function$;

create or replace function public.list_boarding_staff(p_branch_id uuid)
returns table (id uuid, first_name text, last_name text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
begin
  if target_tenant_id is null
    or not private.can_access_tenant(target_tenant_id, 'boarding', null::uuid)
    or not private.can_access_tenant(target_tenant_id, 'boarding', p_branch_id)
    or not exists (
      select 1 from public.boarding_settings settings
      where settings.tenant_id = target_tenant_id and settings.is_enabled
    )
  then
    raise exception 'Hostel staff list access denied';
  end if;

  return query
  select profile.id, profile.first_name, profile.last_name
  from public.profiles profile
  where profile.tenant_id = target_tenant_id
    and profile.is_active
  order by profile.last_name, profile.first_name;
end;
$function$;

create or replace function public.swap_boarding_beds(
  p_student_a_id uuid,
  p_student_b_id uuid,
  p_academic_year_id uuid,
  p_term_id uuid,
  p_start_date date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid := private.current_tenant_id();
  student_a public.students;
  student_b public.students;
  allocation_a public.boarding_bed_allocations;
  allocation_b public.boarding_bed_allocations;
  bed_a public.boarding_beds;
  bed_b public.boarding_beds;
  room_a public.boarding_rooms;
  room_b public.boarding_rooms;
  hostel_a public.boarding_hostels;
  hostel_b public.boarding_hostels;
  profile_a public.boarding_profiles;
  profile_b public.boarding_profiles;
  next_a public.boarding_bed_allocations;
  next_b public.boarding_bed_allocations;
  lock_student_id uuid;
begin
  if target_tenant_id is null or p_student_a_id = p_student_b_id then
    raise exception 'Choose two different students to swap';
  end if;
  if not exists (
    select 1 from public.academic_terms term
    where term.tenant_id = target_tenant_id
      and term.academic_year_id = p_academic_year_id
      and term.id = p_term_id
  ) then
    raise exception 'Academic term does not belong to the selected academic year';
  end if;
  if p_start_date is null then
    raise exception 'A swap start date is required';
  end if;

  for lock_student_id in
    select student.id
    from public.students student
    where student.tenant_id = target_tenant_id
      and student.id in (p_student_a_id, p_student_b_id)
    order by student.id
    for update
  loop
    null;
  end loop;
  select * into student_a from public.students
  where tenant_id = target_tenant_id and id = p_student_a_id;
  select * into student_b from public.students
  where tenant_id = target_tenant_id and id = p_student_b_id;
  if student_a.id is null or student_b.id is null
    or student_a.status <> 'ACTIVE' or student_b.status <> 'ACTIVE'
  then
    raise exception 'Both students must be active in this school';
  end if;

  select * into allocation_a from public.boarding_bed_allocations
  where tenant_id = target_tenant_id and student_id = p_student_a_id and end_date is null
  for update;
  select * into allocation_b from public.boarding_bed_allocations
  where tenant_id = target_tenant_id and student_id = p_student_b_id and end_date is null
  for update;
  if allocation_a.id is null or allocation_b.id is null
    or allocation_a.branch_id <> allocation_b.branch_id
    or p_start_date <= allocation_a.start_date
    or p_start_date <= allocation_b.start_date
  then
    raise exception 'Both students need active allocations in the same branch and the swap date must follow their start dates';
  end if;

  select * into bed_a from public.boarding_beds
  where tenant_id = target_tenant_id and id = allocation_a.bed_id for update;
  select * into bed_b from public.boarding_beds
  where tenant_id = target_tenant_id and id = allocation_b.bed_id for update;
  select * into room_a from public.boarding_rooms
  where tenant_id = target_tenant_id and id = bed_a.room_id;
  select * into room_b from public.boarding_rooms
  where tenant_id = target_tenant_id and id = bed_b.room_id;
  select * into hostel_a from public.boarding_hostels
  where tenant_id = target_tenant_id and id = bed_a.hostel_id;
  select * into hostel_b from public.boarding_hostels
  where tenant_id = target_tenant_id and id = bed_b.hostel_id;
  select * into profile_a from public.boarding_profiles
  where tenant_id = target_tenant_id and student_id = student_a.id and status = 'ACTIVE';
  select * into profile_b from public.boarding_profiles
  where tenant_id = target_tenant_id and student_id = student_b.id and status = 'ACTIVE';

  if not private.can_access_boarding_hostel(
      target_tenant_id, allocation_a.branch_id, hostel_a.id
    )
    or not private.can_access_boarding_hostel(
      target_tenant_id, allocation_b.branch_id, hostel_b.id
    )
  then
    raise exception 'Bed swap access denied for one or both hostels';
  end if;
  if not hostel_a.is_active or not hostel_b.is_active
    or not room_a.is_active or not room_b.is_active
    or room_a.type not in ('DORM', 'CUBICLE')
    or room_b.type not in ('DORM', 'CUBICLE')
    or bed_a.status <> 'AVAILABLE' or bed_b.status <> 'AVAILABLE'
    or profile_a.id is null or profile_b.id is null
    or profile_a.boarding_type <> 'FULL' or profile_b.boarding_type <> 'FULL'
    or lower(btrim(student_a.gender))
      is distinct from lower(hostel_b.gender::text)
    or lower(btrim(student_b.gender))
      is distinct from lower(hostel_a.gender::text)
  then
    raise exception 'Both beds and full-boarding profiles must be active and gender-compatible';
  end if;

  update public.boarding_bed_allocations
  set end_date = p_start_date - 1
  where id in (allocation_a.id, allocation_b.id);

  insert into public.boarding_bed_allocations (
    tenant_id, branch_id, student_id, hostel_id, bed_id,
    academic_year_id, term_id, start_date, allocated_by, reason
  )
  values (
    target_tenant_id, allocation_a.branch_id, student_a.id, bed_b.hostel_id, bed_b.id,
    p_academic_year_id, p_term_id, p_start_date, (select auth.uid()), 'SWAP'
  )
  returning * into next_a;

  insert into public.boarding_bed_allocations (
    tenant_id, branch_id, student_id, hostel_id, bed_id,
    academic_year_id, term_id, start_date, allocated_by, reason
  )
  values (
    target_tenant_id, allocation_b.branch_id, student_b.id, bed_a.hostel_id, bed_a.id,
    p_academic_year_id, p_term_id, p_start_date, (select auth.uid()), 'SWAP'
  )
  returning * into next_b;

  perform private.write_boarding_audit(
    target_tenant_id, allocation_a.branch_id, 'SWAP', 'BoardingBedAllocation',
    next_a.id::text, to_jsonb(allocation_a), to_jsonb(next_a)
  );
  perform private.write_boarding_audit(
    target_tenant_id, allocation_b.branch_id, 'SWAP', 'BoardingBedAllocation',
    next_b.id::text, to_jsonb(allocation_b), to_jsonb(next_b)
  );
  return jsonb_build_array(to_jsonb(next_a), to_jsonb(next_b));
end;
$function$;

revoke all on function public.set_boarding_enabled(boolean) from public, anon;
revoke all on function public.create_boarding_hostel(uuid, text, public.boarding_hostel_gender, uuid)
  from public, anon;
revoke all on function public.update_boarding_hostel(uuid, text, uuid, boolean) from public, anon;
revoke all on function public.generate_boarding_rooms_and_beds(
  uuid, text, integer, integer, integer, text, public.boarding_room_type
)
  from public, anon;
revoke all on function public.update_boarding_bed_status(uuid, public.boarding_bed_status)
  from public, anon;
revoke all on function public.set_boarding_profile(
  uuid, public.boarding_type, public.boarding_profile_status, date, text
) from public, anon;
revoke all on function public.assign_boarding_bed(
  uuid, uuid, uuid, uuid, date, public.boarding_allocation_reason
) from public, anon;
revoke all on function public.end_boarding_allocation(uuid, date, text) from public, anon;
revoke all on function public.assign_boarding_staff(
  uuid, uuid, public.boarding_staff_role, uuid, date
) from public, anon;
revoke all on function public.end_boarding_staff_assignment(uuid, date) from public, anon;
revoke all on function public.list_boarding_staff(uuid) from public, anon;
revoke all on function public.swap_boarding_beds(uuid, uuid, uuid, uuid, date) from public, anon;

grant execute on function public.set_boarding_enabled(boolean) to authenticated, service_role;
grant execute on function public.create_boarding_hostel(
  uuid, text, public.boarding_hostel_gender, uuid
) to authenticated, service_role;
grant execute on function public.update_boarding_hostel(uuid, text, uuid, boolean)
  to authenticated, service_role;
grant execute on function public.generate_boarding_rooms_and_beds(
  uuid, text, integer, integer, integer, text, public.boarding_room_type
) to authenticated, service_role;
grant execute on function public.update_boarding_bed_status(uuid, public.boarding_bed_status)
  to authenticated, service_role;
grant execute on function public.set_boarding_profile(
  uuid, public.boarding_type, public.boarding_profile_status, date, text
) to authenticated, service_role;
grant execute on function public.assign_boarding_bed(
  uuid, uuid, uuid, uuid, date, public.boarding_allocation_reason
) to authenticated, service_role;
grant execute on function public.end_boarding_allocation(uuid, date, text)
  to authenticated, service_role;
grant execute on function public.assign_boarding_staff(
  uuid, uuid, public.boarding_staff_role, uuid, date
) to authenticated, service_role;
grant execute on function public.end_boarding_staff_assignment(uuid, date)
  to authenticated, service_role;
grant execute on function public.list_boarding_staff(uuid) to authenticated, service_role;
grant execute on function public.swap_boarding_beds(uuid, uuid, uuid, uuid, date)
  to authenticated, service_role;
