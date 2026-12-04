-- Jenga API v3 Outbound PesaLink Remittances & End-of-Day Account Full Statement Reconciliation

/* ------------------------------------------------------------------ */
/* 1. Jenga PesaLink Transfers (Bank Account & Mobile)                */
/* ------------------------------------------------------------------ */

create table if not exists public.jenga_pesalink_transfers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  destination_type text not null check (destination_type in ('BANK', 'MOBILE')),
  source_account_number text not null,
  source_country_code text not null default 'KE' check (source_country_code ~ '^[A-Z]{2}$'),
  source_name text not null,
  destination_name text not null check (length(trim(destination_name)) between 2 and 120),
  destination_bank_code text not null check (length(trim(destination_bank_code)) between 2 and 16),
  destination_account_number text,
  destination_mobile_number text,
  destination_country_code text not null default 'KE' check (destination_country_code ~ '^[A-Z]{2}$'),
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  amount_cents bigint not null check (amount_cents > 0),
  transfer_reference text not null unique check (transfer_reference ~ '^[0-9]{12}$'),
  transfer_date date not null default current_date,
  description text not null check (length(trim(description)) between 2 and 240),
  purpose_category text not null default 'SUPPLIER_PAYOUT' check (
    purpose_category in ('SUPPLIER_PAYOUT', 'REFUND', 'STAFF_REIMBURSEMENT', 'INTERNAL_SWEEP', 'OTHER')
  ),
  status text not null default 'PENDING' check (status in ('PENDING', 'SUCCEEDED', 'FAILED')),
  jenga_transaction_id text,
  gateway_message text,
  failure_reason text,
  journal_entry_id uuid,
  idempotency_key text not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, idempotency_key),
  constraint jenga_pesalink_destination_target_check check (
    (destination_type = 'BANK' and destination_account_number is not null and length(trim(destination_account_number)) >= 4)
    or (destination_type = 'MOBILE' and destination_mobile_number is not null and destination_mobile_number ~ '^0[17][0-9]{8}$')
  )
);

create index if not exists idx_jenga_pesalink_transfers_tenant_created
  on public.jenga_pesalink_transfers (tenant_id, created_at desc);

/* ------------------------------------------------------------------ */
/* 2. End-of-Day Full Statement Reconciliation Runs & Items           */
/* ------------------------------------------------------------------ */

create table if not exists public.jenga_reconciliation_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  actor_user_id uuid references public.profiles (id) on delete set null,
  account_number text not null,
  country_code text not null default 'KE' check (country_code ~ '^[A-Z]{2}$'),
  from_date date not null,
  to_date date not null,
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  closing_balance numeric(14, 2),
  statement_credits_total numeric(14, 2) not null default 0,
  statement_debits_total numeric(14, 2) not null default 0,
  total_statement_lines integer not null default 0,
  matched_count integer not null default 0,
  unmatched_statement_count integer not null default 0,
  missing_from_statement_count integer not null default 0,
  variance_amount numeric(14, 2) not null default 0,
  status text not null default 'OPEN' check (status in ('OPEN', 'RECONCILED', 'VARIANCE_FLAGGED')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_date <= to_date)
);

create index if not exists idx_jenga_reconciliation_runs_tenant_created
  on public.jenga_reconciliation_runs (tenant_id, created_at desc);

create table if not exists public.jenga_reconciliation_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.jenga_reconciliation_runs (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  source text not null check (source in ('STATEMENT', 'LEDGER_ONLY')),
  statement_reference text,
  serial text,
  posted_at timestamptz,
  transaction_date text,
  description text not null,
  direction text not null check (direction in ('CREDIT', 'DEBIT')),
  amount numeric(14, 2) not null,
  match_status text not null check (
    match_status in ('MATCHED', 'UNMATCHED_STATEMENT', 'MISSING_IN_STATEMENT', 'AMOUNT_MISMATCH', 'MANUALLY_RESOLVED')
  ),
  matched_entity_type text,
  matched_entity_id uuid,
  matched_reference text,
  ledger_amount numeric(14, 2),
  resolution_note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_jenga_reconciliation_items_run
  on public.jenga_reconciliation_items (run_id, created_at asc);

drop trigger if exists jenga_pesalink_transfers_set_updated_at on public.jenga_pesalink_transfers;
create trigger jenga_pesalink_transfers_set_updated_at
before update on public.jenga_pesalink_transfers
for each row execute function public.set_updated_at();

drop trigger if exists jenga_reconciliation_runs_set_updated_at on public.jenga_reconciliation_runs;
create trigger jenga_reconciliation_runs_set_updated_at
before update on public.jenga_reconciliation_runs
for each row execute function public.set_updated_at();

/* ------------------------------------------------------------------ */
/* 3. RLS & Grants                                                    */
/* ------------------------------------------------------------------ */

alter table public.jenga_pesalink_transfers enable row level security;
alter table public.jenga_reconciliation_runs enable row level security;
alter table public.jenga_reconciliation_items enable row level security;

drop policy if exists jenga_pesalink_transfers_read on public.jenga_pesalink_transfers;
create policy jenga_pesalink_transfers_read on public.jenga_pesalink_transfers
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', branch_id)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists jenga_reconciliation_runs_read on public.jenga_reconciliation_runs;
create policy jenga_reconciliation_runs_read on public.jenga_reconciliation_runs
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists jenga_reconciliation_items_read on public.jenga_reconciliation_items;
create policy jenga_reconciliation_items_read on public.jenga_reconciliation_items
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

revoke all on
  public.jenga_pesalink_transfers,
  public.jenga_reconciliation_runs,
  public.jenga_reconciliation_items
from public, anon, authenticated;

grant select on
  public.jenga_pesalink_transfers,
  public.jenga_reconciliation_runs,
  public.jenga_reconciliation_items
to authenticated;

grant all on
  public.jenga_pesalink_transfers,
  public.jenga_reconciliation_runs,
  public.jenga_reconciliation_items
to service_role;

/* ------------------------------------------------------------------ */
/* 4. Ledger Posting RPC for Confirmed PesaLink Payouts               */
/* ------------------------------------------------------------------ */

create or replace function public.post_jenga_pesalink_journal(
  p_transfer_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_transfer public.jenga_pesalink_transfers%rowtype;
  v_period_id uuid;
  v_clearing_account_id uuid;
  v_counter_account_id uuid;
  v_amount numeric(12, 2);
  v_journal_id uuid;
  v_source_type text;
  v_memo text;
begin
  select * into v_transfer
  from public.jenga_pesalink_transfers t
  where t.id = p_transfer_id
  for update;

  if not found then
    raise exception 'Jenga PesaLink transfer not found';
  end if;

  if v_transfer.journal_entry_id is not null then
    return v_transfer.journal_entry_id;
  end if;

  v_amount := round(v_transfer.amount_cents::numeric / 100.0, 2);
  perform private.seed_finance_defaults(v_transfer.tenant_id);

  select period.id into v_period_id
  from public.fiscal_periods period
  where period.tenant_id = v_transfer.tenant_id
    and period.status = 'OPEN'
    and current_date between period.start_date and period.end_date
  order by period.start_date desc
  limit 1;

  if v_period_id is null then
    select period.id into v_period_id
    from public.fiscal_periods period
    where period.tenant_id = v_transfer.tenant_id
      and period.status = 'OPEN'
    order by period.end_date desc
    limit 1;
  end if;

  if v_period_id is null then
    raise exception 'No open fiscal period exists for PesaLink disbursement posting';
  end if;

  select mapping.account_id into v_clearing_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_transfer.tenant_id
    and mapping.mapping_key = 'FEE_MPESA';

  if v_transfer.purpose_category = 'INTERNAL_SWEEP' then
    select mapping.account_id into v_counter_account_id
    from public.finance_account_mappings mapping
    where mapping.tenant_id = v_transfer.tenant_id
      and mapping.mapping_key = 'FEE_BANK';
    v_source_type := 'ADJUSTMENT';
    v_memo := 'PesaLink bank sweep to clearing account';
  elsif v_transfer.purpose_category = 'REFUND' then
    select mapping.account_id into v_counter_account_id
    from public.finance_account_mappings mapping
    where mapping.tenant_id = v_transfer.tenant_id
      and mapping.mapping_key = 'FEE_INCOME';
    v_source_type := 'ADJUSTMENT';
    v_memo := 'PesaLink guardian/student fee refund';
  else
    select acct.id into v_counter_account_id
    from public.accounts acct
    where acct.tenant_id = v_transfer.tenant_id
      and acct.code = '5000'
    limit 1;
    v_source_type := 'EXPENSE';
    v_memo := 'PesaLink disbursement: ' || v_transfer.destination_name;
  end if;

  if v_clearing_account_id is null or v_counter_account_id is null then
    raise exception 'Required ledger accounts for PesaLink disbursement are not configured';
  end if;

  v_journal_id := private.post_journal_entry(
    v_transfer.tenant_id,
    v_transfer.branch_id,
    current_date,
    v_period_id,
    v_source_type,
    v_transfer.id,
    'Jenga PesaLink ' || v_transfer.destination_type || ' payout (' || v_transfer.transfer_reference || ') to ' || v_transfer.destination_name,
    jsonb_build_array(
      jsonb_build_object(
        'account_id', v_counter_account_id,
        'debit', v_amount,
        'credit', 0,
        'memo', v_memo
      ),
      jsonb_build_object(
        'account_id', v_clearing_account_id,
        'debit', 0,
        'credit', v_amount,
        'memo', 'Jenga Equity settlement outflow'
      )
    )
  );

  update public.jenga_pesalink_transfers
  set journal_entry_id = v_journal_id,
      status = 'SUCCEEDED',
      completed_at = coalesce(completed_at, now())
  where id = v_transfer.id;

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_transfer.tenant_id,
    v_transfer.branch_id,
    v_transfer.actor_user_id,
    'JENGA_PESALINK_SENT',
    'JengaPesaLinkTransfer',
    v_transfer.id::text,
    jsonb_build_object(
      'destination_type', v_transfer.destination_type,
      'destination_name', v_transfer.destination_name,
      'amount_cents', v_transfer.amount_cents,
      'transfer_reference', v_transfer.transfer_reference,
      'journal_entry_id', v_journal_id
    )
  );

  return v_journal_id;
end;
$function$;

revoke all on function public.post_jenga_pesalink_journal(uuid) from public, anon, authenticated;
grant execute on function public.post_jenga_pesalink_journal(uuid) to service_role;

notify pgrst, 'reload schema';
