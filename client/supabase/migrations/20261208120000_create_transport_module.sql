-- Transport & Safeguarding Module Schema

create table if not exists public.transport_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  is_enabled boolean not null default true,
  default_seat_buffer integer not null default 2 check (default_seat_buffer >= 0 and default_seat_buffer <= 20),
  late_trip_threshold_minutes integer not null default 15 check (late_trip_threshold_minutes >= 0 and late_trip_threshold_minutes <= 240),
  compliance_enforcement_policy text not null default 'BLOCK_TRIP'
    check (compliance_enforcement_policy in ('BLOCK_TRIP', 'WARN_ONLY')),
  notify_parents_on_boarding boolean not null default true,
  notify_parents_on_alighting boolean not null default true,
  require_alighting_confirmation boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.transport_vehicles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  registration_number text not null check (length(btrim(registration_number)) > 0),
  type text not null default 'BUS' check (type in ('BUS', 'MINIBUS', 'VAN', 'OTHER')),
  capacity integer not null default 30 check (capacity >= 1 and capacity <= 120),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'UNDER_MAINTENANCE', 'RETIRED')),
  gps_device_id text,
  compliance_status text not null default 'COMPLIANT'
    check (compliance_status in ('COMPLIANT', 'EXPIRING_SOON', 'EXPIRED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, registration_number)
);

create index if not exists idx_transport_vehicles_tenant
  on public.transport_vehicles (tenant_id, status);

create table if not exists public.transport_vehicle_documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vehicle_id uuid not null references public.transport_vehicles (id) on delete cascade,
  type text not null check (type in ('INSURANCE', 'INSPECTION', 'LICENCE', 'SPEED_GOVERNOR')),
  document_number text not null check (length(btrim(document_number)) > 0),
  expiry_date date not null,
  issuer text not null default '',
  notes text,
  file_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transport_vehicle_docs_vehicle
  on public.transport_vehicle_documents (tenant_id, vehicle_id, expiry_date);

create table if not exists public.transport_vehicle_maintenance (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vehicle_id uuid not null references public.transport_vehicles (id) on delete cascade,
  type text not null default 'SERVICE' check (type in ('SERVICE', 'REPAIR', 'TYRES', 'INSPECTION', 'OTHER')),
  title text not null check (length(btrim(title)) > 0),
  description text not null default '',
  cost numeric(12, 2) not null default 0 check (cost >= 0),
  odometer integer not null default 0 check (odometer >= 0),
  service_date date not null default current_date,
  next_due_date date,
  next_due_odometer integer check (next_due_odometer is null or next_due_odometer >= 0),
  service_provider text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_transport_vehicle_maint_vehicle
  on public.transport_vehicle_maintenance (tenant_id, vehicle_id, service_date desc);

create table if not exists public.transport_vehicle_fuel (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vehicle_id uuid not null references public.transport_vehicles (id) on delete cascade,
  date date not null default current_date,
  litres numeric(10, 2) not null check (litres > 0),
  amount numeric(12, 2) not null check (amount >= 0),
  odometer integer not null default 0 check (odometer >= 0),
  filled_by text not null default '',
  station text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_transport_vehicle_fuel_vehicle
  on public.transport_vehicle_fuel (tenant_id, vehicle_id, date desc);

create table if not exists public.transport_crew (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  staff_id uuid references public.profiles (id) on delete set null,
  name text not null check (length(btrim(name)) > 0),
  phone text not null default '',
  role text not null default 'DRIVER' check (role in ('DRIVER', 'CONDUCTOR', 'ATTENDANT')),
  licence_no text,
  licence_class text,
  licence_expiry date,
  psv_badge_no text,
  psv_expiry date,
  good_conduct_expiry date,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED', 'EXPIRED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transport_crew_tenant
  on public.transport_crew (tenant_id, role, status);

create table if not exists public.transport_routes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  name text not null check (length(btrim(name)) > 0),
  code text not null check (length(btrim(code)) > 0),
  description text not null default '',
  default_vehicle_id uuid references public.transport_vehicles (id) on delete set null,
  default_driver_id uuid references public.transport_crew (id) on delete set null,
  default_attendant_id uuid references public.transport_crew (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);

create index if not exists idx_transport_routes_tenant
  on public.transport_routes (tenant_id, is_active);

create table if not exists public.transport_route_stops (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  route_id uuid not null references public.transport_routes (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  landmark text not null default '',
  sequence_order integer not null default 1 check (sequence_order >= 1),
  pickup_time text not null default '06:45',
  dropoff_time text not null default '16:15',
  lat numeric(10, 6),
  lng numeric(10, 6),
  created_at timestamptz not null default now()
);

create index if not exists idx_transport_route_stops_route
  on public.transport_route_stops (tenant_id, route_id, sequence_order);

create table if not exists public.transport_route_schedules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  route_id uuid not null references public.transport_routes (id) on delete cascade,
  trip_type text not null check (trip_type in ('MORNING', 'AFTERNOON', 'BOTH')),
  departure_time text not null default '06:30',
  days jsonb not null default '["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY"]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.transport_enrolments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  route_id uuid not null references public.transport_routes (id) on delete restrict,
  stop_id uuid not null references public.transport_route_stops (id) on delete restrict,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'WAITING_LIST', 'SUSPENDED', 'ENDED')),
  enrolment_date date not null default current_date,
  end_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transport_enrolments_tenant
  on public.transport_enrolments (tenant_id, route_id, status);

create table if not exists public.transport_trips (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  route_id uuid not null references public.transport_routes (id) on delete restrict,
  vehicle_id uuid not null references public.transport_vehicles (id) on delete restrict,
  driver_id uuid not null references public.transport_crew (id) on delete restrict,
  attendant_id uuid references public.transport_crew (id) on delete set null,
  trip_date date not null default current_date,
  trip_type text not null check (trip_type in ('MORNING', 'AFTERNOON')),
  status text not null default 'SCHEDULED'
    check (status in ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  odometer_start integer check (odometer_start is null or odometer_start >= 0),
  odometer_end integer check (odometer_end is null or odometer_end >= 0),
  passenger_count integer not null default 0 check (passenger_count >= 0),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transport_trips_tenant_date
  on public.transport_trips (tenant_id, trip_date desc, status);

create table if not exists public.transport_authorized_persons (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) > 0),
  relationship text not null default 'Guardian',
  id_number text not null default '',
  phone text not null default '',
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_transport_auth_persons_student
  on public.transport_authorized_persons (tenant_id, student_id);

create table if not exists public.transport_trip_passengers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  trip_id uuid not null references public.transport_trips (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  stop_id uuid not null references public.transport_route_stops (id) on delete restrict,
  stop_sequence integer not null default 1,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'BOARDED', 'ABSENT', 'ALIGHTED', 'NOT_COLLECTED', 'RETURNED_TO_SCHOOL')),
  absent_in_class boolean not null default false,
  authorized_person_id uuid references public.transport_authorized_persons (id) on delete set null,
  received_by_name text,
  received_by_relationship text,
  time_boarded text,
  time_alighted text,
  updated_at timestamptz not null default now(),
  unique (tenant_id, trip_id, student_id)
);

create index if not exists idx_transport_trip_passengers_trip
  on public.transport_trip_passengers (tenant_id, trip_id, stop_sequence);

create table if not exists public.transport_change_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  requested_by_id uuid references public.profiles (id) on delete set null,
  requested_by_name text,
  type text not null check (type in ('ROUTE_CHANGE', 'STOP_CHANGE', 'CANCELLATION', 'NEW_ENROLMENT')),
  current_details text not null default '',
  requested_details text not null default '',
  target_route_id uuid references public.transport_routes (id) on delete set null,
  target_stop_id uuid references public.transport_route_stops (id) on delete set null,
  reason text not null default '',
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by_id uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_transport_change_requests_tenant
  on public.transport_change_requests (tenant_id, status, created_at desc);

create table if not exists public.transport_incidents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  trip_id uuid references public.transport_trips (id) on delete set null,
  vehicle_id uuid references public.transport_vehicles (id) on delete set null,
  reported_by_id text not null default '',
  reported_by_name text,
  severity text not null default 'MEDIUM' check (severity in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  type text not null default 'DELAY' check (type in ('BREAKDOWN', 'ACCIDENT', 'DELAY', 'BEHAVIOUR', 'LOST_CHILD', 'OTHER')),
  description text not null check (length(btrim(description)) > 0),
  status text not null default 'OPEN' check (status in ('OPEN', 'INVESTIGATING', 'RESOLVED')),
  resolution_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transport_incidents_tenant
  on public.transport_incidents (tenant_id, status, created_at desc);

-- Enable RLS & tenant-scoped policies
do $$
declare
  tbl text;
  tbls text[] := array[
    'transport_settings',
    'transport_vehicles',
    'transport_vehicle_documents',
    'transport_vehicle_maintenance',
    'transport_vehicle_fuel',
    'transport_crew',
    'transport_routes',
    'transport_route_stops',
    'transport_route_schedules',
    'transport_enrolments',
    'transport_trips',
    'transport_authorized_persons',
    'transport_trip_passengers',
    'transport_change_requests',
    'transport_incidents'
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

-- Grant transport module to system administrator roles
update public.roles
set permissions = permissions || '["transport"]'::jsonb
where name in ('School Administrator', 'School Administrator / Principal')
  and is_system = true
  and not (permissions ? 'transport');

notify pgrst, 'reload schema';
