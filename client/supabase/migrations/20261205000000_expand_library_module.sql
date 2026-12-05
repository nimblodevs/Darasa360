-- Expand Library Management module tables: settings, shelf locations, members, reservations, fines, stocktakes, and class sets

create table if not exists public.library_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  is_enabled boolean not null default false,
  loan_days_student integer not null default 14 check (loan_days_student between 1 and 365),
  loan_days_staff integer not null default 30 check (loan_days_staff between 1 and 365),
  max_loans_student integer not null default 3 check (max_loans_student between 1 and 50),
  max_loans_staff integer not null default 6 check (max_loans_staff between 1 and 50),
  max_renewals integer not null default 2 check (max_renewals between 0 and 10),
  fine_per_day numeric(12, 2) not null default 20 check (fine_per_day >= 0),
  fine_cap numeric(12, 2) check (fine_cap is null or fine_cap >= 0),
  grace_days integer not null default 0 check (grace_days >= 0),
  block_borrowing_at_fine_amount numeric(12, 2) not null default 200 check (block_borrowing_at_fine_amount >= 0),
  lost_item_fee_mode text not null default 'REPLACEMENT_COST'
    check (lost_item_fee_mode in ('REPLACEMENT_COST', 'FIXED', 'CUSTOM')),
  fixed_lost_item_fee numeric(12, 2) not null default 1000 check (fixed_lost_item_fee >= 0),
  fine_counts_weekends_and_holidays boolean not null default false,
  skip_closed_calendar_days boolean not null default true,
  post_fines_to_fees boolean not null default true,
  allow_self_reservation boolean not null default true,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.library_categories
  add column if not exists default_loan_days integer check (default_loan_days is null or default_loan_days between 1 and 365);

create table if not exists public.library_shelf_locations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  name text not null check (length(btrim(name)) > 0),
  code text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);

alter table public.library_books
  add column if not exists language text,
  add column if not exists classification text,
  add column if not exists shelf_location_id uuid references public.library_shelf_locations (id) on delete set null,
  add column if not exists replacement_cost numeric(12, 2) check (replacement_cost is null or replacement_cost >= 0),
  add column if not exists is_reference_only boolean not null default false,
  add column if not exists tags jsonb not null default '[]'::jsonb;

alter table public.library_copies
  drop constraint if exists library_copies_status_check;

alter table public.library_copies
  add constraint library_copies_status_check
  check (status in ('AVAILABLE', 'ISSUED', 'RESERVED', 'MAINTENANCE', 'IN_REPAIR', 'DAMAGED', 'LOST', 'WITHDRAWN'));

alter table public.library_copies
  add column if not exists shelf_location_id uuid references public.library_shelf_locations (id) on delete set null,
  add column if not exists condition text not null default 'GOOD'
    check (condition in ('NEW', 'GOOD', 'FAIR', 'POOR')),
  add column if not exists price numeric(12, 2) check (price is null or price >= 0),
  add column if not exists source text not null default 'PURCHASE'
    check (source in ('PURCHASE', 'DONATION', 'GOVERNMENT_ISSUE')),
  add column if not exists acquisition_ref text;

alter table public.library_loans
  add column if not exists renewal_count integer not null default 0 check (renewal_count >= 0);

create unique index if not exists idx_library_loans_single_active_copy
  on public.library_loans (copy_id)
  where returned_date is null and status in ('ISSUED', 'OVERDUE');

create table if not exists public.library_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  member_type text not null check (member_type in ('STUDENT', 'TEACHER', 'STAFF')),
  student_id uuid references public.students (id) on delete cascade,
  staff_id uuid references public.profiles (id) on delete cascade,
  full_name text not null,
  identifier text not null default '',
  card_no text not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED', 'EXPIRED')),
  joined_at date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, card_no)
);

create index if not exists idx_library_members_tenant
  on public.library_members (tenant_id, member_type, status);

create table if not exists public.library_reservations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  book_id uuid not null references public.library_books (id) on delete cascade,
  member_id uuid not null,
  member_name text not null,
  member_identifier text not null default '',
  member_type text not null check (member_type in ('STUDENT', 'TEACHER', 'STAFF')),
  requested_at timestamptz not null default now(),
  status text not null default 'WAITING'
    check (status in ('WAITING', 'READY', 'FULFILLED', 'CANCELLED', 'EXPIRED')),
  ready_at timestamptz,
  hold_expires_at date,
  copy_id uuid references public.library_copies (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_library_reservations_book
  on public.library_reservations (tenant_id, book_id, status);

create table if not exists public.library_fines (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  member_id uuid not null,
  member_name text not null,
  member_identifier text not null default '',
  loan_id uuid references public.library_loans (id) on delete set null,
  type text not null default 'OVERDUE' check (type in ('OVERDUE', 'LOST', 'DAMAGED', 'OTHER')),
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  accrued_days integer not null default 0 check (accrued_days >= 0),
  status text not null default 'PENDING' check (status in ('PENDING', 'INVOICED', 'PAID', 'WAIVED')),
  waived_by uuid references public.profiles (id) on delete set null,
  waiver_reason text,
  fee_invoice_line_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_library_fines_tenant_member
  on public.library_fines (tenant_id, member_id, status);

create table if not exists public.library_stocktakes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  title text not null check (length(btrim(title)) > 0),
  date date not null default current_date,
  status text not null default 'OPEN' check (status in ('OPEN', 'COUNTED', 'POSTED')),
  shelf_location_id uuid references public.library_shelf_locations (id) on delete set null,
  counted_by text,
  approved_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.library_stocktake_lines (
  id uuid primary key default gen_random_uuid(),
  stocktake_id uuid not null references public.library_stocktakes (id) on delete cascade,
  copy_id uuid not null references public.library_copies (id) on delete cascade,
  expected_status text not null,
  found_status text not null default 'PENDING' check (found_status in ('PENDING', 'FOUND', 'MISSING', 'MISPLACED')),
  notes text,
  unique (stocktake_id, copy_id)
);

create table if not exists public.library_class_sets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  book_id uuid not null references public.library_books (id) on delete cascade,
  grade_level_id uuid references public.grade_levels (id) on delete set null,
  grade_level_name text not null default '',
  classroom_id uuid references public.classrooms (id) on delete set null,
  classroom_name text,
  term_id uuid references public.academic_terms (id) on delete set null,
  term_name text not null default '',
  issued_to_staff_id uuid not null,
  issued_to_staff_name text not null default '',
  quantity_issued integer not null check (quantity_issued >= 1),
  quantity_returned integer not null default 0 check (quantity_returned >= 0),
  quantity_lost integer not null default 0 check (quantity_lost >= 0),
  issued_at date not null default current_date,
  returned_at date,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'RECONCILED')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on table
  public.library_settings,
  public.library_shelf_locations,
  public.library_members,
  public.library_reservations,
  public.library_fines,
  public.library_stocktakes,
  public.library_stocktake_lines,
  public.library_class_sets
  to authenticated;

notify pgrst, 'reload schema';
