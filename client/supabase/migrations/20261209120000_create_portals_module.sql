-- Teacher, Parent & Student Portals Schema Migration
-- Adds student user linking, daily attendance registers, assessments & scores,
-- homework assignments & submissions, pastoral/behaviour notes, and portal notices.

begin;

alter table if exists public.students
  add column if not exists user_id uuid references auth.users (id) on delete set null;

create unique index if not exists idx_students_tenant_user_unique
  on public.students (tenant_id, user_id)
  where user_id is not null;

-- 1. Daily Student Attendance Register
create table if not exists public.student_attendance (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  academic_term_id uuid references public.academic_terms (id) on delete set null,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
  remarks text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, classroom_id, student_id, attendance_date)
);

create index if not exists idx_student_attendance_lookup
  on public.student_attendance (tenant_id, classroom_id, attendance_date);
create index if not exists idx_student_attendance_student
  on public.student_attendance (tenant_id, student_id, attendance_date desc);

-- 2. Assessments & Gradebook Scores
create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  academic_term_id uuid references public.academic_terms (id) on delete set null,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null,
  type text not null check (type in ('CAT', 'EXAM', 'QUIZ', 'PRACTICAL', 'ASSIGNMENT')),
  max_score numeric(8, 2) not null default 100 check (max_score > 0),
  weight_percent numeric(5, 2) not null default 20 check (weight_percent >= 0 and weight_percent <= 100),
  due_date date,
  published boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assessments_scope
  on public.assessments (tenant_id, classroom_id, subject_id);

create table if not exists public.assessment_scores (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  score numeric(8, 2) check (score >= 0),
  grade_symbol text,
  remarks text,
  graded_by uuid references public.profiles (id) on delete set null,
  graded_at timestamptz not null default now(),
  unique (assessment_id, student_id)
);

create index if not exists idx_assessment_scores_student
  on public.assessment_scores (tenant_id, student_id);

-- 3. Class Assignments & Student Submissions
create table if not exists public.class_assignments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  academic_term_id uuid references public.academic_terms (id) on delete set null,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null,
  instructions text not null default '',
  due_date date not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'CLOSED')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_class_assignments_scope
  on public.class_assignments (tenant_id, classroom_id, due_date);

create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  assignment_id uuid not null references public.class_assignments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  status text not null default 'PENDING' check (status in ('PENDING', 'SUBMITTED', 'REVIEWED')),
  submission_note text,
  submitted_at timestamptz,
  teacher_feedback text,
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);

create index if not exists idx_assignment_submissions_student
  on public.assignment_submissions (tenant_id, student_id);

-- 4. Student Behaviour & Pastoral Notes
create table if not exists public.student_behavior_notes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  student_id uuid not null references public.students (id) on delete cascade,
  recorded_by uuid references public.profiles (id) on delete set null,
  recorded_by_name text,
  category text not null check (category in ('COMMENDATION', 'CONDUCT', 'PASTORAL')),
  title text not null,
  notes text not null,
  incident_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists idx_student_behavior_notes_student
  on public.student_behavior_notes (tenant_id, student_id, incident_date desc);

-- 5. Portal Announcements & Class Notices
create table if not exists public.portal_announcements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  target_audience text not null check (target_audience in ('ALL', 'TEACHERS', 'PARENTS', 'STUDENTS', 'CLASSROOM')),
  classroom_id uuid references public.classrooms (id) on delete set null,
  title text not null,
  body text not null,
  priority text not null default 'NORMAL' check (priority in ('NORMAL', 'IMPORTANT')),
  published_by uuid references public.profiles (id) on delete set null,
  published_by_name text,
  created_at timestamptz not null default now()
);

create index if not exists idx_portal_announcements_tenant
  on public.portal_announcements (tenant_id, created_at desc);

-- RLS Policies (tenant-scoped + student/guardian safe access)
alter table public.student_attendance enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_scores enable row level security;
alter table public.class_assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.student_behavior_notes enable row level security;
alter table public.portal_announcements enable row level security;

drop policy if exists portals_attendance_tenant_select on public.student_attendance;
create policy portals_attendance_tenant_select on public.student_attendance
  for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = student_attendance.tenant_id)
    )
  );

drop policy if exists portals_attendance_staff_write on public.student_attendance;
create policy portals_attendance_staff_write on public.student_attendance
  for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = student_attendance.tenant_id)
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = student_attendance.tenant_id)
    )
  );

drop policy if exists portals_assessments_tenant_all on public.assessments;
create policy portals_assessments_tenant_all on public.assessments
  for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = assessments.tenant_id)
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = assessments.tenant_id)
    )
  );

drop policy if exists portals_assessment_scores_tenant_all on public.assessment_scores;
create policy portals_assessment_scores_tenant_all on public.assessment_scores
  for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = assessment_scores.tenant_id)
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = assessment_scores.tenant_id)
    )
  );

drop policy if exists portals_assignments_tenant_all on public.class_assignments;
create policy portals_assignments_tenant_all on public.class_assignments
  for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = class_assignments.tenant_id)
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = class_assignments.tenant_id)
    )
  );

drop policy if exists portals_submissions_tenant_all on public.assignment_submissions;
create policy portals_submissions_tenant_all on public.assignment_submissions
  for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = assignment_submissions.tenant_id)
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = assignment_submissions.tenant_id)
    )
  );

drop policy if exists portals_behavior_tenant_all on public.student_behavior_notes;
create policy portals_behavior_tenant_all on public.student_behavior_notes
  for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = student_behavior_notes.tenant_id)
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = student_behavior_notes.tenant_id)
    )
  );

drop policy if exists portals_announcements_tenant_all on public.portal_announcements;
create policy portals_announcements_tenant_all on public.portal_announcements
  for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = portal_announcements.tenant_id)
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_platform_admin or p.tenant_id = portal_announcements.tenant_id)
    )
  );

grant select, insert, update, delete on table
  public.student_attendance,
  public.assessments,
  public.assessment_scores,
  public.class_assignments,
  public.assignment_submissions,
  public.student_behavior_notes,
  public.portal_announcements
to authenticated;

notify pgrst, 'reload schema';

commit;
