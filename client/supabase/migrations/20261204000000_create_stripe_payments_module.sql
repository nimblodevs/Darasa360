-- Stripe & Link Payments, Connect v2 Payouts, and Tenant SaaS Subscriptions

/* ------------------------------------------------------------------ */
/* 1. Extend Existing Ledger, Wallet, Activity & Library Constraints  */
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
      and t.relname = 'fee_payments'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%method%'
  loop
    execute format('alter table public.fee_payments drop constraint if exists %I', v_constraint_name);
  end loop;
end $$;

alter table public.fee_payments
  add constraint fee_payments_method_check
  check (method in ('CASH', 'BANK', 'MPESA', 'STRIPE', 'UNSPECIFIED'));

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
      and t.relname = 'finance_account_mappings'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%mapping_key%'
  loop
    execute format('alter table public.finance_account_mappings drop constraint if exists %I', v_constraint_name);
  end loop;
end $$;

alter table public.finance_account_mappings
  add constraint finance_account_mappings_key_check
  check (mapping_key in (
    'FEE_RECEIVABLE',
    'FEE_INCOME',
    'FEE_CASH',
    'FEE_BANK',
    'FEE_MPESA',
    'FEE_STRIPE',
    'FEE_UNSPECIFIED'
  ));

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
    'BURSARY',
    'INVOICE_SETTLEMENT',
    'CORRECTION',
    'OTHER'
  ));

alter table public.activity_events
  add column if not exists fee_amount numeric(12, 2) not null default 0 check (fee_amount >= 0),
  add column if not exists currency text check (currency is null or currency ~ '^[A-Z]{3}$');

alter table public.activity_event_participants
  add column if not exists fee_paid boolean not null default false,
  add column if not exists payment_order_id uuid;

alter table public.library_loans
  add column if not exists fine_payment_order_id uuid;

/* ------------------------------------------------------------------ */
/* 2. Seed & Backfill Stripe Clearing Account + Finance Mapping        */
/* ------------------------------------------------------------------ */

create or replace function private.seed_finance_defaults(p_tenant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  account record;
begin
  insert into public.accounts (
    tenant_id, code, name, account_type, normal_balance
  )
  values
    (p_tenant_id, '1000', 'Cash on Hand', 'ASSET', 'DEBIT'),
    (p_tenant_id, '1010', 'Bank Clearing', 'ASSET', 'DEBIT'),
    (p_tenant_id, '1020', 'M-Pesa Clearing', 'ASSET', 'DEBIT'),
    (p_tenant_id, '1025', 'Stripe Clearing', 'ASSET', 'DEBIT'),
    (p_tenant_id, '1030', 'Unclassified Receipts Clearing', 'ASSET', 'DEBIT'),
    (p_tenant_id, '1100', 'Fees Receivable', 'ASSET', 'DEBIT'),
    (p_tenant_id, '3000', 'Retained Earnings', 'EQUITY', 'CREDIT'),
    (p_tenant_id, '4000', 'Fees Income', 'INCOME', 'CREDIT'),
    (p_tenant_id, '5000', 'General Expenses', 'EXPENSE', 'DEBIT')
  on conflict (tenant_id, code) do nothing;

  for account in
    select mapping.mapping_key, mapping.code, mapping.account_type
    from (values
      ('FEE_CASH', '1000', 'ASSET'),
      ('FEE_BANK', '1010', 'ASSET'),
      ('FEE_MPESA', '1020', 'ASSET'),
      ('FEE_STRIPE', '1025', 'ASSET'),
      ('FEE_UNSPECIFIED', '1030', 'ASSET'),
      ('FEE_RECEIVABLE', '1100', 'ASSET'),
      ('FEE_INCOME', '4000', 'INCOME')
    ) as mapping(mapping_key, code, account_type)
  loop
    if not exists (
      select 1
      from public.accounts existing
      where existing.tenant_id = p_tenant_id
        and existing.code = account.code
        and existing.account_type = account.account_type
    ) then
      raise exception 'Default finance account % is missing or has an incompatible type', account.code;
    end if;

    insert into public.finance_account_mappings (tenant_id, mapping_key, account_id)
    select p_tenant_id, account.mapping_key, chart.id
    from public.accounts chart
    where chart.tenant_id = p_tenant_id
      and chart.code = account.code
    on conflict (tenant_id, mapping_key) do nothing;
  end loop;

  insert into public.cost_centres (tenant_id, name)
  values
    (p_tenant_id, 'Academics'),
    (p_tenant_id, 'Boarding'),
    (p_tenant_id, 'Administration'),
    (p_tenant_id, 'Sports'),
    (p_tenant_id, 'Transport')
  on conflict do nothing;

  insert into public.journal_counters (tenant_id)
  values (p_tenant_id)
  on conflict (tenant_id) do nothing;
end;
$function$;

do $$
declare
  v_tenant_id uuid;
begin
  for v_tenant_id in select id from public.tenants loop
    perform private.seed_finance_defaults(v_tenant_id);
  end loop;
end $$;

/* ------------------------------------------------------------------ */
/* 3. Stripe Core Tables                                              */
/* ------------------------------------------------------------------ */

create table if not exists public.stripe_connected_accounts (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  stripe_account_id text not null unique,
  onboarding_status text not null default 'NOT_STARTED'
    check (onboarding_status in ('NOT_STARTED', 'IN_PROGRESS', 'ACTION_REQUIRED', 'ACTIVE')),
  transfers_capability_status text not null default 'inactive',
  requirements_status text not null default 'currently_due',
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  platform_fee_bps integer not null default 150 check (platform_fee_bps between 0 and 2500),
  default_currency text not null default 'KES' check (default_currency ~ '^[A-Z]{3}$'),
  country text not null default 'US',
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tenant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references public.tenants (id) on delete cascade,
  tier text not null default 'CAMPUS_CORE'
    check (tier in ('CAMPUS_CORE', 'MULTI_BRANCH_GROWTH', 'INSTITUTIONAL_ENTERPRISE')),
  billing_interval text not null default 'month'
    check (billing_interval in ('month', 'year')),
  status text not null default 'TRIALING'
    check (status in ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED', 'UNPAID', 'INCOMPLETE')),
  stripe_customer_account_id text,
  stripe_subscription_id text unique,
  stripe_price_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stripe_payment_orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  guardian_id uuid,
  student_id uuid references public.students (id) on delete set null,
  purpose text not null check (
    purpose in ('INVOICE', 'WALLET_TOPUP', 'ACTIVITY_EVENT', 'LIBRARY_FINE', 'TENANT_SUBSCRIPTION')
  ),
  target_entity_id text not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  gross_amount_cents bigint not null check (gross_amount_cents > 0),
  application_fee_cents bigint not null default 0 check (application_fee_cents >= 0),
  status text not null default 'PENDING' check (
    status in ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'REFUNDED', 'DISPUTED', 'CANCELED')
  ),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  stripe_charge_id text,
  stripe_transfer_id text,
  payment_method_type text,
  receipt_url text,
  failure_reason text,
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, idempotency_key)
);

create index if not exists idx_stripe_payment_orders_tenant_created
  on public.stripe_payment_orders (tenant_id, created_at desc);

create index if not exists idx_stripe_payment_orders_target
  on public.stripe_payment_orders (tenant_id, purpose, target_entity_id);

create table if not exists public.stripe_webhook_events (
  stripe_event_id text primary key,
  event_type text not null,
  status text not null default 'PROCESSED' check (status in ('PROCESSED', 'IGNORED', 'FAILED')),
  payload_summary jsonb not null default '{}'::jsonb,
  error_message text,
  processed_at timestamptz not null default now()
);

drop trigger if exists stripe_connected_accounts_set_updated_at on public.stripe_connected_accounts;
create trigger stripe_connected_accounts_set_updated_at
before update on public.stripe_connected_accounts
for each row execute function public.set_updated_at();

drop trigger if exists tenant_subscriptions_set_updated_at on public.tenant_subscriptions;
create trigger tenant_subscriptions_set_updated_at
before update on public.tenant_subscriptions
for each row execute function public.set_updated_at();

drop trigger if exists stripe_payment_orders_set_updated_at on public.stripe_payment_orders;
create trigger stripe_payment_orders_set_updated_at
before update on public.stripe_payment_orders
for each row execute function public.set_updated_at();

/* ------------------------------------------------------------------ */
/* 4. RLS & Grants                                                    */
/* ------------------------------------------------------------------ */

alter table public.stripe_connected_accounts enable row level security;
alter table public.tenant_subscriptions enable row level security;
alter table public.stripe_payment_orders enable row level security;
alter table public.stripe_webhook_events enable row level security;

drop policy if exists stripe_connected_accounts_read on public.stripe_connected_accounts;
create policy stripe_connected_accounts_read on public.stripe_connected_accounts
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists tenant_subscriptions_read on public.tenant_subscriptions;
create policy tenant_subscriptions_read on public.tenant_subscriptions
for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'organization', null::uuid)
  or private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or private.is_platform_admin()
);

drop policy if exists stripe_payment_orders_read on public.stripe_payment_orders;
create policy stripe_payment_orders_read on public.stripe_payment_orders
for select to authenticated
using (
  actor_user_id = (select auth.uid())
  or (guardian_id is not null and private.is_guardian_for(tenant_id, guardian_id))
  or private.can_access_tenant(tenant_id, 'finance', branch_id)
  or private.can_access_tenant(tenant_id, 'invoices', branch_id)
  or private.is_platform_admin()
);

revoke all on
  public.stripe_connected_accounts,
  public.tenant_subscriptions,
  public.stripe_payment_orders,
  public.stripe_webhook_events
from public, anon, authenticated;

grant select on
  public.stripe_connected_accounts,
  public.tenant_subscriptions,
  public.stripe_payment_orders
to authenticated;

grant all on
  public.stripe_connected_accounts,
  public.tenant_subscriptions,
  public.stripe_payment_orders,
  public.stripe_webhook_events
to service_role;

/* ------------------------------------------------------------------ */
/* 5. Update record_invoice_payment_with_details + Webhook RPCs       */
/* ------------------------------------------------------------------ */

create or replace function public.record_invoice_payment_with_details(
  p_invoice_id uuid,
  p_amount numeric,
  p_method text,
  p_reference text,
  p_payment_id uuid
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_invoice public.invoices%rowtype;
  prior_payment public.fee_payments%rowtype;
  target_period_id uuid;
  target_mapping_key text;
  settlement_account_id uuid;
  receivable_account_id uuid;
  target_journal_id uuid;
  payment_reference text := nullif(trim(p_reference), '');
begin
  select * into target_invoice
  from public.invoices invoice
  where invoice.id = p_invoice_id
  for update;

  if not found
    or not private.can_access_tenant(
      target_invoice.tenant_id,
      'invoices',
      target_invoice.branch_id
    )
  then
    raise exception 'Invoice not found or access denied';
  end if;

  select * into prior_payment
  from public.fee_payments payment
  where payment.tenant_id = target_invoice.tenant_id
    and payment.id = p_payment_id;

  if found then
    if (prior_payment.invoice_id, prior_payment.amount, prior_payment.method, prior_payment.reference)
      is distinct from
       (p_invoice_id, p_amount, p_method, payment_reference)
    then
      raise exception 'Payment request id was already used with different details';
    end if;
    return target_invoice;
  end if;

  if p_payment_id is null then
    raise exception 'A payment request id is required';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  if p_amount <> round(p_amount, 2) then
    raise exception 'Payment amount must have no more than two decimal places';
  end if;

  if p_method is null or p_method not in ('CASH', 'BANK', 'MPESA', 'STRIPE', 'UNSPECIFIED') then
    raise exception 'Unsupported payment method';
  end if;

  if target_invoice.status in ('DRAFT', 'VOID') then
    raise exception 'Payments cannot be recorded for draft or void invoices';
  end if;

  if target_invoice.paid_amount + p_amount > target_invoice.total_amount then
    raise exception 'Payment exceeds the invoice balance';
  end if;

  if target_invoice.status = 'PAID'
    or target_invoice.status = 'PARTIALLY_PAID' and target_invoice.paid_amount >= target_invoice.total_amount
  then
    raise exception 'Invoice has no outstanding balance';
  end if;

  if not exists (
    select 1
    from public.finance_settings setting
    where setting.tenant_id = target_invoice.tenant_id
      and setting.base_currency = target_invoice.currency
  ) then
    raise exception 'Invoice currency does not match the school ledger currency';
  end if;

  select period.id into target_period_id
  from public.fiscal_periods period
  where period.tenant_id = target_invoice.tenant_id
    and period.status = 'OPEN'
    and current_date between period.start_date and period.end_date
  order by period.start_date desc
  limit 1;

  if target_period_id is null then
    raise exception 'No open fiscal period exists for the payment date';
  end if;

  target_mapping_key := case p_method
    when 'CASH' then 'FEE_CASH'
    when 'BANK' then 'FEE_BANK'
    when 'MPESA' then 'FEE_MPESA'
    when 'STRIPE' then 'FEE_STRIPE'
    else 'FEE_UNSPECIFIED'
  end;

  select mapping.account_id into settlement_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = target_invoice.tenant_id
    and mapping.mapping_key = target_mapping_key;

  select mapping.account_id into receivable_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = target_invoice.tenant_id
    and mapping.mapping_key = 'FEE_RECEIVABLE';

  if settlement_account_id is null or receivable_account_id is null then
    raise exception 'Fee settlement ledger accounts are not configured';
  end if;

  target_journal_id := private.post_journal_entry(
    target_invoice.tenant_id,
    target_invoice.branch_id,
    current_date,
    target_period_id,
    'FEE_PAYMENT',
    p_payment_id,
    'Payment received for invoice ' || target_invoice.invoice_number,
    jsonb_build_array(
      jsonb_build_object(
        'account_id', settlement_account_id,
        'debit', p_amount,
        'credit', 0,
        'memo', 'Fee payment received'
      ),
      jsonb_build_object(
        'account_id', receivable_account_id,
        'debit', 0,
        'credit', p_amount,
        'memo', 'Reduce fees receivable'
      )
    )
  );

  insert into public.fee_payments (
    id,
    tenant_id,
    branch_id,
    invoice_id,
    amount,
    method,
    reference,
    received_by,
    journal_entry_id
  )
  values (
    p_payment_id,
    target_invoice.tenant_id,
    target_invoice.branch_id,
    p_invoice_id,
    p_amount,
    p_method,
    payment_reference,
    (select auth.uid()),
    target_journal_id
  );

  perform set_config('darasa360.allow_invoice_payment', 'on', true);
  update public.invoices
  set paid_amount = paid_amount + p_amount,
      status = case
        when paid_amount + p_amount = total_amount then 'PAID'::public.invoice_status
        else 'PARTIALLY_PAID'::public.invoice_status
      end
  where id = p_invoice_id
  returning * into target_invoice;
  perform set_config('darasa360.allow_invoice_payment', 'off', true);

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    target_invoice.tenant_id,
    target_invoice.branch_id,
    (select auth.uid()),
    'CREATE',
    'FeePayment',
    p_payment_id::text,
    jsonb_build_object(
      'invoice_id', p_invoice_id,
      'amount', p_amount,
      'method', p_method,
      'reference', payment_reference,
      'journal_entry_id', target_journal_id
    )
  );

  return target_invoice;
end;
$function$;

create or replace function public.settle_stripe_invoice_payment(
  p_payment_order_id uuid,
  p_invoice_id uuid,
  p_amount_cents bigint,
  p_stripe_reference text
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.stripe_payment_orders%rowtype;
  v_invoice public.invoices%rowtype;
  v_prior public.fee_payments%rowtype;
  v_amount numeric(12, 2);
  v_period_id uuid;
  v_settlement_account_id uuid;
  v_receivable_account_id uuid;
  v_journal_id uuid;
  v_ref text := left(coalesce(nullif(trim(p_stripe_reference), ''), p_payment_order_id::text), 120);
begin
  select * into v_order
  from public.stripe_payment_orders o
  where o.id = p_payment_order_id
  for update;

  if not found then
    raise exception 'Stripe payment order not found';
  end if;

  select * into v_invoice
  from public.invoices inv
  where inv.id = p_invoice_id
    and inv.tenant_id = v_order.tenant_id
  for update;

  if not found then
    raise exception 'Target invoice not found';
  end if;

  select * into v_prior
  from public.fee_payments fp
  where fp.tenant_id = v_invoice.tenant_id
    and fp.id = p_payment_order_id;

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
    raise exception 'No open fiscal period exists for Stripe fee settlement';
  end if;

  select mapping.account_id into v_settlement_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_invoice.tenant_id
    and mapping.mapping_key = 'FEE_STRIPE';

  select mapping.account_id into v_receivable_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = v_invoice.tenant_id
    and mapping.mapping_key = 'FEE_RECEIVABLE';

  if v_settlement_account_id is null or v_receivable_account_id is null then
    raise exception 'Stripe settlement ledger accounts are not configured';
  end if;

  v_journal_id := private.post_journal_entry(
    v_invoice.tenant_id,
    v_invoice.branch_id,
    current_date,
    v_period_id,
    'FEE_PAYMENT',
    p_payment_order_id,
    'Stripe online payment for invoice ' || v_invoice.invoice_number,
    jsonb_build_array(
      jsonb_build_object(
        'account_id', v_settlement_account_id,
        'debit', v_amount,
        'credit', 0,
        'memo', 'Stripe clearing receipt'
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
    p_payment_order_id,
    v_invoice.tenant_id,
    v_invoice.branch_id,
    v_invoice.id,
    v_amount,
    'STRIPE',
    v_ref,
    v_order.actor_user_id,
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

  update public.stripe_payment_orders
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_order_id;

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_invoice.tenant_id,
    v_invoice.branch_id,
    v_order.actor_user_id,
    'STRIPE_SETTLE',
    'FeePayment',
    p_payment_order_id::text,
    jsonb_build_object('invoice_id', v_invoice.id, 'amount', v_amount, 'reference', v_ref)
  );

  return v_invoice;
end;
$function$;

create or replace function public.credit_wallet_from_stripe(
  p_payment_order_id uuid,
  p_guardian_id uuid,
  p_amount_cents bigint,
  p_description text default 'Stripe & Link wallet top-up'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.stripe_payment_orders%rowtype;
  v_wallet public.wallets%rowtype;
  v_existing_tx public.wallet_transactions%rowtype;
  v_new_balance bigint;
  v_tx public.wallet_transactions%rowtype;
  v_idem text := 'stripe_order:' || p_payment_order_id::text;
begin
  select * into v_order
  from public.stripe_payment_orders o
  where o.id = p_payment_order_id
  for update;

  if not found then
    raise exception 'Stripe payment order not found';
  end if;

  select * into v_wallet
  from public.wallets w
  where w.tenant_id = v_order.tenant_id
    and w.guardian_id = p_guardian_id
  for update;

  if not found then
    insert into public.wallets (tenant_id, guardian_id, currency, balance_cents)
    values (v_order.tenant_id, p_guardian_id, v_order.currency, 0)
    returning * into v_wallet;
  end if;

  select * into v_existing_tx
  from public.wallet_transactions wt
  where wt.tenant_id = v_order.tenant_id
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
    v_order.tenant_id,
    v_wallet.id,
    p_guardian_id,
    'CREDIT',
    p_amount_cents,
    v_new_balance,
    left(coalesce(nullif(trim(p_description), ''), 'Stripe & Link wallet top-up'), 200),
    'STRIPE_TOPUP',
    v_order.actor_user_id,
    v_idem
  )
  returning * into v_tx;

  update public.wallets
  set balance_cents = v_new_balance,
      last_transaction_at = now(),
      updated_at = now()
  where id = v_wallet.id
  returning * into v_wallet;

  update public.stripe_payment_orders
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_order_id;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_order.tenant_id,
    v_order.actor_user_id,
    'WALLET_STRIPE_TOPUP',
    'Wallet',
    v_wallet.id::text,
    jsonb_build_object('amount_cents', p_amount_cents, 'payment_order_id', p_payment_order_id)
  );

  return jsonb_build_object(
    'wallet', row_to_json(v_wallet)::jsonb,
    'transaction', row_to_json(v_tx)::jsonb
  );
end;
$function$;

create or replace function public.mark_library_fine_paid_by_stripe(
  p_payment_order_id uuid,
  p_loan_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.stripe_payment_orders%rowtype;
begin
  select * into v_order
  from public.stripe_payment_orders o
  where o.id = p_payment_order_id
  for update;

  if not found then
    raise exception 'Stripe payment order not found';
  end if;

  update public.library_loans
  set fine_paid = true,
      fine_payment_order_id = p_payment_order_id,
      fine_amount = case
        when fine_amount > 0 then fine_amount
        else round(v_order.gross_amount_cents::numeric / 100.0, 2)
      end,
      updated_at = now()
  where id = p_loan_id
    and tenant_id = v_order.tenant_id;

  update public.stripe_payment_orders
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_order_id;

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_order.tenant_id,
    v_order.branch_id,
    v_order.actor_user_id,
    'STRIPE_LIBRARY_FINE',
    'LibraryLoan',
    p_loan_id::text,
    jsonb_build_object('payment_order_id', p_payment_order_id, 'amount_cents', v_order.gross_amount_cents)
  );
end;
$function$;

create or replace function public.mark_activity_fee_paid_by_stripe(
  p_payment_order_id uuid,
  p_participant_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.stripe_payment_orders%rowtype;
begin
  select * into v_order
  from public.stripe_payment_orders o
  where o.id = p_payment_order_id
  for update;

  if not found then
    raise exception 'Stripe payment order not found';
  end if;

  update public.activity_event_participants
  set fee_paid = true,
      payment_order_id = p_payment_order_id
  where id = p_participant_id
    and tenant_id = v_order.tenant_id;

  update public.stripe_payment_orders
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_order_id;

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_order.tenant_id,
    v_order.branch_id,
    v_order.actor_user_id,
    'STRIPE_ACTIVITY_FEE',
    'ActivityEventParticipant',
    p_participant_id::text,
    jsonb_build_object('payment_order_id', p_payment_order_id, 'amount_cents', v_order.gross_amount_cents)
  );
end;
$function$;

revoke all on function public.settle_stripe_invoice_payment(uuid, uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.credit_wallet_from_stripe(uuid, uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.mark_library_fine_paid_by_stripe(uuid, uuid) from public, anon, authenticated;
revoke all on function public.mark_activity_fee_paid_by_stripe(uuid, uuid) from public, anon, authenticated;

grant execute on function public.settle_stripe_invoice_payment(uuid, uuid, bigint, text) to service_role;
grant execute on function public.credit_wallet_from_stripe(uuid, uuid, bigint, text) to service_role;
grant execute on function public.mark_library_fine_paid_by_stripe(uuid, uuid) to service_role;
grant execute on function public.mark_activity_fee_paid_by_stripe(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
