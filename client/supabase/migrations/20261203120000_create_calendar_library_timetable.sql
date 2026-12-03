-- School Calendar Events, Library Management, and Timetable & Scheduling tables

create table if not exists public.school_calendar_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  academic_year_id uuid references public.academic_years (id) on delete set null,
  academic_term_id uuid references public.academic_terms (id) on delete set null,
  title text not null check (length(btrim(title)) > 0),
  event_type text not null default 'EVENT'
    check (event_type in ('EVENT', 'HOLIDAY', 'MID_TERM_BREAK', 'EXAM')),
  start_date date not null,
  end_date date not null,
  is_all_day boolean not null default true,
  location text,
  description text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create index if not exists idx_school_calendar_events_tenant_dates
  on public.school_calendar_events (tenant_id, start_date, end_date);

create table if not exists public.library_categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  code text,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);

create table if not exists public.library_books (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  title text not null check (length(btrim(title)) > 0),
  subtitle text,
  author text not null check (length(btrim(author)) > 0),
  isbn text,
  category_id uuid references public.library_categories (id) on delete set null,
  publisher text,
  publication_year integer check (publication_year is null or publication_year between 1450 and 2100),
  edition text,
  subject_area text,
  grade_level text,
  shelf_location text,
  daily_fine_amount numeric(12, 2) not null default 20 check (daily_fine_amount >= 0),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_library_books_tenant_title
  on public.library_books (tenant_id, title);

create table if not exists public.library_copies (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  book_id uuid not null references public.library_books (id) on delete cascade,
  accession_number text not null check (length(btrim(accession_number)) > 0),
  status text not null default 'AVAILABLE'
    check (status in ('AVAILABLE', 'ISSUED', 'RESERVED', 'MAINTENANCE', 'DAMAGED', 'LOST')),
  acquired_date date,
  condition_note text,
  created_at timestamptz not null default now(),
  unique (tenant_id, accession_number)
);

create index if not exists idx_library_copies_book
  on public.library_copies (tenant_id, book_id, status);

create table if not exists public.library_loans (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  book_id uuid not null references public.library_books (id) on delete cascade,
  copy_id uuid not null references public.library_copies (id) on delete cascade,
  borrower_type text not null check (borrower_type in ('STUDENT', 'TEACHER', 'STAFF')),
  borrower_id uuid not null,
  borrower_name text not null,
  borrower_identifier text not null default '',
  issued_date date not null default current_date,
  due_date date not null,
  returned_date date,
  status text not null default 'ISSUED'
    check (status in ('ISSUED', 'OVERDUE', 'RETURNED', 'LOST')),
  return_condition text check (return_condition is null or return_condition in ('GOOD', 'DAMAGED', 'LOST')),
  fine_amount numeric(12, 2) not null default 0 check (fine_amount >= 0),
  fine_paid boolean not null default true,
  notes text,
  issued_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_library_loans_tenant_status
  on public.library_loans (tenant_id, status, due_date);

create table if not exists public.timetable_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  days_of_week jsonb not null default '["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY"]'::jsonb,
  default_periods_per_day integer not null default 8 check (default_periods_per_day between 1 and 14),
  allow_double_periods boolean not null default true,
  max_consecutive_lessons_per_teacher integer not null default 3 check (max_consecutive_lessons_per_teacher between 1 and 10),
  max_lessons_per_teacher_per_day integer not null default 6 check (max_lessons_per_teacher_per_day between 1 and 12),
  require_lab_for_practical boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.timetable_periods (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  start_time text not null,
  end_time text not null,
  type text not null default 'LESSON' check (type in ('LESSON', 'BREAK', 'LUNCH', 'ASSEMBLY', 'GAMES')),
  sort_order integer not null default 1,
  day_of_week text check (day_of_week is null or day_of_week in ('MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.timetable_rooms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  name text not null check (length(btrim(name)) > 0),
  code text,
  type text not null default 'CLASSROOM' check (type in ('CLASSROOM', 'LAB', 'ICT', 'HALL', 'LIBRARY', 'FIELD')),
  capacity integer check (capacity is null or capacity > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.timetable_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  term_id uuid not null references public.academic_terms (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.subject_allocations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  term_id uuid not null references public.academic_terms (id) on delete cascade,
  stream_id uuid not null references public.classrooms (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  lessons_per_week integer not null default 4 check (lessons_per_week between 1 and 20),
  requires_double boolean not null default false,
  preferred_room_type text check (preferred_room_type is null or preferred_room_type in ('CLASSROOM', 'LAB', 'ICT', 'HALL', 'LIBRARY', 'FIELD')),
  created_at timestamptz not null default now(),
  unique (tenant_id, term_id, stream_id, subject_id)
);

create table if not exists public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  version_id uuid not null references public.timetable_versions (id) on delete cascade,
  day_of_week text not null check (day_of_week in ('MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY')),
  period_id uuid not null references public.timetable_periods (id) on delete cascade,
  stream_id uuid not null references public.classrooms (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  room_id uuid references public.timetable_rooms (id) on delete set null,
  is_double boolean not null default false,
  double_group_id uuid,
  locked_by_admin boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_timetable_entries_version_day
  on public.timetable_entries (tenant_id, version_id, day_of_week, period_id);

create table if not exists public.teacher_availabilities (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  term_id uuid not null references public.academic_terms (id) on delete cascade,
  day_of_week text not null check (day_of_week in ('MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY')),
  period_id uuid not null references public.timetable_periods (id) on delete cascade,
  availability text not null default 'UNAVAILABLE' check (availability in ('AVAILABLE', 'PREFERRED_OFF', 'UNAVAILABLE')),
  reason text,
  approval_status text not null default 'PENDING' check (approval_status in ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, teacher_id, term_id, day_of_week, period_id)
);

create table if not exists public.timetable_substitutions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  date date not null,
  timetable_entry_id uuid not null references public.timetable_entries (id) on delete cascade,
  absent_teacher_id uuid not null references public.profiles (id) on delete cascade,
  cover_teacher_id uuid references public.profiles (id) on delete set null,
  status text not null default 'PENDING' check (status in ('PENDING', 'ASSIGNED', 'NO_COVER_NEEDED')),
  reason text,
  created_at timestamptz not null default now(),
  unique (tenant_id, date, timetable_entry_id)
);

create table if not exists public.timetable_change_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  version_id uuid not null references public.timetable_versions (id) on delete cascade,
  action text not null,
  reason text,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);

-- Enable RLS & tenant-scoped policies

do $$
declare
  tbl text;
  tbls text[] := array[
    'school_calendar_events',
    'library_categories',
    'library_books',
    'library_copies',
    'library_loans',
    'timetable_settings',
    'timetable_periods',
    'timetable_rooms',
    'timetable_versions',
    'subject_allocations',
    'timetable_entries',
    'teacher_availabilities',
    'timetable_substitutions',
    'timetable_change_logs'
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

-- Grant library & timetable modules to system administrator roles
update public.roles
set permissions = permissions || '["library"]'::jsonb
where name in ('School Administrator', 'School Administrator / Principal')
  and is_system = true
  and not (permissions ? 'library');

update public.roles
set permissions = permissions || '["timetable"]'::jsonb
where name in ('School Administrator', 'School Administrator / Principal')
  and is_system = true
  and not (permissions ? 'timetable');

notify pgrst, 'reload schema';
