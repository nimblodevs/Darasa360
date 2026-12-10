-- =============================================================================
-- Darasa360 — Harden Teacher Planning, Teaching Notes & Exam Session RLS
-- Also adds assessments.exam_time for per-paper exam slot scheduling
-- =============================================================================

begin;

-- 1. Add optional exam_time column for per-paper exam slot scheduling
alter table public.assessments
  add column if not exists exam_time text;

-- 2. Staff & HOD/Reviewer helper functions
create or replace function private.is_tenant_staff(p_tenant_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    private.is_admin_or_platform(p_tenant_id, p_user_id)
    or exists (
      select 1 from public.user_branch_roles ubr
      where ubr.tenant_id = p_tenant_id and ubr.user_id = p_user_id
    )
    or exists (
      select 1 from public.staff_role_assignments sra
      where sra.tenant_id = p_tenant_id
        and sra.staff_id = p_user_id
        and (sra.end_date is null or sra.end_date >= current_date)
    )
    or exists (
      select 1 from public.subject_allocations sa
      where sa.tenant_id = p_tenant_id and sa.teacher_id = p_user_id
    )
    or exists (
      select 1 from public.timetable_entries te
      where te.tenant_id = p_tenant_id and te.teacher_id = p_user_id
    )
    or exists (
      select 1 from public.classrooms c
      where c.tenant_id = p_tenant_id and c.class_teacher_id = p_user_id
    )
    or (
      exists (
        select 1 from public.profiles p
        where p.id = p_user_id and p.tenant_id = p_tenant_id and p.is_active = true
      )
      and not exists (
        select 1 from public.students s
        where s.tenant_id = p_tenant_id and s.user_id = p_user_id
      )
      and not exists (
        select 1 from public.guardians g
        where g.tenant_id = p_tenant_id and g.user_id = p_user_id
      )
    );
$$;

create or replace function private.is_hod_or_reviewer(p_tenant_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    private.is_admin_or_platform(p_tenant_id, p_user_id)
    or exists (
      select 1 from public.staff_role_assignments sra
      where sra.tenant_id = p_tenant_id
        and sra.staff_id = p_user_id
        and (sra.end_date is null or sra.end_date >= current_date)
        and sra.role in ('HOD', 'EXAMS_OFFICER')
    );
$$;

-- 3. Tighten schemes_of_work RLS (staff read, owner/HOD/admin write)
drop policy if exists schemes_of_work_tenant_scoped on public.schemes_of_work;
drop policy if exists schemes_of_work_staff_read on public.schemes_of_work;
drop policy if exists schemes_of_work_staff_write on public.schemes_of_work;

create policy schemes_of_work_staff_read on public.schemes_of_work
  for select to authenticated
  using (private.is_tenant_staff(tenant_id, auth.uid()));

create policy schemes_of_work_staff_write on public.schemes_of_work
  for all to authenticated
  using (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (
      private.is_tenant_staff(tenant_id, auth.uid())
      and (teacher_id = auth.uid() or private.is_hod_or_reviewer(tenant_id, auth.uid()))
    )
  )
  with check (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (
      private.is_tenant_staff(tenant_id, auth.uid())
      and (teacher_id = auth.uid() or private.is_hod_or_reviewer(tenant_id, auth.uid()))
    )
  );

-- 4. Tighten lesson_plans RLS (staff read, teacher owns draft/submission, peer HOD/admin reviews)
drop policy if exists lesson_plans_tenant_scoped on public.lesson_plans;
drop policy if exists lesson_plans_staff_read on public.lesson_plans;
drop policy if exists lesson_plans_staff_insert on public.lesson_plans;
drop policy if exists lesson_plans_staff_update on public.lesson_plans;
drop policy if exists lesson_plans_staff_delete on public.lesson_plans;

create policy lesson_plans_staff_read on public.lesson_plans
  for select to authenticated
  using (private.is_tenant_staff(tenant_id, auth.uid()));

create policy lesson_plans_staff_insert on public.lesson_plans
  for insert to authenticated
  with check (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (private.is_tenant_staff(tenant_id, auth.uid()) and teacher_id = auth.uid())
  );

create policy lesson_plans_staff_update on public.lesson_plans
  for update to authenticated
  using (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (private.is_tenant_staff(tenant_id, auth.uid()) and teacher_id = auth.uid())
    or (private.is_hod_or_reviewer(tenant_id, auth.uid()) and teacher_id <> auth.uid())
  )
  with check (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (private.is_tenant_staff(tenant_id, auth.uid()) and teacher_id = auth.uid())
    or (private.is_hod_or_reviewer(tenant_id, auth.uid()) and teacher_id <> auth.uid())
  );

create policy lesson_plans_staff_delete on public.lesson_plans
  for delete to authenticated
  using (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (private.is_tenant_staff(tenant_id, auth.uid()) and teacher_id = auth.uid() and status = 'DRAFT')
  );

-- 5. Tighten lesson_plan_reviews RLS (HOD/Exams Officer/Admin required for APPROVED/RETURNED + SoD)
drop policy if exists lesson_plan_reviews_tenant_read on public.lesson_plan_reviews;
drop policy if exists lesson_plan_reviews_insert on public.lesson_plan_reviews;

create policy lesson_plan_reviews_tenant_read on public.lesson_plan_reviews
  for select to authenticated
  using (private.is_tenant_staff(tenant_id, auth.uid()));

create policy lesson_plan_reviews_insert on public.lesson_plan_reviews
  for insert to authenticated
  with check (
    private.is_tenant_staff(tenant_id, auth.uid())
    and actor_id = auth.uid()
    and (
      (
        action in ('CREATED', 'UPDATED', 'SUBMITTED')
        and (
          private.is_admin_or_platform(tenant_id, auth.uid())
          or exists (
            select 1 from public.lesson_plans lp
            where lp.id = lesson_plan_reviews.lesson_plan_id
              and lp.tenant_id = lesson_plan_reviews.tenant_id
              and lp.teacher_id = auth.uid()
          )
        )
      )
      or (
        action in ('APPROVED', 'RETURNED')
        and private.is_hod_or_reviewer(tenant_id, auth.uid())
        and exists (
          select 1 from public.lesson_plans lp
          where lp.id = lesson_plan_reviews.lesson_plan_id
            and lp.tenant_id = lesson_plan_reviews.tenant_id
            and lp.teacher_id <> auth.uid()
        )
      )
    )
  );

-- 6. Tighten teaching_notes RLS (staff read + scoped published student/guardian read; staff owner write)
drop policy if exists teaching_notes_tenant_read on public.teaching_notes;
drop policy if exists teaching_notes_owner_write on public.teaching_notes;

create policy teaching_notes_tenant_read on public.teaching_notes
  for select to authenticated
  using (
    private.is_tenant_staff(tenant_id, auth.uid())
    or (
      published = true
      and (
        (
          classroom_id is null
          and exists (
            select 1 from public.enrollments e
            where e.tenant_id = teaching_notes.tenant_id
              and e.is_active = true
              and private.is_student_owner_or_guardian(teaching_notes.tenant_id, auth.uid(), e.student_id)
          )
        )
        or (
          classroom_id is not null
          and exists (
            select 1 from public.enrollments e
            where e.tenant_id = teaching_notes.tenant_id
              and e.classroom_id = teaching_notes.classroom_id
              and e.is_active = true
              and private.is_student_owner_or_guardian(teaching_notes.tenant_id, auth.uid(), e.student_id)
          )
        )
      )
    )
  );

create policy teaching_notes_owner_write on public.teaching_notes
  for all to authenticated
  using (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (private.is_tenant_staff(tenant_id, auth.uid()) and teacher_id = auth.uid())
  )
  with check (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (private.is_tenant_staff(tenant_id, auth.uid()) and teacher_id = auth.uid())
  );

-- 7. Tighten exam_sessions RLS (staff read, staff creator / HOD / admin write)
drop policy if exists exam_sessions_tenant_read on public.exam_sessions;
drop policy if exists exam_sessions_staff_write on public.exam_sessions;

create policy exam_sessions_tenant_read on public.exam_sessions
  for select to authenticated
  using (private.is_tenant_staff(tenant_id, auth.uid()));

create policy exam_sessions_staff_write on public.exam_sessions
  for all to authenticated
  using (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (
      private.is_tenant_staff(tenant_id, auth.uid())
      and (created_by = auth.uid() or private.is_hod_or_reviewer(tenant_id, auth.uid()))
    )
  )
  with check (
    private.is_admin_or_platform(tenant_id, auth.uid())
    or (
      private.is_tenant_staff(tenant_id, auth.uid())
      and created_by = auth.uid()
    )
  );

notify pgrst, 'reload schema';

commit;
