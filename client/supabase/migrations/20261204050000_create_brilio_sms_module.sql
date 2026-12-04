-- Brilio Technologies Bulk SMS Integration
-- Supports direct sends (50-recipient batching), CSV file_upload, saved contact_group_id sends,
-- promotional scheduling, per-tenant Sender ID configuration, and recipient audit logs.

/* ------------------------------------------------------------------ */
/* 1. Tenant SMS Config, Campaign Batches & Recipient Logs            */
/* ------------------------------------------------------------------ */

create table if not exists public.brilio_sms_configs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references public.tenants (id) on delete cascade,
  sender_id text not null check (char_length(trim(sender_id)) between 2 and 11),
  default_sms_type text not null default 'transactional' check (
    default_sms_type in ('transactional', 'promotional')
  ),
  saved_contact_groups jsonb not null default '[]'::jsonb,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brilio_sms_campaigns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  campaign_name text,
  audience_source text not null default 'CUSTOM_NUMBERS' check (
    audience_source in (
      'ALL_GUARDIANS',
      'CLASSROOM',
      'GRADE_LEVEL',
      'OVERDUE_FEES',
      'CUSTOM_NUMBERS',
      'CSV_UPLOAD',
      'CONTACT_GROUP'
    )
  ),
  send_path text not null default 'direct' check (
    send_path in ('direct', 'file_upload', 'group')
  ),
  sms_type text not null default 'transactional' check (
    sms_type in ('transactional', 'promotional')
  ),
  sender_id text not null check (char_length(trim(sender_id)) between 2 and 11),
  message text not null check (char_length(message) between 1 and 1600),
  contact_group_id text,
  scheduled boolean not null default false,
  scheduled_date date,
  scheduled_time text,
  total_recipients integer not null default 0 check (total_recipients >= 0),
  batch_count integer not null default 1 check (batch_count >= 1),
  batch_ids jsonb not null default '[]'::jsonb,
  transaction_ids jsonb not null default '[]'::jsonb,
  cost_kes numeric(12, 2) not null default 0 check (cost_kes >= 0),
  status text not null default 'SENT' check (
    status in ('QUEUED', 'SENT', 'SCHEDULED', 'PARTIAL', 'FAILED', 'SIMULATED')
  ),
  provider_mode text not null default 'LIVE' check (
    provider_mode in ('LIVE', 'SIMULATION')
  ),
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_brilio_sms_campaigns_tenant_created
  on public.brilio_sms_campaigns (tenant_id, created_at desc);

create table if not exists public.brilio_sms_recipients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  campaign_id uuid not null references public.brilio_sms_campaigns (id) on delete cascade,
  guardian_id uuid references public.guardians (id) on delete set null,
  student_id uuid references public.students (id) on delete set null,
  recipient_name text,
  phone_number text not null,
  batch_index integer not null default 1,
  brilio_batch_id integer,
  brilio_transaction_id text,
  status text not null default 'SENT' check (
    status in ('SENT', 'SCHEDULED', 'FAILED', 'SIMULATED')
  ),
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_brilio_sms_recipients_campaign
  on public.brilio_sms_recipients (campaign_id, batch_index);

create index if not exists idx_brilio_sms_recipients_tenant_phone
  on public.brilio_sms_recipients (tenant_id, phone_number);

drop trigger if exists brilio_sms_configs_set_updated_at on public.brilio_sms_configs;
create trigger brilio_sms_configs_set_updated_at
before update on public.brilio_sms_configs
for each row execute function public.set_updated_at();

drop trigger if exists brilio_sms_campaigns_set_updated_at on public.brilio_sms_campaigns;
create trigger brilio_sms_campaigns_set_updated_at
before update on public.brilio_sms_campaigns
for each row execute function public.set_updated_at();

/* ------------------------------------------------------------------ */
/* 2. RLS Policies & Module Permission Backfill                       */
/* ------------------------------------------------------------------ */

alter table public.brilio_sms_configs enable row level security;
alter table public.brilio_sms_campaigns enable row level security;
alter table public.brilio_sms_recipients enable row level security;

drop policy if exists brilio_sms_configs_read on public.brilio_sms_configs;
create policy brilio_sms_configs_read on public.brilio_sms_configs
for select to authenticated
using (
  tenant_id = private.current_tenant_id()
  or private.can_access_tenant(tenant_id, 'communications', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists brilio_sms_configs_insert on public.brilio_sms_configs;
create policy brilio_sms_configs_insert on public.brilio_sms_configs
for insert to authenticated
with check (
  private.can_access_tenant(tenant_id, 'communications', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists brilio_sms_configs_update on public.brilio_sms_configs;
create policy brilio_sms_configs_update on public.brilio_sms_configs
for update to authenticated
using (
  private.can_access_tenant(tenant_id, 'communications', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
)
with check (
  private.can_access_tenant(tenant_id, 'communications', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists brilio_sms_campaigns_read on public.brilio_sms_campaigns;
create policy brilio_sms_campaigns_read on public.brilio_sms_campaigns
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'communications', branch_id)
  or private.can_access_tenant(tenant_id, 'organization', branch_id)
  or private.can_access_tenant(tenant_id, 'students', branch_id)
  or private.can_access_tenant(tenant_id, 'invoices', branch_id)
  or private.can_access_tenant(tenant_id, 'finance', branch_id)
  or private.is_platform_admin()
);

drop policy if exists brilio_sms_recipients_read on public.brilio_sms_recipients;
create policy brilio_sms_recipients_read on public.brilio_sms_recipients
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'communications', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.can_access_tenant(tenant_id, 'students', null::uuid)
  or private.can_access_tenant(tenant_id, 'invoices', null::uuid)
  or private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.is_platform_admin()
);

-- Backfill 'communications' onto system School Administrator roles
update public.roles
set permissions = permissions || '["communications"]'::jsonb
where name = 'School Administrator'
  and is_system = true
  and not (permissions ? 'communications');

/* ------------------------------------------------------------------ */
/* 3. Grants & Schema Reload                                          */
/* ------------------------------------------------------------------ */

grant select, insert, update on public.brilio_sms_configs to authenticated;
grant select on public.brilio_sms_campaigns to authenticated;
grant select on public.brilio_sms_recipients to authenticated;
grant all on public.brilio_sms_configs to service_role;
grant all on public.brilio_sms_campaigns to service_role;
grant all on public.brilio_sms_recipients to service_role;

notify pgrst, 'reload schema';
