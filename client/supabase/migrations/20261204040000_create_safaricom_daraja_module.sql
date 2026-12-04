-- Safaricom M-Pesa Daraja APIs Integration (STK Push, STK/Tx Query, Reversal, B2C v3, B2C Hakikisha, C2B & C2B Hakikisha, Mobile KYC Validation)

/* ------------------------------------------------------------------ */
/* 1. Merchant Config, STK, C2B, B2C, and Operational Audit Tables    */
/* ------------------------------------------------------------------ */

create table if not exists public.daraja_merchant_configs (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  shortcode text not null check (shortcode ~ '^[0-9]{5,12}$'),
  shortcode_type text not null default 'PAYBILL' check (shortcode_type in ('PAYBILL', 'TILL')),
  account_name text not null check (length(trim(account_name)) between 2 and 120),
  c2b_hakikisha_enabled boolean not null default true,
  b2c_hakikisha_enabled boolean not null default true,
  c2b_response_type text not null default 'Completed' check (c2b_response_type in ('Completed', 'Cancelled')),
  c2b_registered_at timestamptz,
  is_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.daraja_stk_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  guardian_id uuid,
  student_id uuid references public.students (id) on delete set null,
  purpose text not null check (
    purpose in ('INVOICE', 'WALLET_TOPUP', 'ACTIVITY_EVENT', 'LIBRARY_FINE')
  ),
  target_entity_id text not null,
  shortcode text not null,
  phone_number text not null check (phone_number ~ '^254[17][0-9]{8}$'),
  account_reference text not null check (length(trim(account_reference)) between 1 and 64),
  transaction_desc text not null default 'School payment',
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  amount_cents bigint not null check (amount_cents > 0),
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_receipt_number text,
  result_code text,
  result_desc text,
  status text not null default 'PENDING' check (
    status in ('PENDING', 'ACKNOWLEDGED', 'SUCCEEDED', 'FAILED', 'CANCELED')
  ),
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, idempotency_key)
);

create index if not exists idx_daraja_stk_tenant_created
  on public.daraja_stk_requests (tenant_id, created_at desc);

create table if not exists public.daraja_c2b_transactions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  trans_id text not null unique,
  transaction_type text not null default 'Pay Bill',
  trans_time text not null,
  trans_amount numeric(12, 2) not null check (trans_amount >= 0),
  shortcode text not null,
  bill_ref_number text not null default '',
  msisdn text not null,
  payer_first_name text,
  payer_middle_name text,
  payer_last_name text,
  validation_status text not null default 'NOT_APPLICABLE' check (
    validation_status in ('ACCEPTED', 'REJECTED', 'NOT_APPLICABLE')
  ),
  validation_code text,
  validation_reason text,
  matched_student_id uuid references public.students (id) on delete set null,
  matched_invoice_id uuid references public.invoices (id) on delete set null,
  fee_payment_id uuid references public.fee_payments (id) on delete set null,
  journal_entry_id uuid references public.journal_entries (id) on delete set null,
  status text not null default 'VALIDATED' check (
    status in ('VALIDATED', 'REJECTED', 'CONFIRMED', 'REVERSED')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_daraja_c2b_tenant_created
  on public.daraja_c2b_transactions (tenant_id, created_at desc);

create table if not exists public.daraja_b2c_payouts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  command_id text not null default 'BusinessPayment' check (
    command_id in ('BusinessPayment', 'SalaryPayment', 'PromotionPayment')
  ),
  party_a text not null,
  party_b text not null check (party_b ~ '^254[17][0-9]{8}$'),
  recipient_name text not null check (length(trim(recipient_name)) between 2 and 120),
  hakikisha_verified boolean not null default false,
  hakikisha_customer_name text,
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  originator_conversation_id text not null unique,
  conversation_id text,
  transaction_id text,
  remarks text not null,
  occasion text,
  purpose_category text not null default 'SUPPLIER_PAYOUT' check (
    purpose_category in ('SUPPLIER_PAYOUT', 'REFUND', 'STAFF_REIMBURSEMENT', 'BURSARY', 'OTHER')
  ),
  status text not null default 'PENDING' check (
    status in ('PENDING', 'ACKNOWLEDGED', 'SUCCEEDED', 'FAILED', 'TIMEOUT')
  ),
  result_code text,
  result_desc text,
  journal_entry_id uuid references public.journal_entries (id) on delete set null,
  idempotency_key text not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, idempotency_key)
);

create index if not exists idx_daraja_b2c_tenant_created
  on public.daraja_b2c_payouts (tenant_id, created_at desc);

create table if not exists public.daraja_transaction_ops (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  operation_type text not null check (
    operation_type in ('TX_STATUS', 'REVERSAL', 'B2C_HAKIKISHA', 'MOBILE_VALIDATION')
  ),
  target_transaction_id text,
  target_msisdn text,
  amount numeric(12, 2),
  originator_conversation_id text unique,
  conversation_id text,
  status text not null default 'PENDING' check (
    status in ('PENDING', 'COMPLETED', 'FAILED', 'TIMEOUT')
  ),
  verified_customer_name text,
  carrier_name text,
  is_valid_msisdn boolean,
  result_code text,
  result_desc text,
  remarks text,
  response_payload jsonb not null default '{}'::jsonb,
  journal_entry_id uuid references public.journal_entries (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_daraja_ops_tenant_created
  on public.daraja_transaction_ops (tenant_id, created_at desc);

drop trigger if exists daraja_merchant_configs_set_updated_at on public.daraja_merchant_configs;
create trigger daraja_merchant_configs_set_updated_at
before update on public.daraja_merchant_configs
for each row execute function public.set_updated_at();

drop trigger if exists daraja_stk_requests_set_updated_at on public.daraja_stk_requests;
create trigger daraja_stk_requests_set_updated_at
before update on public.daraja_stk_requests
for each row execute function public.set_updated_at();

drop trigger if exists daraja_c2b_transactions_set_updated_at on public.daraja_c2b_transactions;
create trigger daraja_c2b_transactions_set_updated_at
before update on public.daraja_c2b_transactions
for each row execute function public.set_updated_at();

drop trigger if exists daraja_b2c_payouts_set_updated_at on public.daraja_b2c_payouts;
create trigger daraja_b2c_payouts_set_updated_at
before update on public.daraja_b2c_payouts
for each row execute function public.set_updated_at();

drop trigger if exists daraja_transaction_ops_set_updated_at on public.daraja_transaction_ops;
create trigger daraja_transaction_ops_set_updated_at
before update on public.daraja_transaction_ops
for each row execute function public.set_updated_at();

/* ------------------------------------------------------------------ */
/* 2. RLS & Grants                                                    */
/* ------------------------------------------------------------------ */

alter table public.daraja_merchant_configs enable row level security;
alter table public.daraja_stk_requests enable row level security;
alter table public.daraja_c2b_transactions enable row level security;
alter table public.daraja_b2c_payouts enable row level security;
alter table public.daraja_transaction_ops enable row level security;

drop policy if exists daraja_merchant_configs_read on public.daraja_merchant_configs;
create policy daraja_merchant_configs_read on public.daraja_merchant_configs
for select to authenticated
using (
  tenant_id = private.current_tenant_id()
  or private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists daraja_merchant_configs_insert on public.daraja_merchant_configs;
create policy daraja_merchant_configs_insert on public.daraja_merchant_configs
for insert to authenticated
with check (
  private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists daraja_merchant_configs_update on public.daraja_merchant_configs;
create policy daraja_merchant_configs_update on public.daraja_merchant_configs
for update to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
)
with check (
  private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists daraja_stk_requests_read on public.daraja_stk_requests;
create policy daraja_stk_requests_read on public.daraja_stk_requests
for select to authenticated
using (
  actor_user_id = (select auth.uid())
  or (guardian_id is not null and private.is_guardian_for(tenant_id, guardian_id))
  or private.can_access_tenant(tenant_id, 'finance', branch_id)
  or private.can_access_tenant(tenant_id, 'invoices', branch_id)
  or private.is_platform_admin()
);

drop policy if exists daraja_c2b_transactions_read on public.daraja_c2b_transactions;
create policy daraja_c2b_transactions_read on public.daraja_c2b_transactions
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', branch_id)
  or private.can_access_tenant(tenant_id, 'invoices', branch_id)
  or private.is_platform_admin()
);

drop policy if exists daraja_b2c_payouts_read on public.daraja_b2c_payouts;
create policy daraja_b2c_payouts_read on public.daraja_b2c_payouts
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', branch_id)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists daraja_transaction_ops_read on public.daraja_transaction_ops;
create policy daraja_transaction_ops_read on public.daraja_transaction_ops
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', branch_id)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

revoke all on
  public.daraja_merchant_configs,
  public.daraja_stk_requests,
  public.daraja_c2b_transactions,
  public.daraja_b2c_payouts,
  public.daraja_transaction_ops
from public, anon, authenticated;

grant select, insert, update on public.daraja_merchant_configs to authenticated;
grant select on
  public.daraja_stk_requests,
  public.daraja_c2b_transactions,
  public.daraja_b2c_payouts,
  public.daraja_transaction_ops
to authenticated;

grant all on
  public.daraja_merchant_configs,
  public.daraja_stk_requests,
  public.daraja_c2b_transactions,
  public.daraja_b2c_payouts,
  public.daraja_transaction_ops
to service_role;

/* ------------------------------------------------------------------ */
/* 3. Settlement & Reversal Ledger RPCs (Service Role Only)           */
/* ------------------------------------------------------------------ */

create or replace function public.settle_daraja_stk_invoice(
  p_stk_request_id uuid,
  p_invoice_id uuid,
  p_amount_cents bigint,
  p_mpesa_receipt text
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.daraja_stk_requests%rowtype;
  v_invoice public.invoices%rowtype;
  v_prior public.fee_payments%rowtype;
  v_amount numeric(12, 2);
  v_period_id uuid;
  v_settlement_account_id uuid;
  v_receivable_account_id uuid;
  v_journal_id uuid;
  v_ref text := left(coalesce(nullif(trim(p_mpesa_receipt), ''), p_stk_request_id::text), 120);
begin
  select * into v_request
  from public.daraja_stk_requests r
  where r.id = p_stk_request_id
  for update;

  if not found then
    raise exception 'Daraja STK request not found';
  end if;

  select * into v_invoice
  from public.invoices inv
  where inv.id = p_invoice_id
    and inv.tenant_id = v_request.tenant_id
  for update;

  if not found then
    raise exception 'Target invoice not found';
  end if;

  select * into v_prior
  from public.fee_payments fp
  where fp.tenant_id = v_invoice.tenant_id
    and fp.id = p_stk_request_id;

  if found then
    return v_invoice;
  end if;

  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Amount must be positive';
  end if;

  v_amount := round(p_amount_cents::numeric / 100.0, 2);

  if v_invoice.status in ('DRAFT', 'VOID') then
    raise exception 'Cannot settle draft or void invoice';
  end if;

  if v_invoice.paid_amount + v_amount > v_invoice.total_amount then
    v_amount := greatest(0, v_invoice.total_amount - v_invoice.paid_amount);
  end if;

  if v_amount <= 0 then
    return v_invoice;
  end if;

  perform private.seed_finance_defaults(v_invoice.tenant_id);

  select period.id into v_period_id
  from public.fiscal_periods period
  where period.tenant_id = v_invoice.tenant_id
    and period.status = 'OPEN'
    and current_date between period.start_date and period.end_date
  order by period.start_date desc
  limit 1;

  if v_period_id is null then
    select period.id into v_period_id
    from public.fiscal_periods period
    where period.tenant_id = v_invoice.tenant_id
      and period.status = 'OPEN'
    order by period.end_date desc
    limit 1;
  end if;

  if v_period_id is null then
    raise exception 'No open fiscal period exists for M-Pesa STK settlement';
  end if;

  select mapping.account_id into v_settlement_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_invoice.tenant_id
    and mapping.mapping_key = 'FEE_MPESA';

  select mapping.account_id into v_receivable_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_invoice.tenant_id
    and mapping.mapping_key = 'FEE_RECEIVABLE';

  if v_settlement_account_id is null or v_receivable_account_id is null then
    raise exception 'M-Pesa settlement ledger accounts are not configured';
  end if;

  v_journal_id := private.post_journal_entry(
    v_invoice.tenant_id,
    v_invoice.branch_id,
    current_date,
    v_period_id,
    'FEE_PAYMENT',
    p_stk_request_id,
    'Safaricom Daraja M-Pesa STK payment for invoice ' || v_invoice.invoice_number,
    jsonb_build_array(
      jsonb_build_object(
        'account_id', v_settlement_account_id,
        'debit', v_amount,
        'credit', 0,
        'memo', 'M-Pesa Daraja STK receipt'
      ),
      jsonb_build_object(
        'account_id', v_receivable_account_id,
        'debit', 0,
        'credit', v_amount,
        'memo', 'Reduce fees receivable'
      )
    )
  );

  insert into public.fee_payments (
    id, tenant_id, branch_id, invoice_id, amount, method, reference, received_by, journal_entry_id
  )
  values (
    p_stk_request_id,
    v_invoice.tenant_id,
    v_invoice.branch_id,
    v_invoice.id,
    v_amount,
    'MPESA',
    v_ref,
    v_request.actor_user_id,
    v_journal_id
  );

  perform set_config('darasa360.allow_invoice_payment', 'on', true);
  update public.invoices
  set paid_amount = paid_amount + v_amount,
      status = case
        when paid_amount + v_amount >= total_amount then 'PAID'::public.invoice_status
        else 'PARTIALLY_PAID'::public.invoice_status
      end
  where id = v_invoice.id
  returning * into v_invoice;
  perform set_config('darasa360.allow_invoice_payment', 'off', true);

  update public.daraja_stk_requests
  set status = 'SUCCEEDED',
      mpesa_receipt_number = coalesce(nullif(trim(p_mpesa_receipt), ''), mpesa_receipt_number),
      result_code = '0',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_stk_request_id;

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_invoice.tenant_id,
    v_invoice.branch_id,
    v_request.actor_user_id,
    'DARAJA_STK_SETTLE',
    'FeePayment',
    p_stk_request_id::text,
    jsonb_build_object('invoice_id', v_invoice.id, 'amount', v_amount, 'receipt', v_ref)
  );

  return v_invoice;
end;
$function$;

create or replace function public.credit_wallet_from_daraja(
  p_stk_request_id uuid,
  p_guardian_id uuid,
  p_amount_cents bigint,
  p_description text default 'Safaricom M-Pesa wallet top-up'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.daraja_stk_requests%rowtype;
  v_wallet public.wallets%rowtype;
  v_existing_tx public.wallet_transactions%rowtype;
  v_new_balance bigint;
  v_tx public.wallet_transactions%rowtype;
  v_idem text := 'daraja_stk:' || p_stk_request_id::text;
begin
  select * into v_request
  from public.daraja_stk_requests r
  where r.id = p_stk_request_id
  for update;

  if not found then
    raise exception 'Daraja STK request not found';
  end if;

  select * into v_wallet
  from public.wallets w
  where w.tenant_id = v_request.tenant_id
    and w.guardian_id = p_guardian_id
  for update;

  if not found then
    insert into public.wallets (tenant_id, guardian_id, currency, balance_cents)
    values (v_request.tenant_id, p_guardian_id, v_request.currency, 0)
    returning * into v_wallet;
  end if;

  select * into v_existing_tx
  from public.wallet_transactions wt
  where wt.tenant_id = v_request.tenant_id
    and wt.wallet_id = v_wallet.id
    and wt.idempotency_key = v_idem
  limit 1;

  if found then
    return jsonb_build_object(
      'wallet', row_to_json(v_wallet)::jsonb,
      'transaction', row_to_json(v_existing_tx)::jsonb
    );
  end if;

  v_new_balance := v_wallet.balance_cents + p_amount_cents;

  insert into public.wallet_transactions (
    tenant_id,
    wallet_id,
    guardian_id,
    type,
    amount_cents,
    balance_after_cents,
    description,
    reason_code,
    actor_id,
    idempotency_key
  )
  values (
    v_request.tenant_id,
    v_wallet.id,
    p_guardian_id,
    'CREDIT',
    p_amount_cents,
    v_new_balance,
    left(coalesce(nullif(trim(p_description), ''), 'Safaricom M-Pesa wallet top-up'), 200),
    'MPESA_TOPUP',
    v_request.actor_user_id,
    v_idem
  )
  returning * into v_tx;

  update public.wallets
  set balance_cents = v_new_balance,
      last_transaction_at = now(),
      updated_at = now()
  where id = v_wallet.id
  returning * into v_wallet;

  update public.daraja_stk_requests
  set status = 'SUCCEEDED',
      result_code = '0',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_stk_request_id;

  return jsonb_build_object(
    'wallet', row_to_json(v_wallet)::jsonb,
    'transaction', row_to_json(v_tx)::jsonb
  );
end;
$function$;

create or replace function public.mark_library_fine_paid_by_daraja(
  p_stk_request_id uuid,
  p_loan_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.daraja_stk_requests%rowtype;
begin
  select * into v_request
  from public.daraja_stk_requests r
  where r.id = p_stk_request_id
  for update;

  if not found then
    raise exception 'Daraja STK request not found';
  end if;

  update public.library_loans
  set fine_paid = true,
      fine_payment_order_id = p_stk_request_id,
      fine_amount = case
        when fine_amount > 0 then fine_amount
        else round(v_request.amount_cents::numeric / 100.0, 2)
      end,
      updated_at = now()
  where id = p_loan_id
    and tenant_id = v_request.tenant_id;

  update public.daraja_stk_requests
  set status = 'SUCCEEDED',
      result_code = '0',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_stk_request_id;
end;
$function$;

create or replace function public.mark_activity_fee_paid_by_daraja(
  p_stk_request_id uuid,
  p_participant_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.daraja_stk_requests%rowtype;
begin
  select * into v_request
  from public.daraja_stk_requests r
  where r.id = p_stk_request_id
  for update;

  if not found then
    raise exception 'Daraja STK request not found';
  end if;

  update public.activity_event_participants
  set fee_paid = true,
      payment_order_id = p_stk_request_id
  where id = p_participant_id
    and tenant_id = v_request.tenant_id;

  update public.daraja_stk_requests
  set status = 'SUCCEEDED',
      result_code = '0',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_stk_request_id;
end;
$function$;

create or replace function public.settle_daraja_c2b_confirmation(
  p_c2b_id uuid
)
returns public.daraja_c2b_transactions
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_c2b public.daraja_c2b_transactions%rowtype;
  v_invoice public.invoices%rowtype;
  v_period_id uuid;
  v_mpesa_account_id uuid;
  v_counter_account_id uuid;
  v_journal_id uuid;
  v_payment_id uuid := gen_random_uuid();
  v_apply_amount numeric(12, 2);
begin
  select * into v_c2b
  from public.daraja_c2b_transactions c
  where c.id = p_c2b_id
  for update;

  if not found then
    raise exception 'C2B transaction record not found';
  end if;

  if v_c2b.journal_entry_id is not null then
    return v_c2b;
  end if;

  perform private.seed_finance_defaults(v_c2b.tenant_id);

  select period.id into v_period_id
  from public.fiscal_periods period
  where period.tenant_id = v_c2b.tenant_id
    and period.status = 'OPEN'
    and current_date between period.start_date and period.end_date
  order by period.start_date desc
  limit 1;

  if v_period_id is null then
    select period.id into v_period_id
    from public.fiscal_periods period
    where period.tenant_id = v_c2b.tenant_id
      and period.status = 'OPEN'
    order by period.end_date desc
    limit 1;
  end if;

  if v_period_id is null then
    raise exception 'No open fiscal period exists for C2B confirmation';
  end if;

  select mapping.account_id into v_mpesa_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_c2b.tenant_id
    and mapping.mapping_key = 'FEE_MPESA';

  -- Try matching open invoice by invoice_number or linked student admission number
  if v_c2b.matched_invoice_id is not null then
    select * into v_invoice
    from public.invoices inv
    where inv.id = v_c2b.matched_invoice_id
      and inv.tenant_id = v_c2b.tenant_id
    for update;
  elsif nullif(trim(v_c2b.bill_ref_number), '') is not null then
    select inv.* into v_invoice
    from public.invoices inv
    where inv.tenant_id = v_c2b.tenant_id
      and upper(inv.invoice_number) = upper(trim(v_c2b.bill_ref_number))
      and inv.status in ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE')
    for update
    limit 1;

    if not found then
      select inv.* into v_invoice
      from public.invoices inv
      join public.students s on s.id = inv.student_id
      where inv.tenant_id = v_c2b.tenant_id
        and upper(s.admission_number) = upper(trim(v_c2b.bill_ref_number))
        and inv.status in ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE')
      order by inv.due_date asc
      for update
      limit 1;
    end if;
  end if;

  if v_invoice.id is not null and v_invoice.status in ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE') then
    select mapping.account_id into v_counter_account_id
    from public.finance_account_mappings mapping
    where mapping.tenant_id = v_c2b.tenant_id
      and mapping.mapping_key = 'FEE_RECEIVABLE';

    v_apply_amount := least(v_c2b.trans_amount, greatest(0, v_invoice.total_amount - v_invoice.paid_amount));
    if v_apply_amount > 0 then
      v_journal_id := private.post_journal_entry(
        v_c2b.tenant_id,
        v_invoice.branch_id,
        current_date,
        v_period_id,
        'FEE_PAYMENT',
        v_payment_id,
        'M-Pesa C2B Paybill receipt ' || v_c2b.trans_id || ' for ' || v_invoice.invoice_number,
        jsonb_build_array(
          jsonb_build_object('account_id', v_mpesa_account_id, 'debit', v_apply_amount, 'credit', 0, 'memo', 'M-Pesa C2B receipt'),
          jsonb_build_object('account_id', v_counter_account_id, 'debit', 0, 'credit', v_apply_amount, 'memo', 'Reduce fees receivable')
        )
      );

      insert into public.fee_payments (
        id, tenant_id, branch_id, invoice_id, amount, method, reference, journal_entry_id
      )
      values (
        v_payment_id,
        v_c2b.tenant_id,
        v_invoice.branch_id,
        v_invoice.id,
        v_apply_amount,
        'MPESA',
        v_c2b.trans_id,
        v_journal_id
      );

      perform set_config('darasa360.allow_invoice_payment', 'on', true);
      update public.invoices
      set paid_amount = paid_amount + v_apply_amount,
          status = case
            when paid_amount + v_apply_amount >= total_amount then 'PAID'::public.invoice_status
            else 'PARTIALLY_PAID'::public.invoice_status
          end
      where id = v_invoice.id;
      perform set_config('darasa360.allow_invoice_payment', 'off', true);

      update public.daraja_c2b_transactions
      set matched_invoice_id = v_invoice.id,
          matched_student_id = v_invoice.student_id,
          fee_payment_id = v_payment_id,
          journal_entry_id = v_journal_id,
          branch_id = v_invoice.branch_id,
          status = 'CONFIRMED'
      where id = v_c2b.id
      returning * into v_c2b;
      return v_c2b;
    end if;
  end if;

  -- Fallback unallocated receipt credit to Unspecified Clearing (1090)
  select mapping.account_id into v_counter_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_c2b.tenant_id
    and mapping.mapping_key = 'FEE_UNSPECIFIED';

  v_journal_id := private.post_journal_entry(
    v_c2b.tenant_id,
    v_c2b.branch_id,
    current_date,
    v_period_id,
    'FEE_PAYMENT',
    v_c2b.id,
    'M-Pesa C2B Paybill receipt ' || v_c2b.trans_id || ' (' || coalesce(nullif(v_c2b.bill_ref_number, ''), 'Unreferenced') || ')',
    jsonb_build_array(
      jsonb_build_object('account_id', v_mpesa_account_id, 'debit', v_c2b.trans_amount, 'credit', 0, 'memo', 'M-Pesa C2B Paybill collection'),
      jsonb_build_object('account_id', v_counter_account_id, 'debit', 0, 'credit', v_c2b.trans_amount, 'memo', 'Unallocated M-Pesa receipt suspense')
    )
  );

  update public.daraja_c2b_transactions
  set journal_entry_id = v_journal_id,
      status = 'CONFIRMED'
  where id = v_c2b.id
  returning * into v_c2b;

  return v_c2b;
end;
$function$;

create or replace function public.post_daraja_b2c_journal(
  p_payout_id uuid
)
returns public.daraja_b2c_payouts
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_payout public.daraja_b2c_payouts%rowtype;
  v_amount numeric(12, 2);
  v_period_id uuid;
  v_mpesa_account_id uuid;
  v_debit_account_id uuid;
  v_journal_id uuid;
  v_source_type text;
begin
  select * into v_payout
  from public.daraja_b2c_payouts b
  where b.id = p_payout_id
  for update;

  if not found then
    raise exception 'Daraja B2C payout not found';
  end if;

  if v_payout.journal_entry_id is not null then
    return v_payout;
  end if;

  v_amount := round(v_payout.amount_cents::numeric / 100.0, 2);
  perform private.seed_finance_defaults(v_payout.tenant_id);

  select period.id into v_period_id
  from public.fiscal_periods period
  where period.tenant_id = v_payout.tenant_id
    and period.status = 'OPEN'
    and current_date between period.start_date and period.end_date
  order by period.start_date desc
  limit 1;

  if v_period_id is null then
    select period.id into v_period_id
    from public.fiscal_periods period
    where period.tenant_id = v_payout.tenant_id
      and period.status = 'OPEN'
    order by period.end_date desc
    limit 1;
  end if;

  if v_period_id is null then
    raise exception 'No open fiscal period exists for Daraja B2C journal posting';
  end if;

  select mapping.account_id into v_mpesa_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_payout.tenant_id
    and mapping.mapping_key = 'FEE_MPESA';

  if v_payout.purpose_category = 'REFUND' then
    select mapping.account_id into v_debit_account_id
    from public.finance_account_mappings mapping
    where mapping.tenant_id = v_payout.tenant_id
      and mapping.mapping_key = 'FEE_INCOME';
    v_source_type := 'ADJUSTMENT';
  else
    select a.id into v_debit_account_id
    from public.accounts a
    where a.tenant_id = v_payout.tenant_id
      and a.code = '5000'
    limit 1;
    v_source_type := 'EXPENSE';
  end if;

  v_journal_id := private.post_journal_entry(
    v_payout.tenant_id,
    v_payout.branch_id,
    current_date,
    v_period_id,
    v_source_type,
    v_payout.id,
    'Daraja B2C ' || v_payout.command_id || ' to ' || v_payout.recipient_name || ' (' || v_payout.party_b || ')',
    jsonb_build_array(
      jsonb_build_object('account_id', v_debit_account_id, 'debit', v_amount, 'credit', 0, 'memo', 'M-Pesa B2C disbursement: ' || v_payout.recipient_name),
      jsonb_build_object('account_id', v_mpesa_account_id, 'debit', 0, 'credit', v_amount, 'memo', 'M-Pesa B2C utility outflow')
    )
  );

  update public.daraja_b2c_payouts
  set status = 'SUCCEEDED',
      journal_entry_id = v_journal_id,
      completed_at = coalesce(completed_at, now())
  where id = v_payout.id
  returning * into v_payout;

  return v_payout;
end;
$function$;

create or replace function public.post_daraja_reversal_journal(
  p_op_id uuid
)
returns public.daraja_transaction_ops
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_op public.daraja_transaction_ops%rowtype;
  v_period_id uuid;
  v_mpesa_account_id uuid;
  v_suspense_account_id uuid;
  v_journal_id uuid;
  v_amount numeric(12, 2);
begin
  select * into v_op
  from public.daraja_transaction_ops o
  where o.id = p_op_id
  for update;

  if not found then
    raise exception 'Daraja reversal operation not found';
  end if;

  if v_op.journal_entry_id is not null then
    return v_op;
  end if;

  v_amount := coalesce(v_op.amount, 0);
  if v_amount <= 0 then
    return v_op;
  end if;

  perform private.seed_finance_defaults(v_op.tenant_id);

  select period.id into v_period_id
  from public.fiscal_periods period
  where period.tenant_id = v_op.tenant_id
    and period.status = 'OPEN'
  order by period.end_date desc
  limit 1;

  if v_period_id is null then
    raise exception 'No open fiscal period exists for M-Pesa reversal journal';
  end if;

  select mapping.account_id into v_mpesa_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_op.tenant_id
    and mapping.mapping_key = 'FEE_MPESA';

  select mapping.account_id into v_suspense_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_op.tenant_id
    and mapping.mapping_key = 'FEE_UNSPECIFIED';

  v_journal_id := private.post_journal_entry(
    v_op.tenant_id,
    v_op.branch_id,
    current_date,
    v_period_id,
    'ADJUSTMENT',
    v_op.id,
    'M-Pesa Reversal for receipt ' || coalesce(v_op.target_transaction_id, ''),
    jsonb_build_array(
      jsonb_build_object('account_id', v_suspense_account_id, 'debit', v_amount, 'credit', 0, 'memo', 'M-Pesa reversal debit adjustment'),
      jsonb_build_object('account_id', v_mpesa_account_id, 'debit', 0, 'credit', v_amount, 'memo', 'M-Pesa clearing reduction from reversal')
    )
  );

  update public.daraja_c2b_transactions
  set status = 'REVERSED'
  where tenant_id = v_op.tenant_id
    and trans_id = v_op.target_transaction_id;

  update public.daraja_transaction_ops
  set status = 'COMPLETED',
      journal_entry_id = v_journal_id
  where id = v_op.id
  returning * into v_op;

  return v_op;
end;
$function$;

revoke all on function public.settle_daraja_stk_invoice(uuid, uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.credit_wallet_from_daraja(uuid, uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.mark_library_fine_paid_by_daraja(uuid, uuid) from public, anon, authenticated;
revoke all on function public.mark_activity_fee_paid_by_daraja(uuid, uuid) from public, anon, authenticated;
revoke all on function public.settle_daraja_c2b_confirmation(uuid) from public, anon, authenticated;
revoke all on function public.post_daraja_b2c_journal(uuid) from public, anon, authenticated;
revoke all on function public.post_daraja_reversal_journal(uuid) from public, anon, authenticated;

grant execute on function public.settle_daraja_stk_invoice(uuid, uuid, bigint, text) to service_role;
grant execute on function public.credit_wallet_from_daraja(uuid, uuid, bigint, text) to service_role;
grant execute on function public.mark_library_fine_paid_by_daraja(uuid, uuid) to service_role;
grant execute on function public.mark_activity_fee_paid_by_daraja(uuid, uuid) to service_role;
grant execute on function public.settle_daraja_c2b_confirmation(uuid) to service_role;
grant execute on function public.post_daraja_b2c_journal(uuid) to service_role;
grant execute on function public.post_daraja_reversal_journal(uuid) to service_role;

notify pgrst, 'reload schema';
