-- Enterprise Teacher Portal Upgrade:
-- Adds teacher scoping helpers, tighter RLS, portal settings, attendance sessions + prefill/corrections,
-- CBC rubric scales, versioned assessment scores + append-only history + mark change requests (SoD),
-- report remarks & snippet bank, planning (schemes of work, lesson plans, work covered),
-- guardrailed parent messaging + notice read receipts, timetable swap requests,
-- and staff self-service (leave, payslips, documents) with audit logging.

begin;

-- -----------------------------------------------------------------------------
-- 1. Core Schema Extensions & Portal Settings
-- -----------------------------------------------------------------------------

alter table if exists public.classrooms
  add column if not exists class_teacher_id uuid references public.profiles (id) on delete set null;

create index if not exists idx_classrooms_class_teacher
  on public.classrooms (tenant_id, class_teacher_id)
  where class_teacher_id is not null;

create table if not exists public.portal_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  parent_messaging text not null default 'TEMPLATES_ONLY'
    check (parent_messaging in ('OFF', 'TEMPLATES_ONLY', 'FREE_TEXT')),
  quiet_hours_start text not null default '20:00',
  quiet_hours_end text not null default '06:00',
  messages_per_teacher_per_hour integer not null default 30 check (messages_per_teacher_per_hour between 1 and 500),
  marks_lock_grace_hours integer not null default 0 check (marks_lock_grace_hours between 0 and 168),
  remarks_open_at timestamptz,
  remarks_close_at timestamptz,
  register_open_time text not null default '07:30',
  register_due_time text not null default '09:00',
  lesson_attendance_enabled boolean not null default true,
  cbc_rubrics_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_role_assignments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (
    role in (
      'CLASS_TEACHER',
      'HOD',
      'EXAMS_OFFICER',
      'PATRON',
      'COACH',
      'BOARDING_MASTER',
      'MATRON',
      'DUTY_TEACHER',
      'ATTENDANCE_CLERK'
    )
  ),
  stream_id uuid references public.classrooms (id) on delete cascade,
  department_name text,
  activity_id uuid references public.activities (id) on delete cascade,
  hostel_id uuid references public.boarding_hostels (id) on delete cascade,
  duty_date date,
  duty_label text,
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz not null default now()
);

create index if not exists idx_staff_role_assignments_lookup
  on public.staff_role_assignments (tenant_id, staff_id, role);

-- -----------------------------------------------------------------------------
-- 2. Attendance Sessions & Correction Requests
-- -----------------------------------------------------------------------------

create table if not exists public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  session_date date not null,
  type text not null default 'DAILY' check (type in ('DAILY', 'LESSON')),
  timetable_entry_id uuid references public.timetable_entries (id) on delete set null,
  status text not null default 'OPEN' check (status in ('OPEN', 'SUBMITTED', 'LOCKED')),
  version integer not null default 1,
  opened_by uuid references public.profiles (id) on delete set null,
  submitted_by uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz,
  locked_at timestamptz,
  edited_after_submit boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_attendance_sessions_daily_uq
  on public.attendance_sessions (tenant_id, classroom_id, session_date, type)
  where timetable_entry_id is null;

create unique index if not exists idx_attendance_sessions_lesson_uq
  on public.attendance_sessions (tenant_id, classroom_id, session_date, type, timetable_entry_id)
  where timetable_entry_id is not null;

create index if not exists idx_attendance_sessions_lookup
  on public.attendance_sessions (tenant_id, classroom_id, session_date desc);

alter table if exists public.student_attendance
  add column if not exists session_id uuid references public.attendance_sessions (id) on delete set null,
  add column if not exists arrival_time text,
  add column if not exists prefill_source text,
  add column if not exists version integer not null default 1;

alter table if exists public.student_attendance
  drop constraint if exists student_attendance_status_check;

alter table if exists public.student_attendance
  add constraint student_attendance_status_check
  check (status in ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'SUSPENDED'));

create table if not exists public.attendance_correction_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  session_id uuid not null references public.attendance_sessions (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (length(btrim(reason)) > 0),
  changes jsonb not null default '[]'::jsonb,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. CBC Rubrics, Assessments Versioning, Score History & Change Requests (SoD)
-- -----------------------------------------------------------------------------

create table if not exists public.rubric_scales (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);

create table if not exists public.rubric_levels (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  scale_id uuid not null references public.rubric_scales (id) on delete cascade,
  code text not null,
  label text not null,
  points integer not null check (points > 0),
  sort_order integer not null,
  unique (scale_id, code)
);

alter table if exists public.assessments
  add column if not exists mode text not null default 'NUMERIC' check (mode in ('NUMERIC', 'RUBRIC')),
  add column if not exists rubric_scale_id uuid references public.rubric_scales (id) on delete set null,
  add column if not exists status text not null default 'OPEN' check (status in ('DRAFT', 'OPEN', 'SUBMITTED', 'LOCKED')),
  add column if not exists lock_at timestamptz,
  add column if not exists submitted_at timestamptz,
  add column if not exists locked_at timestamptz,
  add column if not exists version integer not null default 1;

alter table if exists public.assessments
  drop constraint if exists assessments_type_check;

alter table if exists public.assessments
  add constraint assessments_type_check
  check (type in ('CAT', 'EXAM', 'QUIZ', 'PRACTICAL', 'ASSIGNMENT', 'PROJECT', 'OTHER'));

alter table if exists public.assessment_scores
  add column if not exists status text not null default 'SCORED' check (status in ('SCORED', 'ABSENT', 'EXCUSED', 'NOT_SAT')),
  add column if not exists rubric_level_id uuid references public.rubric_levels (id) on delete set null,
  add column if not exists version integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.assessment_score_history (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  score_id uuid not null,
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  old_score numeric(8, 2),
  new_score numeric(8, 2),
  old_status text,
  new_status text not null,
  old_rubric_level_id uuid,
  new_rubric_level_id uuid,
  changed_by uuid references public.profiles (id) on delete set null,
  reason text,
  change_request_id uuid,
  changed_at timestamptz not null default now()
);

create index if not exists idx_assessment_score_history_lookup
  on public.assessment_score_history (tenant_id, assessment_id, student_id, changed_at desc);

create or replace function private.block_score_history_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'assessment_score_history is append-only and cannot be modified or deleted';
end;
$$;

drop trigger if exists trg_assessment_score_history_immutable on public.assessment_score_history;
create trigger trg_assessment_score_history_immutable
  before update or delete on public.assessment_score_history
  for each row execute function private.block_score_history_mutation();

create table if not exists public.mark_change_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (length(btrim(reason)) > 0),
  changes jsonb not null default '[]'::jsonb,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mark_change_requests_status
  on public.mark_change_requests (tenant_id, status, created_at desc);

-- -----------------------------------------------------------------------------
-- 4. Report Remarks & Comment Bank
-- -----------------------------------------------------------------------------

create table if not exists public.report_remarks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  academic_term_id uuid references public.academic_terms (id) on delete set null,
  author_type text not null default 'CLASS_TEACHER' check (author_type in ('CLASS_TEACHER', 'SUBJECT_TEACHER', 'PRINCIPAL')),
  subject_id uuid references public.subjects (id) on delete cascade,
  author_staff_id uuid not null references public.profiles (id) on delete cascade,
  text text not null default '',
  status text not null default 'DRAFT' check (status in ('DRAFT', 'SUBMITTED', 'APPROVED', 'RETURNED')),
  review_note text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_report_remarks_uq
  on public.report_remarks (tenant_id, student_id, coalesce(academic_term_id, '00000000-0000-0000-0000-000000000000'::uuid), author_type, coalesce(subject_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table if not exists public.remark_snippets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  owner_staff_id uuid references public.profiles (id) on delete cascade,
  category text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. Planning: Schemes of Work, Lesson Plans, Work Covered
-- -----------------------------------------------------------------------------

create table if not exists public.schemes_of_work (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  grade_level_id uuid not null references public.grade_levels (id) on delete cascade,
  academic_term_id uuid references public.academic_terms (id) on delete set null,
  title text not null,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'SUBMITTED', 'APPROVED', 'RETURNED')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.scheme_weeks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  scheme_id uuid not null references public.schemes_of_work (id) on delete cascade,
  week_no integer not null check (week_no between 1 and 20),
  topic text not null,
  subtopic text,
  objectives text,
  activities text,
  resources text,
  assessment_note text,
  unique (scheme_id, week_no)
);

create table if not exists public.lesson_plans (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  scheme_week_id uuid references public.scheme_weeks (id) on delete set null,
  timetable_entry_id uuid references public.timetable_entries (id) on delete set null,
  classroom_id uuid references public.classrooms (id) on delete set null,
  subject_id uuid references public.subjects (id) on delete set null,
  plan_date date not null,
  title text not null,
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.work_covered (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  timetable_entry_id uuid references public.timetable_entries (id) on delete set null,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  scheme_week_id uuid references public.scheme_weeks (id) on delete set null,
  covered_date date not null default current_date,
  topic_covered text not null,
  notes text,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 6. Communication (Read Receipts + Guardrailed Parent Messaging) & Swaps
-- -----------------------------------------------------------------------------

create table if not exists public.notice_reads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  announcement_id uuid not null references public.portal_announcements (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  unique (announcement_id, user_id)
);

create table if not exists public.parent_message_log (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  sender_staff_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  channel text not null check (channel in ('SMS', 'EMAIL', 'IN_APP')),
  template_key text,
  body text not null,
  status text not null default 'QUEUED' check (status in ('QUEUED', 'SENT', 'FAILED', 'BLOCKED')),
  blocked_reason text,
  not_before timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_parent_message_log_sender
  on public.parent_message_log (tenant_id, sender_staff_id, created_at desc);

create table if not exists public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  requester_staff_id uuid not null references public.profiles (id) on delete cascade,
  requester_entry_id uuid not null references public.timetable_entries (id) on delete cascade,
  partner_staff_id uuid not null references public.profiles (id) on delete cascade,
  partner_entry_id uuid references public.timetable_entries (id) on delete set null,
  swap_date date not null,
  reason text,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  partner_accepted text check (partner_accepted is null or partner_accepted in ('YES', 'NO')),
  approved_by uuid references public.profiles (id) on delete set null,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 7. Staff Self-Service (Profile Extensions, Leave, Payslips, HR Documents)
-- -----------------------------------------------------------------------------

alter table if exists public.profiles
  add column if not exists phone text,
  add column if not exists residential_address text,
  add column if not exists emergency_contact_name text,
  add column if not exists emergency_contact_phone text,
  add column if not exists avatar_url text,
  add column if not exists staff_number text,
  add column if not exists job_title text,
  add column if not exists department_name text;

create table if not exists public.staff_leave_balances (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  leave_type text not null,
  allocated_days numeric(5, 1) not null default 21,
  used_days numeric(5, 1) not null default 0,
  year integer not null default extract(year from current_date)::integer,
  unique (tenant_id, staff_id, leave_type, year)
);

create table if not exists public.staff_leave_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  leave_type text not null,
  from_date date not null,
  to_date date not null,
  days_requested integer not null default 1 check (days_requested > 0),
  affected_lessons_count integer not null default 0,
  reason text not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_date >= from_date)
);

create table if not exists public.staff_payslips (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  period_label text not null,
  pay_date date not null,
  gross_pay numeric(12, 2) not null,
  deductions numeric(12, 2) not null default 0,
  net_pay numeric(12, 2) not null,
  currency text not null default 'KES',
  masked_account text not null default '****0000',
  created_at timestamptz not null default now()
);

create table if not exists public.staff_documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  category text not null,
  reference_masked text,
  issued_date date,
  expires_at date,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 8. Seed Rubric Scales & Remark Snippets Helper
-- -----------------------------------------------------------------------------

create or replace function private.seed_teacher_portal_defaults(p_tenant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_scale_4 uuid;
  v_scale_8 uuid;
begin
  insert into public.portal_settings (tenant_id)
  values (p_tenant_id)
  on conflict (tenant_id) do nothing;

  insert into public.rubric_scales (tenant_id, name)
  values (p_tenant_id, 'CBC 4-level')
  on conflict (tenant_id, name) do nothing;

  select id into v_scale_4 from public.rubric_scales where tenant_id = p_tenant_id and name = 'CBC 4-level';

  insert into public.rubric_levels (tenant_id, scale_id, code, label, points, sort_order)
  values
    (p_tenant_id, v_scale_4, 'EE', 'Exceeds Expectations', 4, 1),
    (p_tenant_id, v_scale_4, 'ME', 'Meets Expectations', 3, 2),
    (p_tenant_id, v_scale_4, 'AE', 'Approaches Expectations', 2, 3),
    (p_tenant_id, v_scale_4, 'BE', 'Below Expectations', 1, 4)
  on conflict (scale_id, code) do nothing;

  insert into public.rubric_scales (tenant_id, name)
  values (p_tenant_id, 'CBC 8-level')
  on conflict (tenant_id, name) do nothing;

  select id into v_scale_8 from public.rubric_scales where tenant_id = p_tenant_id and name = 'CBC 8-level';

  insert into public.rubric_levels (tenant_id, scale_id, code, label, points, sort_order)
  values
    (p_tenant_id, v_scale_8, 'EE1', 'Exceeds Expectations 1', 8, 1),
    (p_tenant_id, v_scale_8, 'EE2', 'Exceeds Expectations 2', 7, 2),
    (p_tenant_id, v_scale_8, 'ME1', 'Meets Expectations 1', 6, 3),
    (p_tenant_id, v_scale_8, 'ME2', 'Meets Expectations 2', 5, 4),
    (p_tenant_id, v_scale_8, 'AE1', 'Approaches Expectations 1', 4, 5),
    (p_tenant_id, v_scale_8, 'AE2', 'Approaches Expectations 2', 3, 6),
    (p_tenant_id, v_scale_8, 'BE1', 'Below Expectations 1', 2, 7),
    (p_tenant_id, v_scale_8, 'BE2', 'Below Expectations 2', 1, 8)
  on conflict (scale_id, code) do nothing;

  if not exists (select 1 from public.remark_snippets where tenant_id = p_tenant_id and owner_staff_id is null) then
    insert into public.remark_snippets (tenant_id, owner_staff_id, category, body) values
      (p_tenant_id, null, 'EXCELLENT', '{firstName} demonstrates consistent mastery in {subject} and contributes thoughtfully during classwork.'),
      (p_tenant_id, null, 'GOOD', '{firstName} shows solid understanding of {subject} concepts and maintains steady study habits.'),
      (p_tenant_id, null, 'IMPROVING', '{firstName} has made encouraging progress in {subject} this term through regular practice.'),
      (p_tenant_id, null, 'DECLINING', '{firstName} would benefit from structured revision sessions to regain earlier momentum in {subject}.'),
      (p_tenant_id, null, 'NEEDS_SUPPORT', '{firstName} requires targeted guided practice in foundational {subject} topics; extra clinic attendance is recommended.'),
      (p_tenant_id, null, 'BEHAVIOUR', '{firstName} relates respectfully with peers and follows classroom expectations reliably.'),
      (p_tenant_id, null, 'ATTENDANCE', '{firstName} attends lessons punctually and arrives prepared for daily learning activities.');
  end if;
end;
$$;

do $$
declare
  v_t uuid;
begin
  for v_t in select id from public.tenants loop
    perform private.seed_teacher_portal_defaults(v_t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 9. Server-Side Teacher Scope Helpers & Tightened RLS
-- -----------------------------------------------------------------------------

create or replace function private.is_admin_or_platform(p_tenant_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and (p.is_platform_admin = true or (p.tenant_id = p_tenant_id and p.role = 'admin'))
  );
$$;

create or replace function private.teacher_has_classroom_access(p_tenant_id uuid, p_user_id uuid, p_classroom_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    private.is_admin_or_platform(p_tenant_id, p_user_id)
    or exists (
      select 1 from public.classrooms c
      where c.id = p_classroom_id and c.tenant_id = p_tenant_id and c.class_teacher_id = p_user_id
    )
    or exists (
      select 1 from public.subject_allocations sa
      where sa.tenant_id = p_tenant_id and sa.stream_id = p_classroom_id and sa.teacher_id = p_user_id
    )
    or exists (
      select 1 from public.timetable_entries te
      where te.tenant_id = p_tenant_id and te.stream_id = p_classroom_id and te.teacher_id = p_user_id
    )
    or exists (
      select 1 from public.staff_role_assignments sra
      where sra.tenant_id = p_tenant_id
        and sra.staff_id = p_user_id
        and sra.end_date is null
        and (
          (sra.role = 'CLASS_TEACHER' and sra.stream_id = p_classroom_id)
          or sra.role in ('HOD', 'EXAMS_OFFICER', 'ATTENDANCE_CLERK')
        )
    )
    or exists (
      select 1
      from public.timetable_substitutions ts
      join public.timetable_entries te on te.id = ts.timetable_entry_id
      where ts.tenant_id = p_tenant_id
        and ts.cover_teacher_id = p_user_id
        and ts.date = (now() at time zone 'Africa/Nairobi')::date
        and ts.status = 'ASSIGNED'
        and te.stream_id = p_classroom_id
    );
$$;

create or replace function private.teacher_has_student_access(p_tenant_id uuid, p_user_id uuid, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    private.is_admin_or_platform(p_tenant_id, p_user_id)
    or exists (
      select 1
      from public.enrollments e
      where e.tenant_id = p_tenant_id
        and e.student_id = p_student_id
        and e.is_active = true
        and e.classroom_id is not null
        and private.teacher_has_classroom_access(p_tenant_id, p_user_id, e.classroom_id)
    )
    or exists (
      select 1
      from public.activity_staff act_st
      join public.activity_memberships am on am.activity_id = act_st.activity_id and am.tenant_id = act_st.tenant_id
      where act_st.tenant_id = p_tenant_id
        and act_st.profile_id = p_user_id
        and am.student_id = p_student_id
        and am.status = 'ACTIVE'
    )
    or exists (
      select 1
      from public.boarding_staff_assignments bsa
      join public.boarding_bed_allocations bba on bba.hostel_id = bsa.hostel_id and bba.tenant_id = bsa.tenant_id
      where bsa.tenant_id = p_tenant_id
        and bsa.staff_id = p_user_id
        and bsa.is_active = true
        and bba.student_id = p_student_id
        and bba.status = 'ACTIVE'
    );
$$;

create or replace function private.is_student_owner_or_guardian(p_tenant_id uuid, p_user_id uuid, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1 from public.students s
      where s.id = p_student_id and s.tenant_id = p_tenant_id and s.user_id = p_user_id
    )
    or exists (
      select 1
      from public.guardian_students gs
      join public.guardians g on g.id = gs.guardian_id
      where gs.tenant_id = p_tenant_id
        and gs.student_id = p_student_id
        and gs.access_revoked_at is null
        and g.user_id = p_user_id
    );
$$;

-- Tighten RLS on existing portal tables so out-of-scope teachers/students/guardians cannot bypass client UI
drop policy if exists portals_attendance_tenant_select on public.student_attendance;
drop policy if exists portals_attendance_staff_write on public.student_attendance;
create policy portals_attendance_scoped_select on public.student_attendance
  for select to authenticated
  using (
    private.teacher_has_classroom_access(tenant_id, auth.uid(), classroom_id)
    or private.is_student_owner_or_guardian(tenant_id, auth.uid(), student_id)
  );
create policy portals_attendance_scoped_write on public.student_attendance
  for all to authenticated
  using (private.teacher_has_classroom_access(tenant_id, auth.uid(), classroom_id))
  with check (private.teacher_has_classroom_access(tenant_id, auth.uid(), classroom_id));

drop policy if exists portals_assessments_tenant_all on public.assessments;
create policy portals_assessments_scoped_select on public.assessments
  for select to authenticated
  using (
    private.teacher_has_classroom_access(tenant_id, auth.uid(), classroom_id)
    or created_by = auth.uid()
    or (
      published = true
      and exists (
        select 1 from public.enrollments e
        where e.tenant_id = assessments.tenant_id
          and e.classroom_id = assessments.classroom_id
          and e.is_active = true
          and private.is_student_owner_or_guardian(assessments.tenant_id, auth.uid(), e.student_id)
      )
    )
  );
create policy portals_assessments_scoped_write on public.assessments
  for all to authenticated
  using (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or created_by = auth.uid()
    or private.teacher_has_classroom_access(tenant_id, auth.uid(), classroom_id)
  )
  with check (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or private.teacher_has_classroom_access(tenant_id, auth.uid(), classroom_id)
  );

drop policy if exists portals_assessment_scores_tenant_all on public.assessment_scores;
create policy portals_assessment_scores_scoped_select on public.assessment_scores
  for select to authenticated
  using (
    private.is_student_owner_or_guardian(tenant_id, auth.uid(), student_id)
    or exists (
      select 1 from public.assessments a
      where a.id = assessment_scores.assessment_id
        and (a.created_by = auth.uid() or private.teacher_has_classroom_access(a.tenant_id, auth.uid(), a.classroom_id))
    )
  );
create policy portals_assessment_scores_scoped_write on public.assessment_scores
  for all to authenticated
  using (
    exists (
      select 1 from public.assessments a
      where a.id = assessment_scores.assessment_id
        and (
          private.is_admin_or_platform(a.tenant_id, auth.uid())
          or a.created_by = auth.uid()
          or private.teacher_has_classroom_access(a.tenant_id, auth.uid(), a.classroom_id)
        )
    )
  )
  with check (
    exists (
      select 1 from public.assessments a
      where a.id = assessment_scores.assessment_id
        and (
          private.is_admin_or_platform(a.tenant_id, auth.uid())
          or a.created_by = auth.uid()
          or private.teacher_has_classroom_access(a.tenant_id, auth.uid(), a.classroom_id)
        )
    )
  );

drop policy if exists portals_behavior_tenant_all on public.student_behavior_notes;
create policy portals_behavior_scoped_select on public.student_behavior_notes
  for select to authenticated
  using (
    private.teacher_has_student_access(tenant_id, auth.uid(), student_id)
    or private.is_student_owner_or_guardian(tenant_id, auth.uid(), student_id)
  );
create policy portals_behavior_scoped_write on public.student_behavior_notes
  for all to authenticated
  using (private.teacher_has_student_access(tenant_id, auth.uid(), student_id))
  with check (private.teacher_has_student_access(tenant_id, auth.uid(), student_id));

-- Enable RLS & tenant/owner policies for all new tables
do $$
declare
  v_tbl text;
  v_tbls text[] := array[
    'portal_settings',
    'staff_role_assignments',
    'attendance_sessions',
    'attendance_correction_requests',
    'rubric_scales',
    'rubric_levels',
    'assessment_score_history',
    'mark_change_requests',
    'report_remarks',
    'remark_snippets',
    'schemes_of_work',
    'scheme_weeks',
    'lesson_plans',
    'work_covered',
    'notice_reads',
    'parent_message_log',
    'swap_requests',
    'staff_leave_balances',
    'staff_leave_requests',
    'staff_payslips',
    'staff_documents'
  ];
begin
  foreach v_tbl in array v_tbls loop
    execute format('alter table public.%I enable row level security;', v_tbl);
    execute format('drop policy if exists %I_tenant_scoped on public.%I;', v_tbl, v_tbl);
    execute format($p$
      create policy %I_tenant_scoped on public.%I
      for all to authenticated
      using (
        exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and (p.is_platform_admin = true or p.tenant_id = %I.tenant_id)
        )
      )
      with check (
        exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and (p.is_platform_admin = true or p.tenant_id = %I.tenant_id)
        )
      );
    $p$, v_tbl, v_tbl, v_tbl, v_tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated;', v_tbl);
  end loop;
end $$;

-- Strict owner-only isolation on staff payslips, leave & documents (admins still access via is_admin_or_platform)
drop policy if exists staff_payslips_tenant_scoped on public.staff_payslips;
create policy staff_payslips_owner_only on public.staff_payslips
  for select to authenticated
  using (staff_id = auth.uid() or private.is_admin_or_platform(tenant_id, auth.uid()));

drop policy if exists staff_leave_balances_tenant_scoped on public.staff_leave_balances;
create policy staff_leave_balances_owner_only on public.staff_leave_balances
  for select to authenticated
  using (staff_id = auth.uid() or private.is_admin_or_platform(tenant_id, auth.uid()));

drop policy if exists staff_leave_requests_tenant_scoped on public.staff_leave_requests;
create policy staff_leave_requests_owner_rw on public.staff_leave_requests
  for all to authenticated
  using (staff_id = auth.uid() or private.is_admin_or_platform(tenant_id, auth.uid()))
  with check (staff_id = auth.uid() or private.is_admin_or_platform(tenant_id, auth.uid()));

drop policy if exists staff_documents_tenant_scoped on public.staff_documents;
create policy staff_documents_owner_only on public.staff_documents
  for select to authenticated
  using (staff_id = auth.uid() or private.is_admin_or_platform(tenant_id, auth.uid()));

-- -----------------------------------------------------------------------------
-- 10. Authoritative RPCs (Scope, Attendance Session, Marks Upsert, Change Requests,
--     Messaging Guardrails, Swaps, Self-Service + Audit Logging)
-- -----------------------------------------------------------------------------

create or replace function public.upsert_assessment_scores(
  p_tenant_id uuid,
  p_assessment_id uuid,
  p_rows jsonb,
  p_via text default 'GRID',
  p_reason text default null,
  p_change_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_assessment public.assessments%rowtype;
  v_row jsonb;
  v_student_id uuid;
  v_raw_score text;
  v_score numeric(8, 2);
  v_status text;
  v_rubric_level_id uuid;
  v_comment text;
  v_base_version integer;
  v_existing public.assessment_scores%rowtype;
  v_found_existing boolean;
  v_enrolled boolean;
  v_valid_level boolean;
  v_grade_symbol text;
  v_pct numeric;
  v_new_id uuid;
  v_new_version integer;
  v_results jsonb := '[]'::jsonb;
  v_saved_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'UNAUTHORIZED: Sign in required';
  end if;

  select * into v_assessment
  from public.assessments
  where id = p_assessment_id and tenant_id = p_tenant_id;

  if not found then
    raise exception 'NOT_FOUND: Assessment not found';
  end if;

  if not (
    private.is_admin_or_platform(p_tenant_id, v_user_id)
    or v_assessment.created_by = v_user_id
    or private.teacher_has_classroom_access(p_tenant_id, v_user_id, v_assessment.classroom_id)
  ) then
    raise exception 'NOT_FOUND: Assessment not in your scope';
  end if;

  if coalesce(p_via, 'GRID') <> 'CHANGE_REQUEST' then
    if v_assessment.status = 'LOCKED' or (v_assessment.lock_at is not null and v_assessment.lock_at <= now()) then
      raise exception 'MARKS_LOCKED: Assessment is locked. Submit a mark change request.';
    end if;
  end if;

  for v_row in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    v_student_id := (v_row->>'student_id')::uuid;
    v_status := coalesce(nullif(btrim(v_row->>'status'), ''), 'SCORED');
    v_comment := nullif(btrim(v_row->>'comment'), '');
    v_base_version := case when v_row ? 'base_version' and v_row->>'base_version' is not null then (v_row->>'base_version')::integer else null end;

    select exists (
      select 1 from public.enrollments e
      where e.tenant_id = p_tenant_id
        and e.classroom_id = v_assessment.classroom_id
        and e.student_id = v_student_id
        and e.is_active = true
    ) into v_enrolled;

    if not v_enrolled then
      v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'INVALID', 'error', 'STUDENT_NOT_IN_CLASS');
      continue;
    end if;

    v_score := null;
    v_rubric_level_id := null;
    v_grade_symbol := null;

    if v_status not in ('SCORED', 'ABSENT', 'EXCUSED', 'NOT_SAT') then
      v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'INVALID', 'error', 'INVALID_STATE');
      continue;
    end if;

    if v_status = 'SCORED' then
      if v_assessment.mode = 'NUMERIC' then
        v_raw_score := nullif(btrim(coalesce(v_row->>'score', '')), '');
        if v_raw_score is null then
          v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'INVALID', 'error', 'SCORE_REQUIRED');
          continue;
        end if;
        if v_raw_score !~ '^\d+(\.\d{1,2})?$' then
          v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'INVALID', 'error', 'INVALID_NUMBER');
          continue;
        end if;
        v_score := v_raw_score::numeric(8, 2);
        if v_score < 0 or v_score > v_assessment.max_score then
          v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'INVALID', 'error', 'OUT_OF_RANGE');
          continue;
        end if;
        v_pct := case when v_assessment.max_score > 0 then (v_score / v_assessment.max_score) * 100 else 0 end;
        select gb.symbol into v_grade_symbol
        from public.grade_boundaries gb
        where gb.tenant_id = p_tenant_id and v_pct >= gb.min_score and v_pct <= gb.max_score
        order by gb.min_score desc
        limit 1;
        if v_grade_symbol is null then
          v_grade_symbol := case
            when v_pct >= 90 then 'A*'
            when v_pct >= 80 then 'A'
            when v_pct >= 70 then 'B'
            when v_pct >= 60 then 'C'
            when v_pct >= 50 then 'D'
            else 'E'
          end;
        end if;
      else
        if nullif(btrim(coalesce(v_row->>'rubric_level_id', '')), '') is null then
          v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'INVALID', 'error', 'INVALID_LEVEL');
          continue;
        end if;
        v_rubric_level_id := (v_row->>'rubric_level_id')::uuid;
        select exists (
          select 1 from public.rubric_levels rl
          where rl.id = v_rubric_level_id and rl.scale_id = v_assessment.rubric_scale_id
        ) into v_valid_level;
        if not v_valid_level then
          v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'INVALID', 'error', 'INVALID_LEVEL');
          continue;
        end if;
        select rl.code into v_grade_symbol from public.rubric_levels rl where rl.id = v_rubric_level_id;
      end if;
    end if;

    select * into v_existing
    from public.assessment_scores
    where assessment_id = p_assessment_id and student_id = v_student_id
    for update;
    v_found_existing := found;

    if v_found_existing and v_base_version is not null and v_base_version <> v_existing.version then
      v_results := v_results || jsonb_build_object(
        'student_id', v_student_id,
        'result', 'CONFLICT',
        'server', jsonb_build_object(
          'score', v_existing.score,
          'status', v_existing.status,
          'rubric_level_id', v_existing.rubric_level_id,
          'version', v_existing.version
        )
      );
      continue;
    end if;

    if v_found_existing
       and v_existing.score is not distinct from v_score
       and v_existing.status = v_status
       and v_existing.rubric_level_id is not distinct from v_rubric_level_id
       and v_existing.remarks is not distinct from coalesce(v_comment, v_existing.remarks) then
      v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'UNCHANGED', 'version', v_existing.version);
      continue;
    end if;

    if v_found_existing then
      v_new_version := v_existing.version + 1;
      v_new_id := v_existing.id;
      update public.assessment_scores
      set
        score = v_score,
        status = v_status,
        rubric_level_id = v_rubric_level_id,
        grade_symbol = v_grade_symbol,
        remarks = coalesce(v_comment, v_existing.remarks),
        version = v_new_version,
        graded_by = v_user_id,
        graded_at = now(),
        updated_at = now()
      where id = v_existing.id;
    else
      v_new_version := 1;
      insert into public.assessment_scores (
        tenant_id, assessment_id, student_id, score, status, rubric_level_id,
        grade_symbol, remarks, version, graded_by, graded_at, updated_at
      ) values (
        p_tenant_id, p_assessment_id, v_student_id, v_score, v_status, v_rubric_level_id,
        v_grade_symbol, v_comment, v_new_version, v_user_id, now(), now()
      ) returning id into v_new_id;
    end if;

    insert into public.assessment_score_history (
      tenant_id, score_id, assessment_id, student_id,
      old_score, new_score, old_status, new_status,
      old_rubric_level_id, new_rubric_level_id,
      changed_by, reason, change_request_id
    ) values (
      p_tenant_id, v_new_id, p_assessment_id, v_student_id,
      case when v_found_existing then v_existing.score else null end,
      v_score,
      case when v_found_existing then v_existing.status else null end,
      v_status,
      case when v_found_existing then v_existing.rubric_level_id else null end,
      v_rubric_level_id,
      v_user_id, p_reason, p_change_request_id
    );

    v_saved_count := v_saved_count + 1;
    v_results := v_results || jsonb_build_object('student_id', v_student_id, 'result', 'SAVED', 'version', v_new_version);
  end loop;

  if v_assessment.status = 'DRAFT' and v_saved_count > 0 then
    update public.assessments set status = 'OPEN', updated_at = now() where id = p_assessment_id;
  end if;

  if v_saved_count > 0 then
    insert into public.audit_logs (tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values)
    values (
      p_tenant_id,
      v_assessment.branch_id,
      v_user_id,
      'MARKS_SAVED',
      'assessment',
      p_assessment_id,
      jsonb_build_object('saved_count', v_saved_count, 'via', coalesce(p_via, 'GRID'))
    );
  end if;

  return jsonb_build_object('results', v_results);
end;
$$;

create or replace function public.review_mark_change_request(
  p_tenant_id uuid,
  p_request_id uuid,
  p_decision text,
  p_review_note text default null
)
returns public.mark_change_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_req public.mark_change_requests%rowtype;
begin
  if v_user_id is null then
    raise exception 'UNAUTHORIZED';
  end if;

  select * into v_req
  from public.mark_change_requests
  where id = p_request_id and tenant_id = p_tenant_id
  for update;

  if not found then
    raise exception 'NOT_FOUND: Change request not found';
  end if;

  if v_req.status <> 'PENDING' then
    raise exception 'INVALID_STATE: Request already processed';
  end if;

  if v_req.requested_by = v_user_id then
    raise exception 'SOD_VIOLATION: Requester cannot approve or reject their own mark change request';
  end if;

  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception 'INVALID_STATE: Decision must be APPROVED or REJECTED';
  end if;

  if p_decision = 'APPROVED' then
    perform public.upsert_assessment_scores(
      p_tenant_id,
      v_req.assessment_id,
      v_req.changes,
      'CHANGE_REQUEST',
      v_req.reason,
      v_req.id
    );
  end if;

  update public.mark_change_requests
  set
    status = p_decision,
    reviewed_by = v_user_id,
    reviewed_at = now(),
    review_note = p_review_note,
    updated_at = now()
  where id = v_req.id
  returning * into v_req;

  insert into public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, new_values)
  values (
    p_tenant_id,
    v_user_id,
    case when p_decision = 'APPROVED' then 'MARK_CHANGE_APPROVED' else 'MARK_CHANGE_REJECTED' end,
    'mark_change_request',
    v_req.id,
    jsonb_build_object('assessment_id', v_req.assessment_id, 'review_note', p_review_note)
  );

  return v_req;
end;
$$;

grant execute on function public.upsert_assessment_scores(uuid, uuid, jsonb, text, text, uuid) to authenticated;
grant execute on function public.review_mark_change_request(uuid, uuid, text, text) to authenticated;

notify pgrst, 'reload schema';

commit;
