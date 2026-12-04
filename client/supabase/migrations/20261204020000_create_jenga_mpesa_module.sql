-- Jenga API v3 M-Pesa STK / USSD Push (Account-Based Settlement)

/* ------------------------------------------------------------------ */
/* 1. Allow MPESA_TOPUP on wallet_transactions                        */
/* ------------------------------------------------------------------ */

do $$
declare
  v_constraint_name text;
begin
  for v_constraint_name in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'wallet_transactions'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%reason_code%'
  loop
    execute format('alter table public.wallet_transactions drop constraint if exists %I', v_constraint_name);
  end loop;
end $$;

alter table public.wallet_transactions
  add constraint wallet_transactions_reason_code_check
  check (reason_code in (
    'CASH_TOPUP',
    'STRIPE_TOPUP',
    'MPESA_TOPUP',
    'BURSARY',
    'INVOICE_SETTLEMENT',
    'CORRECTION',
    'OTHER'
  ));

/* ------------------------------------------------------------------ */
/* 2. Jenga Merchant Config & Payment Requests Tables                 */
/* ------------------------------------------------------------------ */

create table if not exists public.jenga_merchant_configs (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  account_number text not null check (length(trim(account_number)) between 6 and 32),
  account_name text not null check (length(trim(account_name)) between 2 and 120),
  country_code text not null default 'KE' check (country_code ~ '^[A-Z]{2}$'),
  default_telco text not null default 'Safaricom' check (default_telco in ('Safaricom', 'Airtel', 'Equitel')),
  is_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.jenga_payment_requests (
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
  payment_ref text not null unique check (payment_ref ~ '^[A-Z0-9]{6}$'),
  mobile_number text not null check (mobile_number ~ '^254[17][0-9]{8}$'),
  telco text not null check (telco in ('Safaricom', 'Airtel', 'Equitel')),
  push_type text not null default 'STK' check (push_type in ('STK', 'USSD')),
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  amount_cents bigint not null check (amount_cents > 0),
  merchant_account_number text not null,
  status text not null default 'PENDING' check (
    status in ('PENDING', 'ACKNOWLEDGED', 'SUCCEEDED', 'FAILED', 'CANCELED')
  ),
  jenga_transaction_id text,
  telco_reference text,
  debited_amount numeric(12, 2),
  charge_amount numeric(12, 2),
  failure_reason text,
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, idempotency_key)
);

create index if not exists idx_jenga_payment_requests_tenant_created
  on public.jenga_payment_requests (tenant_id, created_at desc);

create index if not exists idx_jenga_payment_requests_target
  on public.jenga_payment_requests (tenant_id, purpose, target_entity_id);

drop trigger if exists jenga_merchant_configs_set_updated_at on public.jenga_merchant_configs;
create trigger jenga_merchant_configs_set_updated_at
before update on public.jenga_merchant_configs
for each row execute function public.set_updated_at();

drop trigger if exists jenga_payment_requests_set_updated_at on public.jenga_payment_requests;
create trigger jenga_payment_requests_set_updated_at
before update on public.jenga_payment_requests
for each row execute function public.set_updated_at();

/* ------------------------------------------------------------------ */
/* 3. RLS & Grants                                                    */
/* ------------------------------------------------------------------ */

alter table public.jenga_merchant_configs enable row level security;
alter table public.jenga_payment_requests enable row level security;

drop policy if exists jenga_merchant_configs_read on public.jenga_merchant_configs;
create policy jenga_merchant_configs_read on public.jenga_merchant_configs
for select to authenticated
using (
  tenant_id = private.current_tenant_id()
  or private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists jenga_merchant_configs_insert on public.jenga_merchant_configs;
create policy jenga_merchant_configs_insert on public.jenga_merchant_configs
for insert to authenticated
with check (
  private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists jenga_merchant_configs_update on public.jenga_merchant_configs;
create policy jenga_merchant_configs_update on public.jenga_merchant_configs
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

drop policy if exists jenga_payment_requests_read on public.jenga_payment_requests;
create policy jenga_payment_requests_read on public.jenga_payment_requests
for select to authenticated
using (
  actor_user_id = (select auth.uid())
  or (guardian_id is not null and private.is_guardian_for(tenant_id, guardian_id))
  or private.can_access_tenant(tenant_id, 'finance', branch_id)
  or private.can_access_tenant(tenant_id, 'invoices', branch_id)
  or private.is_platform_admin()
);

revoke all on
  public.jenga_merchant_configs,
  public.jenga_payment_requests
from public, anon, authenticated;

grant select, insert, update on
  public.jenga_merchant_configs
to authenticated;

grant select on
  public.jenga_payment_requests
to authenticated;

grant all on
  public.jenga_merchant_configs,
  public.jenga_payment_requests
to service_role;

/* ------------------------------------------------------------------ */
/* 4. Webhook Settlement RPCs (Service Role Only)                     */
/* ------------------------------------------------------------------ */

create or replace function public.settle_jenga_invoice_payment(
  p_payment_request_id uuid,
  p_invoice_id uuid,
  p_amount_cents bigint,
  p_telco_reference text
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.jenga_payment_requests%rowtype;
  v_invoice public.invoices%rowtype;
  v_prior public.fee_payments%rowtype;
  v_amount numeric(12, 2);
  v_period_id uuid;
  v_settlement_account_id uuid;
  v_receivable_account_id uuid;
  v_journal_id uuid;
  v_ref text := left(coalesce(nullif(trim(p_telco_reference), ''), p_payment_request_id::text), 120);
begin
  select * into v_request
  from public.jenga_payment_requests r
  where r.id = p_payment_request_id
  for update;

  if not found then
    raise exception 'Jenga payment request not found';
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
    and fp.id = p_payment_request_id;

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
    raise exception 'No open fiscal period exists for Jenga M-Pesa fee settlement';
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
    p_payment_request_id,
    'Jenga M-Pesa STK payment for invoice ' || v_invoice.invoice_number,
    jsonb_build_array(
      jsonb_build_object(
        'account_id', v_settlement_account_id,
        'debit', v_amount,
        'credit', 0,
        'memo', 'M-Pesa clearing receipt (Jenga)'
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
    p_payment_request_id,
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

  update public.jenga_payment_requests
  set status = 'SUCCEEDED',
      telco_reference = coalesce(nullif(trim(p_telco_reference), ''), telco_reference),
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_request_id;

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_invoice.tenant_id,
    v_invoice.branch_id,
    v_request.actor_user_id,
    'JENGA_MPESA_SETTLE',
    'FeePayment',
    p_payment_request_id::text,
    jsonb_build_object('invoice_id', v_invoice.id, 'amount', v_amount, 'reference', v_ref, 'payment_ref', v_request.payment_ref)
  );

  return v_invoice;
end;
$function$;

create or replace function public.credit_wallet_from_jenga(
  p_payment_request_id uuid,
  p_guardian_id uuid,
  p_amount_cents bigint,
  p_description text default 'Jenga M-Pesa wallet top-up'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.jenga_payment_requests%rowtype;
  v_wallet public.wallets%rowtype;
  v_existing_tx public.wallet_transactions%rowtype;
  v_new_balance bigint;
  v_tx public.wallet_transactions%rowtype;
  v_idem text := 'jenga_request:' || p_payment_request_id::text;
begin
  select * into v_request
  from public.jenga_payment_requests r
  where r.id = p_payment_request_id
  for update;

  if not found then
    raise exception 'Jenga payment request not found';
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
    left(coalesce(nullif(trim(p_description), ''), 'Jenga M-Pesa wallet top-up'), 200),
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

  update public.jenga_payment_requests
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_request_id;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_request.tenant_id,
    v_request.actor_user_id,
    'WALLET_JENGA_MPESA_TOPUP',
    'Wallet',
    v_wallet.id::text,
    jsonb_build_object('amount_cents', p_amount_cents, 'payment_request_id', p_payment_request_id, 'payment_ref', v_request.payment_ref)
  );

  return jsonb_build_object(
    'wallet', row_to_json(v_wallet)::jsonb,
    'transaction', row_to_json(v_tx)::jsonb
  );
end;
$function$;

create or replace function public.mark_library_fine_paid_by_jenga(
  p_payment_request_id uuid,
  p_loan_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.jenga_payment_requests%rowtype;
begin
  select * into v_request
  from public.jenga_payment_requests r
  where r.id = p_payment_request_id
  for update;

  if not found then
    raise exception 'Jenga payment request not found';
  end if;

  update public.library_loans
  set fine_paid = true,
      fine_payment_order_id = p_payment_request_id,
      fine_amount = case
        when fine_amount > 0 then fine_amount
        else round(v_request.amount_cents::numeric / 100.0, 2)
      end,
      updated_at = now()
  where id = p_loan_id
    and tenant_id = v_request.tenant_id;

  update public.jenga_payment_requests
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_request_id;

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_request.tenant_id,
    v_request.branch_id,
    v_request.actor_user_id,
    'JENGA_LIBRARY_FINE',
    'LibraryLoan',
    p_loan_id::text,
    jsonb_build_object('payment_request_id', p_payment_request_id, 'amount_cents', v_request.amount_cents, 'payment_ref', v_request.payment_ref)
  );
end;
$function$;

create or replace function public.mark_activity_fee_paid_by_jenga(
  p_payment_request_id uuid,
  p_participant_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.jenga_payment_requests%rowtype;
begin
  select * into v_request
  from public.jenga_payment_requests r
  where r.id = p_payment_request_id
  for update;

  if not found then
    raise exception 'Jenga payment request not found';
  end if;

  update public.activity_event_participants
  set fee_paid = true,
      payment_order_id = p_payment_request_id
  where id = p_participant_id
    and tenant_id = v_request.tenant_id;

  update public.jenga_payment_requests
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_request_id;

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_request.tenant_id,
    v_request.branch_id,
    v_request.actor_user_id,
    'JENGA_ACTIVITY_FEE',
    'ActivityEventParticipant',
    p_participant_id::text,
    jsonb_build_object('payment_request_id', p_payment_request_id, 'amount_cents', v_request.amount_cents, 'payment_ref', v_request.payment_ref)
  );
end;
$function$;

revoke all on function public.settle_jenga_invoice_payment(uuid, uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.credit_wallet_from_jenga(uuid, uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.mark_library_fine_paid_by_jenga(uuid, uuid) from public, anon, authenticated;
revoke all on function public.mark_activity_fee_paid_by_jenga(uuid, uuid) from public, anon, authenticated;

grant execute on function public.settle_jenga_invoice_payment(uuid, uuid, bigint, text) to service_role;
grant execute on function public.credit_wallet_from_jenga(uuid, uuid, bigint, text) to service_role;
grant execute on function public.mark_library_fine_paid_by_jenga(uuid, uuid) to service_role;
grant execute on function public.mark_activity_fee_paid_by_jenga(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
