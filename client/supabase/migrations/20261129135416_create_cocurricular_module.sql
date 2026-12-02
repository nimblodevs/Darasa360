do $$
begin
  create type public.activity_type as enum ('CLUB', 'SPORT', 'ARTS', 'OTHER');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.activity_status as enum ('ACTIVE', 'INACTIVE');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.activity_staff_role as enum ('PATRON', 'COACH', 'ASSISTANT');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.activity_membership_role as enum ('MEMBER', 'CAPTAIN', 'OFFICIAL');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.activity_membership_status as enum ('ACTIVE', 'WITHDRAWN');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.activity_attendance_status as enum ('PRESENT', 'ABSENT', 'EXCUSED');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.activity_event_type as enum ('MATCH', 'COMPETITION', 'TRIP', 'PERFORMANCE');
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  create type public.activity_event_level as enum ('INTRA_SCHOOL', 'INTER_SCHOOL', 'COUNTY', 'NATIONAL');
exception
  when duplicate_object then null;
end;
$$;

create unique index if not exists profiles_tenant_id_id_uidx
  on public.profiles (tenant_id, id);
create unique index if not exists academic_terms_tenant_id_id_uidx
  on public.academic_terms (tenant_id, id);
create unique index if not exists academic_terms_tenant_year_id_uidx
  on public.academic_terms (tenant_id, academic_year_id, id);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  name text not null,
  type public.activity_type not null,
  description text not null default '',
  status public.activity_status not null default 'ACTIVE',
  max_members integer check (max_members is null or max_members > 0),
  min_grade_level_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  foreign key (tenant_id, branch_id, min_grade_level_id)
    references public.grade_levels (tenant_id, branch_id, id) on delete restrict,
  unique (tenant_id, branch_id, id)
);

create table if not exists public.activity_terms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  activity_id uuid not null,
  academic_year_id uuid not null,
  term_id uuid not null,
  foreign key (tenant_id, branch_id, activity_id)
    references public.activities (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, academic_year_id)
    references public.academic_years (tenant_id, id) on delete restrict,
  foreign key (tenant_id, academic_year_id, term_id)
    references public.academic_terms (tenant_id, academic_year_id, id) on delete restrict,
  unique (tenant_id, activity_id, term_id)
);

create table if not exists public.activity_staff (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  activity_id uuid not null,
  staff_id uuid not null,
  role public.activity_staff_role not null,
  foreign key (tenant_id, branch_id, activity_id)
    references public.activities (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, staff_id)
    references public.profiles (tenant_id, id) on delete cascade,
  unique (tenant_id, activity_id, staff_id)
);

create table if not exists public.activity_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  activity_id uuid not null,
  student_id uuid not null,
  term_id uuid not null,
  role public.activity_membership_role not null default 'MEMBER',
  status public.activity_membership_status not null default 'ACTIVE',
  joined_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id, activity_id)
    references public.activities (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, activity_id, term_id)
    references public.activity_terms (tenant_id, activity_id, term_id) on delete restrict,
  foreign key (tenant_id, branch_id, student_id)
    references public.students (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, term_id)
    references public.academic_terms (tenant_id, id) on delete restrict,
  unique (tenant_id, activity_id, student_id, term_id)
);

create table if not exists public.activity_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  activity_id uuid not null,
  session_date date not null,
  start_time time not null,
  end_time time not null,
  venue text not null default '',
  notes text not null default '',
  check (start_time < end_time),
  foreign key (tenant_id, branch_id, activity_id)
    references public.activities (tenant_id, branch_id, id) on delete cascade,
  unique (tenant_id, branch_id, activity_id, id)
);

create table if not exists public.activity_session_attendance (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  activity_id uuid not null,
  session_id uuid not null,
  student_id uuid not null,
  status public.activity_attendance_status not null,
  recorded_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id, activity_id, session_id)
    references public.activity_sessions (tenant_id, branch_id, activity_id, id) on delete cascade,
  foreign key (tenant_id, branch_id, student_id)
    references public.students (tenant_id, branch_id, id) on delete cascade,
  unique (tenant_id, session_id, student_id)
);

create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  activity_id uuid not null,
  title text not null,
  type public.activity_event_type not null,
  event_date date not null,
  venue text not null default '',
  opponent_host text not null default '',
  level public.activity_event_level not null,
  result text not null default '',
  notes text not null default '',
  foreign key (tenant_id, branch_id, activity_id)
    references public.activities (tenant_id, branch_id, id) on delete cascade,
  unique (tenant_id, branch_id, activity_id, id)
);

create table if not exists public.activity_event_participants (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  activity_id uuid not null,
  event_id uuid not null,
  student_id uuid not null,
  role text not null default '',
  guardian_consent boolean,
  foreign key (tenant_id, branch_id, activity_id, event_id)
    references public.activity_events (tenant_id, branch_id, activity_id, id) on delete cascade,
  foreign key (tenant_id, branch_id, student_id)
    references public.students (tenant_id, branch_id, id) on delete cascade,
  unique (tenant_id, event_id, student_id)
);

create table if not exists public.activity_achievements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  activity_id uuid not null,
  student_id uuid,
  event_id uuid,
  title text not null,
  level text not null default '',
  position text not null default '',
  achievement_date date not null,
  foreign key (tenant_id, branch_id, activity_id)
    references public.activities (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, branch_id, student_id)
    references public.students (tenant_id, branch_id, id) on delete cascade,
  foreign key (tenant_id, branch_id, activity_id, event_id)
    references public.activity_events (tenant_id, branch_id, activity_id, id) on delete restrict,
  unique (tenant_id, branch_id, activity_id, id)
);

create index if not exists activities_tenant_branch_idx
  on public.activities (tenant_id, branch_id, status, type);
create index if not exists activity_memberships_student_term_idx
  on public.activity_memberships (tenant_id, student_id, term_id, status);
create index if not exists activity_sessions_activity_date_idx
  on public.activity_sessions (tenant_id, activity_id, session_date);
create index if not exists activity_events_activity_date_idx
  on public.activity_events (tenant_id, activity_id, event_date);

drop trigger if exists activities_set_updated_at on public.activities;
create trigger activities_set_updated_at
before update on public.activities
for each row execute function public.set_updated_at();

create or replace function public.guard_activity_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.max_members is not null and exists (
    select 1
    from public.activity_memberships membership
    where membership.tenant_id = new.tenant_id
      and membership.activity_id = new.id
      and membership.status = 'ACTIVE'
    group by membership.term_id
    having count(*) > new.max_members
  ) then
    raise exception 'Maximum members cannot be lower than the current active membership';
  end if;

  return new;
end;
$function$;

drop trigger if exists activities_capacity_guard on public.activities;
create trigger activities_capacity_guard
before update of max_members on public.activities
for each row execute function public.guard_activity_capacity();

create or replace function private.can_manage_activity(p_tenant_id uuid, p_activity_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.activities activity
    where activity.tenant_id = p_tenant_id
      and activity.id = p_activity_id
      and (
        private.can_access_tenant(activity.tenant_id, 'cocurricular', activity.branch_id)
        or exists (
          select 1
          from public.activity_staff assignment
          where assignment.tenant_id = activity.tenant_id
            and assignment.activity_id = activity.id
            and assignment.staff_id = (select auth.uid())
        )
      )
  );
$function$;

revoke all on function private.can_manage_activity(uuid, uuid) from public, anon;
grant execute on function private.can_manage_activity(uuid, uuid) to authenticated, service_role;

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
  target_activity_id uuid;
  has_access boolean := false;
begin
  if target_tenant_id is not null then
    has_access := private.can_access_tenant(target_tenant_id, 'audit', p_branch_id);
  end if;

  if not has_access and p_entity_type in (
    'Activity',
    'ActivityTerm',
    'ActivityStaff',
    'ActivityMembership',
    'ActivitySession',
    'ActivitySessionAttendance',
    'ActivityEvent',
    'ActivityEventParticipant',
    'ActivityAchievement'
  ) then
    case p_entity_type
      when 'Activity' then
        select activity.id into target_activity_id
        from public.activities activity
        where activity.tenant_id = target_tenant_id
          and activity.id::text = p_entity_id;
      when 'ActivityTerm' then
        select activity_term.activity_id into target_activity_id
        from public.activity_terms activity_term
        where activity_term.tenant_id = target_tenant_id
          and activity_term.id::text = p_entity_id;
      when 'ActivityStaff' then
        select activity_staff.activity_id into target_activity_id
        from public.activity_staff activity_staff
        where activity_staff.tenant_id = target_tenant_id
          and activity_staff.id::text = p_entity_id;
      when 'ActivityMembership' then
        select membership.activity_id into target_activity_id
        from public.activity_memberships membership
        where membership.tenant_id = target_tenant_id
          and membership.id::text = p_entity_id;
      when 'ActivitySession' then
        select activity_session.activity_id into target_activity_id
        from public.activity_sessions activity_session
        where activity_session.tenant_id = target_tenant_id
          and activity_session.id::text = p_entity_id;
      when 'ActivitySessionAttendance' then
        select attendance.activity_id into target_activity_id
        from public.activity_session_attendance attendance
        where attendance.tenant_id = target_tenant_id
          and attendance.id::text = p_entity_id;
      when 'ActivityEvent' then
        select activity_event.activity_id into target_activity_id
        from public.activity_events activity_event
        where activity_event.tenant_id = target_tenant_id
          and activity_event.id::text = p_entity_id;
      when 'ActivityEventParticipant' then
        select participant.activity_id into target_activity_id
        from public.activity_event_participants participant
        where participant.tenant_id = target_tenant_id
          and participant.id::text = p_entity_id;
      when 'ActivityAchievement' then
        select achievement.activity_id into target_activity_id
        from public.activity_achievements achievement
        where achievement.tenant_id = target_tenant_id
          and achievement.id::text = p_entity_id;
    end case;

    if target_activity_id is null and p_old_values ? 'activity_id' then
      select activity.id into target_activity_id
      from public.activities activity
      where activity.tenant_id = target_tenant_id
        and activity.id::text = p_old_values ->> 'activity_id';
    end if;

    has_access := target_activity_id is not null
      and private.can_manage_activity(target_tenant_id, target_activity_id);
  end if;

  if target_tenant_id is null or not has_access then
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

revoke all on function public.log_audit(text, text, text, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.log_audit(text, text, text, uuid, jsonb, jsonb) to authenticated, service_role;

create or replace function public.list_activity_students(p_activity_id uuid)
returns table (id uuid, first_name text, last_name text, admission_number text)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid;
  target_branch_id uuid;
begin
  select activity.tenant_id, activity.branch_id
    into target_tenant_id, target_branch_id
  from public.activities activity
  where activity.id = p_activity_id;

  if target_tenant_id is null
    or not private.can_manage_activity(target_tenant_id, p_activity_id)
  then
    raise exception 'Activity access denied';
  end if;

  return query
  select student.id, student.first_name, student.last_name, student.admission_number
  from public.students student
  where student.tenant_id = target_tenant_id
    and student.branch_id = target_branch_id
    and student.status = 'ACTIVE'
  order by student.admission_number;
end;
$function$;

create or replace function public.list_activity_term_options(p_activity_id uuid)
returns table (
  id uuid,
  tenant_id uuid,
  academic_year_id uuid,
  name text,
  start_date date,
  end_date date,
  is_current boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  target_tenant_id uuid;
begin
  select activity.tenant_id
    into target_tenant_id
  from public.activities activity
  where activity.id = p_activity_id;

  if target_tenant_id is null
    or not private.can_manage_activity(target_tenant_id, p_activity_id)
  then
    raise exception 'Activity access denied';
  end if;

  return query
  select term.id, term.tenant_id, term.academic_year_id, term.name,
    term.start_date, term.end_date, term.is_current
  from public.academic_terms term
  where term.tenant_id = target_tenant_id
  order by term.start_date;
end;
$function$;

revoke all on function public.list_activity_students(uuid) from public, anon;
revoke all on function public.list_activity_term_options(uuid) from public, anon;
grant execute on function public.list_activity_students(uuid) to authenticated, service_role;
grant execute on function public.list_activity_term_options(uuid) to authenticated, service_role;

create or replace function public.guard_activity_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_status public.student_status;
  target_capacity integer;
  active_count integer;
  target_activity_status public.activity_status;
begin
  select student.status
    into target_status
  from public.students student
  where student.tenant_id = new.tenant_id
    and student.branch_id = new.branch_id
    and student.id = new.student_id;

  if (tg_op = 'INSERT' or new.status = 'ACTIVE')
    and target_status is distinct from 'ACTIVE'::public.student_status
  then
    raise exception 'Only active students may join activities';
  end if;

  if not exists (
    select 1
    from public.activity_terms activity_term
    where activity_term.tenant_id = new.tenant_id
      and activity_term.activity_id = new.activity_id
      and activity_term.term_id = new.term_id
  ) then
    raise exception 'The activity is not scheduled for this term';
  end if;

  if new.status = 'ACTIVE' then
    select activity.max_members, activity.status
      into target_capacity, target_activity_status
    from public.activities activity
    where activity.tenant_id = new.tenant_id
      and activity.id = new.activity_id
    for update;

    if target_activity_status <> 'ACTIVE' then
      raise exception 'Inactive activities cannot accept members';
    end if;

    select count(*)
      into active_count
    from public.activity_memberships membership
    where membership.tenant_id = new.tenant_id
      and membership.activity_id = new.activity_id
      and membership.term_id = new.term_id
      and membership.status = 'ACTIVE'
      and membership.id is distinct from new.id;

    if target_capacity is not null and active_count >= target_capacity then
      raise exception 'This activity has reached its member limit';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists activity_memberships_guard on public.activity_memberships;
create trigger activity_memberships_guard
before insert or update on public.activity_memberships
for each row execute function public.guard_activity_membership();

create or replace function public.guard_activity_participant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not exists (
    select 1
    from public.students student
    where student.tenant_id = new.tenant_id
      and student.branch_id = new.branch_id
      and student.id = new.student_id
      and student.status = 'ACTIVE'
  ) then
    raise exception 'Only active students may participate in activities';
  end if;

  return new;
end;
$function$;

drop trigger if exists activity_participants_guard on public.activity_event_participants;
create trigger activity_participants_guard
before insert or update on public.activity_event_participants
for each row execute function public.guard_activity_participant();

create or replace function public.guard_activity_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not exists (
    select 1
    from public.students student
    where student.tenant_id = new.tenant_id
      and student.branch_id = new.branch_id
      and student.id = new.student_id
      and student.status = 'ACTIVE'
  ) then
    raise exception 'Only active students may have activity attendance recorded';
  end if;

  return new;
end;
$function$;

drop trigger if exists activity_attendance_guard on public.activity_session_attendance;
create trigger activity_attendance_guard
before insert or update on public.activity_session_attendance
for each row execute function public.guard_activity_attendance();

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'activities',
    'activity_terms',
    'activity_staff',
    'activity_memberships',
    'activity_sessions',
    'activity_session_attendance',
    'activity_events',
    'activity_event_participants',
    'activity_achievements'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists cocurricular_scope on public.%I', table_name);
  end loop;
end;
$$;

create policy cocurricular_read
on public.activities for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'cocurricular', branch_id)
  or private.can_manage_activity(tenant_id, id)
);
create policy cocurricular_write
on public.activities for all to authenticated
using (private.can_access_tenant(tenant_id, 'cocurricular', branch_id))
with check (private.can_access_tenant(tenant_id, 'cocurricular', branch_id));

create policy cocurricular_activity_terms
on public.activity_terms for all to authenticated
using (private.can_manage_activity(tenant_id, activity_id))
with check (private.can_manage_activity(tenant_id, activity_id));

create policy cocurricular_staff_read
on public.activity_staff for select to authenticated
using (
  staff_id = (select auth.uid())
  or private.can_access_tenant(tenant_id, 'cocurricular', branch_id)
);
create policy cocurricular_staff_write
on public.activity_staff for all to authenticated
using (private.can_access_tenant(tenant_id, 'cocurricular', branch_id))
with check (private.can_access_tenant(tenant_id, 'cocurricular', branch_id));

create policy cocurricular_memberships
on public.activity_memberships for all to authenticated
using (private.can_manage_activity(tenant_id, activity_id))
with check (private.can_manage_activity(tenant_id, activity_id));

create policy cocurricular_sessions
on public.activity_sessions for all to authenticated
using (private.can_manage_activity(tenant_id, activity_id))
with check (private.can_manage_activity(tenant_id, activity_id));

create policy cocurricular_session_attendance
on public.activity_session_attendance for all to authenticated
using (private.can_manage_activity(tenant_id, activity_id))
with check (private.can_manage_activity(tenant_id, activity_id));

create policy cocurricular_events
on public.activity_events for all to authenticated
using (private.can_manage_activity(tenant_id, activity_id))
with check (private.can_manage_activity(tenant_id, activity_id));

create policy cocurricular_event_participants
on public.activity_event_participants for all to authenticated
using (private.can_manage_activity(tenant_id, activity_id))
with check (private.can_manage_activity(tenant_id, activity_id));

create policy cocurricular_achievements
on public.activity_achievements for all to authenticated
using (private.can_manage_activity(tenant_id, activity_id))
with check (private.can_manage_activity(tenant_id, activity_id));

grant select, insert, update, delete on
  public.activities,
  public.activity_terms,
  public.activity_staff,
  public.activity_memberships,
  public.activity_sessions,
  public.activity_session_attendance,
  public.activity_events,
  public.activity_event_participants,
  public.activity_achievements
to authenticated;
grant all on
  public.activities,
  public.activity_terms,
  public.activity_staff,
  public.activity_memberships,
  public.activity_sessions,
  public.activity_session_attendance,
  public.activity_events,
  public.activity_event_participants,
  public.activity_achievements
to service_role;

notify pgrst, 'reload schema';
