-- =============================================================================
-- Darasa360 — Teacher Portal Workflow Parity Upgrade
-- Adds:
--   1. CBC Multi-Topic Schemes (`scheme_topics`) + Scheme ARCHIVED status
--   2. Guided 6-Step Lesson Plans (`lesson_plans` extensions + `lesson_plan_reviews`)
--   3. Post-Lesson Delivery & Carry-Forward (`work_covered` extensions)
--   4. Teacher Teaching Notes & Resource Sharing (`teaching_notes`)
--   5. Multi-Class Exam Sessions (`exam_sessions` + `assessments.exam_session_id`)
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Extend schemes_of_work & add CBC multi-topic `scheme_topics`
-- -----------------------------------------------------------------------------

do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
  from pg_constraint
  where conrelid = 'public.schemes_of_work'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%status%';
  if v_constraint is not null then
    execute format('alter table public.schemes_of_work drop constraint %I', v_constraint);
  end if;
end $$;

alter table public.schemes_of_work
  add constraint schemes_of_work_status_check
  check (status in ('DRAFT', 'SUBMITTED', 'APPROVED', 'ARCHIVED', 'RETURNED'));

create table if not exists public.scheme_topics (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  scheme_id uuid not null references public.schemes_of_work (id) on delete cascade,
  week_no integer not null check (week_no between 1 and 20),
  order_in_week integer not null default 1 check (order_in_week >= 1),
  lessons_allocated integer not null default 1 check (lessons_allocated between 1 and 20),
  strand text,
  sub_strand text,
  topic text not null,
  specific_learning_outcomes text,
  suggested_activities text,
  resources text,
  assessment_method text,
  delivery_status text not null default 'PLANNED'
    check (delivery_status in ('PLANNED', 'IN_PROGRESS', 'COVERED', 'MOVED', 'SKIPPED')),
  status_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_scheme_topics_scheme_week
  on public.scheme_topics (tenant_id, scheme_id, week_no, order_in_week);

-- -----------------------------------------------------------------------------
-- 2. Extend lesson_plans & add append-only lesson_plan_reviews
-- -----------------------------------------------------------------------------

alter table public.lesson_plans
  add column if not exists scheme_topic_id uuid references public.scheme_topics (id) on delete set null,
  add column if not exists duration_minutes integer not null default 40 check (duration_minutes between 10 and 240),
  add column if not exists status text not null default 'DRAFT'
    check (status in ('DRAFT', 'SUBMITTED', 'APPROVED', 'RETURNED')),
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_note text;

create index if not exists idx_lesson_plans_teacher_date
  on public.lesson_plans (tenant_id, teacher_id, plan_date);

create table if not exists public.lesson_plan_reviews (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lesson_plan_id uuid not null references public.lesson_plans (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  action text not null check (action in ('CREATED', 'UPDATED', 'SUBMITTED', 'APPROVED', 'RETURNED')),
  comment text,
  created_at timestamptz not null default now()
);

create index if not exists idx_lesson_plan_reviews_plan
  on public.lesson_plan_reviews (tenant_id, lesson_plan_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 3. Extend work_covered for structured delivery reflection & carry-forward
-- -----------------------------------------------------------------------------

alter table public.work_covered
  add column if not exists lesson_plan_id uuid references public.lesson_plans (id) on delete set null,
  add column if not exists scheme_topic_id uuid references public.scheme_topics (id) on delete set null,
  add column if not exists outcome_status text not null default 'TAUGHT'
    check (outcome_status in ('TAUGHT', 'PARTLY_TAUGHT', 'NOT_TAUGHT')),
  add column if not exists learners_present integer check (learners_present is null or learners_present >= 0),
  add column if not exists learners_achieved integer check (learners_achieved is null or learners_achieved >= 0),
  add column if not exists challenges text,
  add column if not exists follow_up text,
  add column if not exists carry_forward boolean not null default false,
  add column if not exists carried_from_id uuid references public.work_covered (id) on delete set null;

create index if not exists idx_work_covered_teacher_date
  on public.work_covered (tenant_id, teacher_id, covered_date desc);

-- -----------------------------------------------------------------------------
-- 4. Teacher Teaching Notes & Shared Resources
-- -----------------------------------------------------------------------------

create table if not exists public.teaching_notes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  classroom_id uuid references public.classrooms (id) on delete set null,
  subject_id uuid references public.subjects (id) on delete set null,
  title text not null,
  body text not null,
  resource_url text check (resource_url is null or resource_url ~* '^https?://'),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_teaching_notes_scope
  on public.teaching_notes (tenant_id, teacher_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 5. Multi-Class Exam Sessions + Assessment link
-- -----------------------------------------------------------------------------

create table if not exists public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  academic_term_id uuid references public.academic_terms (id) on delete set null,
  title text not null,
  template_key text not null default 'END_OF_TERM',
  total_marks numeric(8, 2) not null default 100 check (total_marks > 0),
  pass_mark numeric(8, 2) not null default 40 check (pass_mark >= 0),
  grading_scale_id text,
  start_date date not null,
  end_date date not null,
  daily_start_time text not null default '08:00',
  daily_end_time text not null default '16:00',
  exam_days text[] not null default array['MON', 'TUE', 'WED', 'THU', 'FRI']::text[],
  classroom_ids uuid[] not null default array[]::uuid[],
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (pass_mark <= total_marks)
);

alter table public.assessments
  add column if not exists exam_session_id uuid references public.exam_sessions (id) on delete set null;

create index if not exists idx_assessments_exam_session
  on public.assessments (tenant_id, exam_session_id);

-- -----------------------------------------------------------------------------
-- 6. RLS Policies & Grants
-- -----------------------------------------------------------------------------

alter table public.scheme_topics enable row level security;
alter table public.lesson_plan_reviews enable row level security;
alter table public.teaching_notes enable row level security;
alter table public.exam_sessions enable row level security;

drop policy if exists scheme_topics_tenant_read on public.scheme_topics;
create policy scheme_topics_tenant_read on public.scheme_topics
  for select to authenticated
  using (tenant_id = (select tenant_id from public.profiles where id = auth.uid()));

drop policy if exists scheme_topics_owner_write on public.scheme_topics;
create policy scheme_topics_owner_write on public.scheme_topics
  for all to authenticated
  using (
    tenant_id = (select tenant_id from public.profiles where id = auth.uid())
    and exists (
      select 1 from public.schemes_of_work sw
      where sw.id = scheme_topics.scheme_id
        and (
          sw.teacher_id = auth.uid()
          or exists (
            select 1 from public.profiles p
            where p.id = auth.uid() and (p.is_platform_admin or p.role = 'admin')
          )
        )
    )
  )
  with check (
    tenant_id = (select tenant_id from public.profiles where id = auth.uid())
  );

drop policy if exists lesson_plan_reviews_tenant_read on public.lesson_plan_reviews;
create policy lesson_plan_reviews_tenant_read on public.lesson_plan_reviews
  for select to authenticated
  using (tenant_id = (select tenant_id from public.profiles where id = auth.uid()));

drop policy if exists lesson_plan_reviews_insert on public.lesson_plan_reviews;
create policy lesson_plan_reviews_insert on public.lesson_plan_reviews
  for insert to authenticated
  with check (
    tenant_id = (select tenant_id from public.profiles where id = auth.uid())
    and actor_id = auth.uid()
    and (
      action in ('CREATED', 'UPDATED', 'SUBMITTED')
      or (
        action in ('APPROVED', 'RETURNED')
        and exists (
          select 1 from public.lesson_plans lp
          where lp.id = lesson_plan_reviews.lesson_plan_id
            and lp.teacher_id <> auth.uid()
        )
      )
    )
  );

drop policy if exists teaching_notes_tenant_read on public.teaching_notes;
create policy teaching_notes_tenant_read on public.teaching_notes
  for select to authenticated
  using (tenant_id = (select tenant_id from public.profiles where id = auth.uid()));

drop policy if exists teaching_notes_owner_write on public.teaching_notes;
create policy teaching_notes_owner_write on public.teaching_notes
  for all to authenticated
  using (
    tenant_id = (select tenant_id from public.profiles where id = auth.uid())
    and teacher_id = auth.uid()
  )
  with check (
    tenant_id = (select tenant_id from public.profiles where id = auth.uid())
    and teacher_id = auth.uid()
  );

drop policy if exists exam_sessions_tenant_read on public.exam_sessions;
create policy exam_sessions_tenant_read on public.exam_sessions
  for select to authenticated
  using (tenant_id = (select tenant_id from public.profiles where id = auth.uid()));

drop policy if exists exam_sessions_staff_write on public.exam_sessions;
create policy exam_sessions_staff_write on public.exam_sessions
  for all to authenticated
  using (tenant_id = (select tenant_id from public.profiles where id = auth.uid()))
  with check (
    tenant_id = (select tenant_id from public.profiles where id = auth.uid())
    and created_by = auth.uid()
  );

grant select, insert, update, delete on public.scheme_topics to authenticated;
grant select, insert on public.lesson_plan_reviews to authenticated;
grant select, insert, update, delete on public.teaching_notes to authenticated;
grant select, insert, update, delete on public.exam_sessions to authenticated;

notify pgrst, 'reload schema';

commit;
