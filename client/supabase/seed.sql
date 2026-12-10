begin;

drop table if exists pg_temp.seed_schools;
create temporary table seed_schools (
  name text not null,
  slug text primary key,
  school_type text not null,
  ownership_type text not null,
  branch_count integer not null,
  admin_email text not null
) on commit drop;

insert into seed_schools (name, slug, school_type, ownership_type, branch_count, admin_email) values
  ('Riverside International School', 'riverside-international-school', 'STANDALONE', 'private', 1, 'admin@riverside-intl.edu'),
  ('Highland Academy Group', 'highland-academy-group', 'MULTI_BRANCH', 'private', 3, 'admin@highland-academy.edu'),
  ('Coastal Bay School', 'coastal-bay-school', 'STANDALONE', 'public', 1, 'admin@coastal-bay.edu'),
  ('Summit Learning Group', 'summit-learning-group', 'MULTI_BRANCH', 'private', 2, 'admin@summit-learning.edu'),
  ('Lakeview Preparatory', 'lakeview-preparatory', 'STANDALONE', 'private', 1, 'admin@lakeview-prep.edu'),
  ('Cedar Grove Schools', 'cedar-grove-schools', 'MULTI_BRANCH', 'public', 3, 'admin@cedar-grove.edu'),
  ('Northgate College', 'northgate-college', 'STANDALONE', 'public', 1, 'admin@northgate-college.edu'),
  ('Silverline Education Trust', 'silverline-education-trust', 'MULTI_BRANCH', 'private', 2, 'admin@silverline-trust.edu'),
  ('Maple Court Academy', 'maple-court-academy', 'STANDALONE', 'private', 1, 'admin@maple-court.edu'),
  ('Horizon International Group', 'horizon-international-group', 'MULTI_BRANCH', 'private', 3, 'admin@horizon-intl.edu');

do $$
declare
  missing_emails text;
begin
  select string_agg(seed.admin_email, ', ' order by seed.admin_email)
  into missing_emails
  from seed_schools seed
  where not exists (
    select 1
    from public.profiles profile
    where lower(profile.email) = lower(seed.admin_email)
  );

  if missing_emails is not null then
    raise exception 'Create these Auth users before running the school seed: %', missing_emails;
  end if;
end;
$$;

insert into public.tenants (name, slug, status, school_type, settings)
select
  name,
  slug,
  'ACTIVE',
  school_type,
  jsonb_build_object('seeded', true, 'ownershipType', ownership_type)
from seed_schools
on conflict (slug) do nothing;

with tenant_branch_counts as (
  select
    tenant.id as tenant_id,
    seed.branch_count,
    count(branch.id)::integer as existing_count
  from seed_schools seed
  join public.tenants tenant on tenant.slug = seed.slug
  left join public.branches branch on branch.tenant_id = tenant.id
  group by tenant.id, seed.branch_count
),
missing_branches as (
  select
    tenant_branch_counts.tenant_id,
    tenant_branch_counts.branch_count - tenant_branch_counts.existing_count as missing_count,
    branch_number.value as branch_number,
    row_number() over (
      partition by tenant_branch_counts.tenant_id
      order by branch_number.value
    ) as missing_rank
  from tenant_branch_counts
  cross join lateral generate_series(1, tenant_branch_counts.branch_count) as branch_number(value)
  where not exists (
    select 1
    from public.branches existing_branch
    where existing_branch.tenant_id = tenant_branch_counts.tenant_id
      and existing_branch.code = 'BR-' || lpad(branch_number.value::text, 2, '0')
  )
)
insert into public.branches (tenant_id, name, code, timezone, currency, is_active)
select
  tenant_id,
  case when branch_count = 1 then 'Main Campus' else 'Branch ' || branch_number::text end,
  'BR-' || lpad(branch_number::text, 2, '0'),
  'Africa/Nairobi',
  'KES',
  true
from missing_branches
join tenant_branch_counts using (tenant_id)
where missing_rank <= missing_count
on conflict (tenant_id, code) do nothing;

insert into public.roles (tenant_id, name, scope_level, permissions, is_system)
select
  tenant.id,
  role_def.name,
  role_def.scope_level::public.scope_level,
  role_def.permissions::jsonb,
  true
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
cross join (
  values
    ('School Administrator / Principal', 'TENANT', '["dashboard", "organization", "users", "roles", "curricula", "grade_levels", "calendar", "classrooms", "students", "enrollments", "cocurricular", "library", "timetable", "invoices", "finance", "boarding", "transport", "audit"]'),
    ('Class Teacher', 'BRANCH', '["dashboard", "library:view"]'),
    ('Subject Teacher', 'BRANCH', '["dashboard", "library:view"]'),
    ('Bursar', 'TENANT', '["dashboard", "invoices", "finance"]'),
    ('Parent / Guardian', 'TENANT', '["dashboard", "calendar", "timetable", "invoices"]'),
    ('Student', 'BRANCH', '["dashboard", "calendar", "timetable", "library"]')
) as role_def(name, scope_level, permissions)
on conflict (tenant_id, name) do nothing;

update public.roles school_role
set permissions = school_role.permissions || '["cocurricular"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'cocurricular');

update public.roles school_role
set permissions = school_role.permissions || '["library"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'library');

update public.roles school_role
set permissions = school_role.permissions || '["timetable"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'timetable');

update public.roles school_role
set permissions = school_role.permissions || '["finance"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'finance');

update public.roles school_role
set permissions = school_role.permissions || '["boarding"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'boarding');

update public.roles school_role
set permissions = school_role.permissions || '["transport"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'transport');

update public.roles school_role
set permissions = school_role.permissions || '["visitors"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'visitors');

update public.roles school_role
set permissions = school_role.permissions || '["roles"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'roles');

update public.roles school_role
set permissions = school_role.permissions || '["audit"]'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where school_role.tenant_id = tenant.id
  and school_role.name = 'School Administrator / Principal'
  and not (school_role.permissions ? 'audit');

update public.profiles profile
set tenant_id = tenant.id,
    first_name = coalesce(nullif(profile.first_name, ''), 'School'),
    last_name = coalesce(nullif(profile.last_name, ''), 'Administrator'),
    role = 'admin',
    is_active = true
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
where lower(profile.email) = lower(seed.admin_email);

update public.profiles
set role = 'admin',
    is_active = true
where is_platform_admin = true
  and (role <> 'admin' or not is_active);

insert into public.user_branch_roles (tenant_id, user_id, role_id, branch_id)
select tenant.id, profile.id, role.id, null
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
join public.profiles profile on lower(profile.email) = lower(seed.admin_email)
join public.roles role
  on role.tenant_id = tenant.id
 and role.name = 'School Administrator / Principal'
on conflict do nothing;

insert into public.curricula (tenant_id, name, code, grading_type, config)
select
  tenant.id,
  'CBC Demo Curriculum',
  'DEMO-CBC',
  'PERCENTAGE',
  '{"seeded": true}'::jsonb
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
on conflict (tenant_id, code) do nothing;

insert into public.branch_curricula (tenant_id, branch_id, curriculum_id)
select tenant.id, branch.id, curriculum.id
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
join public.branches branch on branch.tenant_id = tenant.id and branch.code like 'BR-%'
join public.curricula curriculum
  on curriculum.tenant_id = tenant.id
 and curriculum.code = 'DEMO-CBC'
on conflict (tenant_id, branch_id, curriculum_id) do nothing;

insert into public.grading_scales (tenant_id, curriculum_id, name, is_default)
select
  curriculum.tenant_id,
  curriculum.id,
  'Demo Percentage Scale',
  not exists (
    select 1
    from public.grading_scales existing_scale
    where existing_scale.tenant_id = curriculum.tenant_id
      and existing_scale.curriculum_id = curriculum.id
      and existing_scale.is_default
  )
from public.curricula curriculum
where curriculum.code = 'DEMO-CBC'
  and not exists (
    select 1
    from public.grading_scales existing_scale
    where existing_scale.tenant_id = curriculum.tenant_id
      and existing_scale.curriculum_id = curriculum.id
      and existing_scale.name = 'Demo Percentage Scale'
  );

insert into public.grade_boundaries (
  tenant_id,
  grading_scale_id,
  symbol,
  label,
  min_score,
  max_score,
  gpa_points,
  sort_order
)
select
  grading_scale.tenant_id,
  grading_scale.id,
  boundary.symbol,
  boundary.label,
  boundary.min_score,
  boundary.max_score,
  boundary.gpa_points,
  boundary.sort_order
from public.grading_scales grading_scale
join public.curricula curriculum
  on curriculum.tenant_id = grading_scale.tenant_id
 and curriculum.id = grading_scale.curriculum_id
cross join (
  values
    ('A', 'Excellent', 80.000, 100.000, 4.000, 1),
    ('B', 'Very Good', 70.000, 79.999, 3.000, 2),
    ('C', 'Good', 60.000, 69.999, 2.000, 3),
    ('D', 'Satisfactory', 50.000, 59.999, 1.000, 4),
    ('E', 'Needs Support', 0.000, 49.999, 0.000, 5)
) as boundary(symbol, label, min_score, max_score, gpa_points, sort_order)
where curriculum.code = 'DEMO-CBC'
  and grading_scale.name = 'Demo Percentage Scale'
on conflict (tenant_id, grading_scale_id, symbol) do nothing;

insert into public.subjects (tenant_id, curriculum_id, code, name, is_core, metadata)
select
  curriculum.tenant_id,
  curriculum.id,
  subject.code,
  subject.name,
  subject.is_core,
  '{"seeded": true}'::jsonb
from public.curricula curriculum
cross join (
  values
    ('DEMO-ENG', 'English', true),
    ('DEMO-MATH', 'Mathematics', true),
    ('DEMO-KIS', 'Kiswahili', true),
    ('DEMO-SCI', 'Integrated Science', true),
    ('DEMO-SST', 'Social Studies', true),
    ('DEMO-ART', 'Creative Arts', false),
    ('DEMO-PE', 'Physical Education', false),
    ('DEMO-REL', 'Religious Education', false)
) as subject(code, name, is_core)
where curriculum.code = 'DEMO-CBC'
on conflict (tenant_id, curriculum_id, code) do nothing;

insert into public.academic_years (
  tenant_id,
  name,
  start_date,
  end_date,
  is_current
)
select
  tenant.id,
  '2026 Demo Academic Year',
  date '2026-01-01',
  date '2026-12-31',
  not exists (
    select 1
    from public.academic_years existing_year
    where existing_year.tenant_id = tenant.id
      and existing_year.is_current
  )
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
on conflict (tenant_id, name) do nothing;

insert into public.academic_terms (
  tenant_id,
  academic_year_id,
  name,
  start_date,
  end_date,
  is_current
)
select
  academic_year.tenant_id,
  academic_year.id,
  term.name,
  term.start_date,
  term.end_date,
  academic_year.is_current
    and current_date between term.start_date and term.end_date
    and not exists (
      select 1
      from public.academic_terms existing_term
      where existing_term.tenant_id = academic_year.tenant_id
        and existing_term.academic_year_id = academic_year.id
        and existing_term.is_current
    )
from public.academic_years academic_year
cross join (
  values
    ('Demo Term 1', date '2026-01-05', date '2026-04-10'),
    ('Demo Term 2', date '2026-05-04', date '2026-08-14'),
    ('Demo Term 3', date '2026-09-01', date '2026-12-04')
) as term(name, start_date, end_date)
where academic_year.name = '2026 Demo Academic Year'
on conflict (tenant_id, academic_year_id, name) do nothing;

insert into public.grade_levels (
  tenant_id,
  branch_id,
  curriculum_id,
  name,
  sequence_order
)
select
  tenant.id,
  branch.id,
  curriculum.id,
  'Grade ' || grade.sequence_order::text,
  grade.sequence_order
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
join public.branches branch on branch.tenant_id = tenant.id and branch.code like 'BR-%'
join public.curricula curriculum
  on curriculum.tenant_id = tenant.id
 and curriculum.code = 'DEMO-CBC'
cross join (values (1), (2), (3), (4)) as grade(sequence_order)
on conflict (tenant_id, branch_id, curriculum_id, name) do nothing;

insert into public.classrooms (tenant_id, branch_id, grade_level_id, name, capacity)
select
  grade_level.tenant_id,
  grade_level.branch_id,
  grade_level.id,
  'Demo Class - Grade ' || grade_level.sequence_order::text,
  30
from public.grade_levels grade_level
join public.curricula curriculum
  on curriculum.tenant_id = grade_level.tenant_id
 and curriculum.id = grade_level.curriculum_id
where curriculum.code = 'DEMO-CBC'
on conflict (tenant_id, branch_id, name) do nothing;

insert into public.students (
  tenant_id,
  branch_id,
  admission_number,
  first_name,
  last_name,
  date_of_birth,
  gender,
  status
)
select
  branch.tenant_id,
  branch.id,
  'DEMO-' || branch.code || '-' || lpad(student.student_number::text, 2, '0'),
  student.first_name,
  student.last_name,
  student.date_of_birth,
  student.gender,
  'ACTIVE'
from public.branches branch
join public.tenants tenant on tenant.id = branch.tenant_id
join seed_schools seed on seed.slug = tenant.slug
cross join (
  values
    (1, 'Amani', 'Demo 01', date '2016-03-14', 'Female'),
    (2, 'Baraka', 'Demo 02', date '2015-07-09', 'Male'),
    (3, 'Neema', 'Demo 03', date '2016-11-22', 'Female'),
    (4, 'Taji', 'Demo 04', date '2015-05-30', 'Male')
) as student(student_number, first_name, last_name, date_of_birth, gender)
where branch.code like 'BR-%'
on conflict (tenant_id, branch_id, admission_number) do nothing;

insert into public.enrollments (
  tenant_id,
  branch_id,
  student_id,
  academic_year_id,
  grade_level_id,
  classroom_id,
  enrolled_at,
  is_active
)
select
  student.tenant_id,
  student.branch_id,
  student.id,
  academic_year.id,
  grade_level.id,
  classroom.id,
  current_date,
  true
from public.students student
join public.branches branch
  on branch.tenant_id = student.tenant_id
 and branch.id = student.branch_id
join public.curricula curriculum
  on curriculum.tenant_id = student.tenant_id
 and curriculum.code = 'DEMO-CBC'
join public.grade_levels grade_level
  on grade_level.tenant_id = student.tenant_id
 and grade_level.branch_id = student.branch_id
 and grade_level.curriculum_id = curriculum.id
 and grade_level.sequence_order = split_part(student.admission_number, '-', 4)::integer
join public.classrooms classroom
  on classroom.tenant_id = grade_level.tenant_id
 and classroom.branch_id = grade_level.branch_id
 and classroom.grade_level_id = grade_level.id
join public.academic_years academic_year
  on academic_year.tenant_id = student.tenant_id
 and academic_year.name = '2026 Demo Academic Year'
where student.admission_number like 'DEMO-BR-%'
on conflict (tenant_id, student_id, academic_year_id) do nothing;

with demo_students as (
  select
    student.tenant_id,
    student.branch_id,
    student.id as student_id,
    branch.code as branch_code,
    branch.currency,
    split_part(student.admission_number, '-', 4)::integer as student_number
  from public.students student
  join public.branches branch
    on branch.tenant_id = student.tenant_id
   and branch.id = student.branch_id
  where student.admission_number like 'DEMO-BR-%'
)
insert into public.invoices (
  tenant_id,
  branch_id,
  student_id,
  invoice_number,
  currency,
  total_amount,
  paid_amount,
  status,
  due_date
)
select
  demo_student.tenant_id,
  demo_student.branch_id,
  demo_student.student_id,
  'DEMO-' || demo_student.branch_code || '-' ||
    lpad(demo_student.student_number::text, 2, '0') || '-2026',
  demo_student.currency,
  25000 + demo_student.student_number * 500,
  0,
  'ISSUED'::public.invoice_status,
  case demo_student.student_number % 4
    when 1 then current_date + 14
    when 2 then current_date + 7
    when 3 then current_date - 30
    else current_date - 7
  end
from demo_students demo_student
on conflict (tenant_id, invoice_number) do nothing;

do $$
declare
  fixture record;
  actor_id uuid;
  previous_subject text := current_setting('request.jwt.claim.sub', true);
  payment_amount numeric(12, 2);
begin
  for fixture in
    select
      invoice.id,
      invoice.tenant_id,
      invoice.invoice_number,
      invoice.total_amount,
      split_part(student.admission_number, '-', 4)::integer as student_number
    from public.invoices invoice
    join public.students student
      on student.tenant_id = invoice.tenant_id
     and student.id = invoice.student_id
    where student.admission_number like 'DEMO-BR-%'
      and split_part(student.admission_number, '-', 4)::integer % 4 in (2, 3)
      and exists (
        select 1
        from public.journal_entries entry
        where entry.tenant_id = invoice.tenant_id
          and entry.source_type = 'FEE_INVOICE'
          and entry.source_id = invoice.id
          and entry.status = 'POSTED'
      )
  loop
    select profile.id into actor_id
    from public.profiles profile
    where profile.tenant_id = fixture.tenant_id
      and profile.role = 'admin'
      and profile.is_active
    order by profile.id
    limit 1;

    if actor_id is null then
      raise exception 'A school administrator is required to seed demo fee payments';
    end if;

    perform set_config('request.jwt.claim.sub', actor_id::text, true);
    payment_amount := case
      when fixture.student_number % 4 = 2 then 5000
      else fixture.total_amount
    end;

    perform public.record_invoice_payment_with_details(
      fixture.id,
      payment_amount,
      'MPESA',
      'DEMO-MPESA-' || fixture.invoice_number,
      md5(fixture.id::text || ':seed-fee-payment')::uuid
    );
  end loop;

  perform set_config('request.jwt.claim.sub', coalesce(previous_subject, ''), true);
end;
$$;

update public.invoices invoice
set status = 'OVERDUE'
from public.students student
where student.tenant_id = invoice.tenant_id
  and student.id = invoice.student_id
  and student.admission_number like 'DEMO-BR-%'
  and split_part(student.admission_number, '-', 4)::integer % 4 = 0
  and invoice.status = 'ISSUED';

insert into public.activities (
  tenant_id,
  branch_id,
  name,
  type,
  description,
  status,
  max_members,
  min_grade_level_id
)
select
  tenant.id,
  branch.id,
  activity.name,
  activity.type::public.activity_type,
  activity.description,
  'ACTIVE'::public.activity_status,
  activity.max_members,
  grade_level.id
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
join public.branches branch on branch.tenant_id = tenant.id and branch.code like 'BR-%'
cross join (
  values
    ('Demo Chess Club', 'CLUB', 'Strategy games, problem-solving and friendly tournaments.', 24, 1),
    ('Demo Football Team', 'SPORT', 'Weekly football training and school fixtures.', 30, 2),
    ('Demo Creative Arts Ensemble', 'ARTS', 'Music, choir and creative performance practice.', 24, 1),
    ('Demo Outdoor Adventure Club', 'OTHER', 'Outdoor learning and supervised day trips.', 20, 2)
) as activity(name, type, description, max_members, min_grade_level_order)
left join public.grade_levels grade_level
  on grade_level.tenant_id = tenant.id
 and grade_level.branch_id = branch.id
 and grade_level.sequence_order = activity.min_grade_level_order
where not exists (
  select 1
  from public.activities existing_activity
  where existing_activity.tenant_id = tenant.id
    and existing_activity.branch_id = branch.id
    and existing_activity.name = activity.name
);

insert into public.activity_terms (
  tenant_id,
  branch_id,
  activity_id,
  academic_year_id,
  term_id
)
select
  activity.tenant_id,
  activity.branch_id,
  activity.id,
  academic_year.id,
  academic_term.id
from public.activities activity
join public.tenants tenant on tenant.id = activity.tenant_id
join seed_schools seed on seed.slug = tenant.slug
join public.academic_years academic_year
  on academic_year.tenant_id = activity.tenant_id
 and academic_year.name = '2026 Demo Academic Year'
join public.academic_terms academic_term
  on academic_term.tenant_id = academic_year.tenant_id
 and academic_term.academic_year_id = academic_year.id
where activity.name in (
  'Demo Chess Club',
  'Demo Football Team',
  'Demo Creative Arts Ensemble',
  'Demo Outdoor Adventure Club'
)
on conflict (tenant_id, activity_id, term_id) do nothing;

insert into public.activity_memberships (
  tenant_id,
  branch_id,
  activity_id,
  student_id,
  term_id,
  role,
  status,
  joined_at
)
select
  activity.tenant_id,
  activity.branch_id,
  activity.id,
  student.id,
  academic_term.id,
  roster.role::public.activity_membership_role,
  case
    when academic_term.name = 'Demo Term 3'
      then 'ACTIVE'::public.activity_membership_status
    else 'WITHDRAWN'::public.activity_membership_status
  end,
  academic_term.start_date::timestamptz
from public.activities activity
join public.tenants tenant on tenant.id = activity.tenant_id
join seed_schools seed on seed.slug = tenant.slug
join public.academic_years academic_year
  on academic_year.tenant_id = activity.tenant_id
 and academic_year.name = '2026 Demo Academic Year'
join public.academic_terms academic_term
  on academic_term.tenant_id = academic_year.tenant_id
 and academic_term.academic_year_id = academic_year.id
join (
  values
    ('Demo Chess Club', 1, 'CAPTAIN'),
    ('Demo Chess Club', 2, 'MEMBER'),
    ('Demo Football Team', 1, 'MEMBER'),
    ('Demo Football Team', 2, 'MEMBER'),
    ('Demo Football Team', 3, 'CAPTAIN'),
    ('Demo Football Team', 4, 'MEMBER'),
    ('Demo Creative Arts Ensemble', 1, 'MEMBER'),
    ('Demo Creative Arts Ensemble', 2, 'CAPTAIN'),
    ('Demo Creative Arts Ensemble', 3, 'MEMBER'),
    ('Demo Outdoor Adventure Club', 1, 'CAPTAIN'),
    ('Demo Outdoor Adventure Club', 2, 'MEMBER'),
    ('Demo Outdoor Adventure Club', 3, 'MEMBER'),
    ('Demo Outdoor Adventure Club', 4, 'OFFICIAL')
) as roster(activity_name, student_number, role)
  on roster.activity_name = activity.name
join public.students student
  on student.tenant_id = activity.tenant_id
 and student.branch_id = activity.branch_id
 and student.admission_number like 'DEMO-BR-%'
 and split_part(student.admission_number, '-', 4)::integer = roster.student_number
where activity.name in (
  'Demo Chess Club',
  'Demo Football Team',
  'Demo Creative Arts Ensemble',
  'Demo Outdoor Adventure Club'
)
on conflict (tenant_id, activity_id, student_id, term_id) do nothing;

update public.activity_sessions activity_session
set session_date = date '2026-11-27'
from public.activities activity
join public.tenants tenant on tenant.id = activity.tenant_id
join seed_schools seed on seed.slug = tenant.slug
where activity_session.tenant_id = activity.tenant_id
  and activity_session.activity_id = activity.id
  and activity.name in (
    'Demo Chess Club',
    'Demo Football Team',
    'Demo Creative Arts Ensemble',
    'Demo Outdoor Adventure Club'
  )
  and activity_session.session_date = date '2026-11-30'
  and activity_session.notes = 'Seeded co-curricular session.';

insert into public.activity_sessions (
  tenant_id,
  branch_id,
  activity_id,
  session_date,
  start_time,
  end_time,
  venue,
  notes
)
select
  activity.tenant_id,
  activity.branch_id,
  activity.id,
  date '2026-11-27',
  time '15:00',
  time '16:30',
  case activity.type
    when 'SPORT' then 'Main field'
    when 'ARTS' then 'School hall'
    when 'OTHER' then 'Outdoor learning area'
    else 'Library'
  end,
  'Seeded co-curricular session.'
from public.activities activity
join public.tenants tenant on tenant.id = activity.tenant_id
join seed_schools seed on seed.slug = tenant.slug
where activity.name in (
  'Demo Chess Club',
  'Demo Football Team',
  'Demo Creative Arts Ensemble',
  'Demo Outdoor Adventure Club'
)
  and not exists (
    select 1
    from public.activity_sessions existing_session
    where existing_session.tenant_id = activity.tenant_id
      and existing_session.activity_id = activity.id
      and existing_session.session_date = date '2026-11-27'
      and existing_session.start_time = time '15:00'
  );

insert into public.activity_session_attendance (
  tenant_id,
  branch_id,
  activity_id,
  session_id,
  student_id,
  status
)
select
  activity_session.tenant_id,
  activity_session.branch_id,
  activity_session.activity_id,
  activity_session.id,
  membership.student_id,
  case split_part(student.admission_number, '-', 4)::integer % 3
    when 0 then 'EXCUSED'::public.activity_attendance_status
    when 1 then 'PRESENT'::public.activity_attendance_status
    else 'ABSENT'::public.activity_attendance_status
  end
from public.activity_sessions activity_session
join public.activities activity
  on activity.tenant_id = activity_session.tenant_id
 and activity.branch_id = activity_session.branch_id
 and activity.id = activity_session.activity_id
join public.activity_memberships membership
  on membership.tenant_id = activity.tenant_id
 and membership.activity_id = activity.id
 and membership.status = 'ACTIVE'
join public.academic_terms academic_term
  on academic_term.tenant_id = membership.tenant_id
 and academic_term.id = membership.term_id
 and academic_term.name = 'Demo Term 3'
join public.students student
  on student.tenant_id = membership.tenant_id
 and student.branch_id = membership.branch_id
 and student.id = membership.student_id
where activity.name in (
  'Demo Chess Club',
  'Demo Football Team',
  'Demo Creative Arts Ensemble',
  'Demo Outdoor Adventure Club'
)
  and activity_session.session_date = date '2026-11-27'
on conflict (tenant_id, session_id, student_id) do nothing;

update public.activity_events activity_event
set event_date = date '2026-11-27',
    result = case
      when activity.name = 'Demo Football Team' then 'Won 2-1'
      else ''
    end
from public.activities activity
join public.tenants tenant on tenant.id = activity.tenant_id
join seed_schools seed on seed.slug = tenant.slug
where activity_event.tenant_id = activity.tenant_id
  and activity_event.activity_id = activity.id
  and activity.name in (
    'Demo Chess Club',
    'Demo Football Team',
    'Demo Creative Arts Ensemble',
    'Demo Outdoor Adventure Club'
  )
  and activity_event.event_date = date '2026-11-30'
  and activity_event.notes = 'Seeded co-curricular event.';

insert into public.activity_events (
  tenant_id,
  branch_id,
  activity_id,
  title,
  type,
  event_date,
  venue,
  opponent_host,
  level,
  result,
  notes
)
select
  activity.tenant_id,
  activity.branch_id,
  activity.id,
  case activity.name
    when 'Demo Chess Club' then 'Demo Inter-house Chess Tournament'
    when 'Demo Football Team' then 'Demo School Football Fixture'
    when 'Demo Creative Arts Ensemble' then 'Demo End-of-term Arts Showcase'
    else 'Demo Outdoor Learning Trip'
  end,
  case activity.name
    when 'Demo Chess Club' then 'COMPETITION'::public.activity_event_type
    when 'Demo Football Team' then 'MATCH'::public.activity_event_type
    when 'Demo Creative Arts Ensemble' then 'PERFORMANCE'::public.activity_event_type
    else 'TRIP'::public.activity_event_type
  end,
  date '2026-11-27',
  case activity.type
    when 'SPORT' then 'Main field'
    when 'ARTS' then 'School hall'
    when 'OTHER' then 'Demo Nature Centre'
    else 'Library'
  end,
  case activity.name
    when 'Demo Football Team' then 'Riverside Demo School'
    when 'Demo Outdoor Adventure Club' then 'Demo Nature Centre'
    else 'School community'
  end,
  case activity.name
    when 'Demo Football Team' then 'INTER_SCHOOL'::public.activity_event_level
    when 'Demo Outdoor Adventure Club' then 'COUNTY'::public.activity_event_level
    else 'INTRA_SCHOOL'::public.activity_event_level
  end,
  case activity.name
    when 'Demo Football Team' then 'Won 2-1'
    else ''
  end,
  'Seeded co-curricular event.'
from public.activities activity
join public.tenants tenant on tenant.id = activity.tenant_id
join seed_schools seed on seed.slug = tenant.slug
where activity.name in (
  'Demo Chess Club',
  'Demo Football Team',
  'Demo Creative Arts Ensemble',
  'Demo Outdoor Adventure Club'
)
  and not exists (
    select 1
    from public.activity_events existing_event
    where existing_event.tenant_id = activity.tenant_id
      and existing_event.activity_id = activity.id
      and existing_event.event_date = date '2026-11-27'
  );

update public.activity_events activity_event
set fee_amount = 2500.00,
    currency = coalesce(branch.currency, 'KES')
from public.activities activity
join public.branches branch
  on branch.tenant_id = activity.tenant_id
 and branch.id = activity.branch_id
join public.tenants tenant on tenant.id = activity.tenant_id
join seed_schools seed on seed.slug = tenant.slug
where activity_event.tenant_id = activity.tenant_id
  and activity_event.activity_id = activity.id
  and activity_event.title = 'Demo Outdoor Learning Trip'
  and coalesce(activity_event.fee_amount, 0) = 0;

insert into public.activity_event_participants (
  tenant_id,
  branch_id,
  activity_id,
  event_id,
  student_id,
  role,
  guardian_consent
)
select
  activity_event.tenant_id,
  activity_event.branch_id,
  activity_event.activity_id,
  activity_event.id,
  membership.student_id,
  case membership.role
    when 'CAPTAIN' then 'Team captain'
    when 'OFFICIAL' then 'Student official'
    else 'Participant'
  end,
  case
    when activity_event.type = 'TRIP'
      then split_part(student.admission_number, '-', 4)::integer <> 2
    else null
  end
from public.activity_events activity_event
join public.activities activity
  on activity.tenant_id = activity_event.tenant_id
 and activity.id = activity_event.activity_id
join public.activity_memberships membership
  on membership.tenant_id = activity.tenant_id
 and membership.activity_id = activity.id
 and membership.status = 'ACTIVE'
join public.academic_terms academic_term
  on academic_term.tenant_id = membership.tenant_id
 and academic_term.id = membership.term_id
 and academic_term.name = 'Demo Term 3'
join public.students student
  on student.tenant_id = membership.tenant_id
 and student.branch_id = membership.branch_id
 and student.id = membership.student_id
where activity.name in (
  'Demo Chess Club',
  'Demo Football Team',
  'Demo Creative Arts Ensemble',
  'Demo Outdoor Adventure Club'
)
  and activity_event.event_date = date '2026-11-27'
on conflict (tenant_id, event_id, student_id) do nothing;

update public.activity_achievements achievement
set achievement_date = activity_event.event_date
from public.activity_events activity_event
join public.activities activity
  on activity.tenant_id = activity_event.tenant_id
 and activity.id = activity_event.activity_id
join public.tenants tenant on tenant.id = activity.tenant_id
join seed_schools seed on seed.slug = tenant.slug
where achievement.tenant_id = activity_event.tenant_id
  and achievement.activity_id = activity_event.activity_id
  and achievement.event_id = activity_event.id
  and achievement.title = 'Demo activity recognition'
  and activity.name in (
    'Demo Chess Club',
    'Demo Football Team',
    'Demo Creative Arts Ensemble',
    'Demo Outdoor Adventure Club'
  )
  and activity_event.notes = 'Seeded co-curricular event.'
  and activity_event.event_date = date '2026-11-27'
  and achievement.achievement_date = date '2026-11-30';

insert into public.activity_achievements (
  tenant_id,
  branch_id,
  activity_id,
  student_id,
  event_id,
  title,
  level,
  position,
  achievement_date
)
select
  activity_event.tenant_id,
  activity_event.branch_id,
  activity_event.activity_id,
  membership.student_id,
  activity_event.id,
  'Demo activity recognition',
  'SCHOOL',
  'Outstanding participant',
  activity_event.event_date
from public.activity_events activity_event
join public.activities activity
  on activity.tenant_id = activity_event.tenant_id
 and activity.id = activity_event.activity_id
join public.activity_memberships membership
  on membership.tenant_id = activity.tenant_id
 and membership.activity_id = activity.id
 and membership.role = 'CAPTAIN'
 and membership.status = 'ACTIVE'
join public.academic_terms academic_term
  on academic_term.tenant_id = membership.tenant_id
 and academic_term.id = membership.term_id
 and academic_term.name = 'Demo Term 3'
where activity.name in (
  'Demo Chess Club',
  'Demo Football Team',
  'Demo Creative Arts Ensemble',
  'Demo Outdoor Adventure Club'
)
  and activity_event.event_date = date '2026-11-27'
  and not exists (
    select 1
    from public.activity_achievements existing_achievement
    where existing_achievement.tenant_id = activity.tenant_id
      and existing_achievement.activity_id = activity.id
      and existing_achievement.event_id = activity_event.id
      and existing_achievement.student_id = membership.student_id
      and existing_achievement.title = 'Demo activity recognition'
  );

with demo_events as (
  select
    student.tenant_id,
    student.branch_id,
    profile.id as actor_id,
    'CREATE'::text as action,
    'Student'::text as entity_type,
    student.admission_number as entity_id,
    jsonb_build_object('synthetic', true, 'seeded', true) as new_values
  from public.students student
  join public.tenants tenant on tenant.id = student.tenant_id
  join seed_schools seed on seed.slug = tenant.slug
  join public.profiles profile on lower(profile.email) = lower(seed.admin_email)
  where student.admission_number like 'DEMO-BR-%'

  union all

  select
    invoice.tenant_id,
    invoice.branch_id,
    profile.id as actor_id,
    'CREATE'::text as action,
    'Invoice'::text as entity_type,
    invoice.invoice_number as entity_id,
    jsonb_build_object(
      'synthetic', true,
      'seeded', true,
      'status', invoice.status,
      'total_amount', invoice.total_amount
    ) as new_values
  from public.invoices invoice
  join public.tenants tenant on tenant.id = invoice.tenant_id
  join seed_schools seed on seed.slug = tenant.slug
  join public.profiles profile on lower(profile.email) = lower(seed.admin_email)
  where invoice.invoice_number like 'DEMO-BR-%'

  union all

  select
    activity.tenant_id,
    activity.branch_id,
    profile.id as actor_id,
    'CREATE'::text as action,
    'Activity'::text as entity_type,
    activity.id::text as entity_id,
    jsonb_build_object(
      'synthetic', true,
      'seeded', true,
      'name', activity.name,
      'type', activity.type
    ) as new_values
  from public.activities activity
  join public.tenants tenant on tenant.id = activity.tenant_id
  join seed_schools seed on seed.slug = tenant.slug
  join public.profiles profile on lower(profile.email) = lower(seed.admin_email)
  where activity.name in (
    'Demo Chess Club',
    'Demo Football Team',
    'Demo Creative Arts Ensemble',
    'Demo Outdoor Adventure Club'
  )
)
insert into public.audit_logs (
  tenant_id,
  branch_id,
  actor_id,
  action,
  entity_type,
  entity_id,
  new_values
)
select
  demo_event.tenant_id,
  demo_event.branch_id,
  demo_event.actor_id,
  demo_event.action,
  demo_event.entity_type,
  demo_event.entity_id,
  demo_event.new_values
from demo_events demo_event
where not exists (
  select 1
  from public.audit_logs existing_log
  where existing_log.tenant_id = demo_event.tenant_id
    and existing_log.action = demo_event.action
    and existing_log.entity_type = demo_event.entity_type
    and existing_log.entity_id = demo_event.entity_id
);

insert into public.guardians (
  tenant_id,
  first_name,
  last_name,
  phone,
  email,
  occupation,
  employer,
  address
)
select
  tenant.id,
  guardian_seed.first_name,
  guardian_seed.last_name,
  guardian_seed.phone,
  replace(guardian_seed.email_prefix, '{slug}', tenant.slug),
  guardian_seed.occupation,
  guardian_seed.employer,
  guardian_seed.address
from seed_schools seed
join public.tenants tenant on tenant.slug = seed.slug
cross join (
  values
    ('Grace', 'Mwangi', '+254712340118', 'grace.mwangi@{slug}.demo', 'Civil Engineer', 'Nairobi Infrastructure Works', 'P.O. Box 1420-00100, Kilimani, Nairobi'),
    ('Samuel', 'Njoroge', '+254722819402', 'samuel.njoroge@{slug}.demo', 'Pharmacist', 'Rift Care Pharmacy', 'P.O. Box 884-20100, Milimani, Nakuru'),
    ('Fatuma', 'Hassan', '+254733502910', 'fatuma.hassan@{slug}.demo', 'Logistics Manager', 'Coastline Freight Ltd', 'P.O. Box 4129-80100, Nyali, Mombasa')
) as guardian_seed(first_name, last_name, phone, email_prefix, occupation, employer, address)
where not exists (
  select 1
  from public.guardians existing_guardian
  where existing_guardian.tenant_id = tenant.id
    and existing_guardian.email = replace(guardian_seed.email_prefix, '{slug}', tenant.slug)
);

insert into public.guardian_students (
  tenant_id,
  guardian_id,
  student_id,
  relationship,
  is_primary,
  is_primary_communication,
  is_primary_fee_payer,
  can_view_grades,
  can_view_attendance,
  can_view_finance,
  can_view_behavior,
  is_financial_guardian
)
select
  guardian.tenant_id,
  guardian.id,
  student.id,
  case guardian.first_name
    when 'Grace' then 'MOTHER'::public.relationship_type
    when 'Samuel' then 'FATHER'::public.relationship_type
    else 'GUARDIAN'::public.relationship_type
  end,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true
from public.guardians guardian
join public.tenants tenant on tenant.id = guardian.tenant_id
join seed_schools seed on seed.slug = tenant.slug
join public.students student
  on student.tenant_id = guardian.tenant_id
 and student.admission_number like 'DEMO-BR-%'
 and (
   (guardian.first_name = 'Grace' and split_part(student.admission_number, '-', 4)::integer in (1, 2))
   or (guardian.first_name = 'Samuel' and split_part(student.admission_number, '-', 4)::integer = 3)
   or (guardian.first_name = 'Fatuma' and split_part(student.admission_number, '-', 4)::integer = 4)
 )
where not exists (
  select 1
  from public.guardian_students existing_link
  where existing_link.tenant_id = guardian.tenant_id
    and existing_link.guardian_id = guardian.id
    and existing_link.student_id = student.id
    and existing_link.access_revoked_at is null
);

insert into public.wallets (
  tenant_id,
  guardian_id,
  currency,
  balance_cents,
  low_balance_threshold_cents,
  last_transaction_at
)
select
  guardian.tenant_id,
  guardian.id,
  coalesce((
    select branch.currency
    from public.branches branch
    where branch.tenant_id = guardian.tenant_id
    order by branch.created_at asc
    limit 1
  ), 'KES'),
  case guardian.first_name
    when 'Grace' then 1250000
    when 'Samuel' then 350000
    else 0
  end,
  500000,
  case guardian.first_name
    when 'Fatuma' then null
    else now()
  end
from public.guardians guardian
join public.tenants tenant on tenant.id = guardian.tenant_id
join seed_schools seed on seed.slug = tenant.slug
on conflict (tenant_id, guardian_id) do nothing;

insert into public.wallet_transactions (
  tenant_id,
  wallet_id,
  guardian_id,
  type,
  amount_cents,
  balance_after_cents,
  description,
  reason_code
)
select
  wallet.tenant_id,
  wallet.id,
  wallet.guardian_id,
  'CREDIT',
  wallet.balance_cents,
  wallet.balance_cents,
  'Opening seeded wallet balance',
  'CASH_TOPUP'
from public.wallets wallet
join public.guardians guardian
  on guardian.tenant_id = wallet.tenant_id
 and guardian.id = wallet.guardian_id
where wallet.balance_cents > 0
  and not exists (
    select 1
    from public.wallet_transactions tx
    where tx.tenant_id = wallet.tenant_id
      and tx.wallet_id = wallet.id
  );

insert into public.tenant_subscriptions (
  tenant_id,
  tier,
  billing_interval,
  status,
  current_period_start,
  current_period_end,
  cancel_at_period_end
)
select
  tenant.id,
  case
    when tenant.school_type = 'MULTI_BRANCH' then 'MULTI_BRANCH_GROWTH'
    else 'CAMPUS_CORE'
  end,
  'month',
  case
    when tenant.status = 'ACTIVE' then 'ACTIVE'
    when tenant.status = 'SUSPENDED' then 'PAST_DUE'
    else 'TRIALING'
  end,
  now(),
  now() + interval '30 days',
  false
from public.tenants tenant
join seed_schools seed on seed.slug = tenant.slug
on conflict (tenant_id) do nothing;

do $$
declare
  v_tenant_id uuid;
begin
  for v_tenant_id in
    select tenant.id
    from public.tenants tenant
    join seed_schools seed on seed.slug = tenant.slug
  loop
    perform private.seed_finance_defaults(v_tenant_id);
    perform private.seed_teacher_portal_defaults(v_tenant_id);
  end loop;
end $$;

update public.classrooms c
set class_teacher_id = p.id
from public.profiles p
where c.tenant_id = p.tenant_id
  and c.class_teacher_id is null
  and lower(p.email) like 'teacher@%'
  and c.name ilike '%Acacia%';

insert into public.jenga_merchant_configs (
  tenant_id,
  account_number,
  account_name,
  country_code,
  default_telco,
  is_enabled
)
select
  tenant.id,
  case tenant.slug
    when 'acacia-ridge-academy' then '0170194290581'
    else '0170194290582'
  end,
  tenant.name,
  'KE',
  'Safaricom',
  true
from public.tenants tenant
join seed_schools seed on seed.slug = tenant.slug
on conflict (tenant_id) do nothing;

insert into public.portal_announcements (
  tenant_id,
  branch_id,
  target_audience,
  title,
  body,
  priority,
  published_by_name
)
select
  tenant.id,
  null,
  'ALL',
  'Welcome to the Term 3 Academic Portal',
  'Teachers, parents, and learners can now review timetables, attendance logs, grades, and campus notices directly in Darasa360.',
  'NORMAL',
  'Principal Office'
from public.tenants tenant
join seed_schools seed on seed.slug = tenant.slug
where not exists (
  select 1
  from public.portal_announcements existing
  where existing.tenant_id = tenant.id
    and existing.title = 'Welcome to the Term 3 Academic Portal'
);

insert into public.teaching_notes (
  tenant_id,
  teacher_id,
  title,
  body,
  published
)
select
  tenant.id,
  p.id,
  'Quadratic Formula & Discriminant Worked Guide',
  'Step-by-step summary of b^2 - 4ac root classification with 5 worked practice questions for weekend revision.',
  true
from public.tenants tenant
join seed_schools seed on seed.slug = tenant.slug
join public.profiles p on p.tenant_id = tenant.id and lower(p.email) like 'teacher@%'
where not exists (
  select 1
  from public.teaching_notes tn
  where tn.tenant_id = tenant.id
    and tn.title = 'Quadratic Formula & Discriminant Worked Guide'
);

commit;
