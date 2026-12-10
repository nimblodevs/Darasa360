-- Finance GL Hardening, Complete Phase 1 Controls, and Phase 3-4 Budgeting / Expenses / Petty Cash
-- Adapts the Finance Back-Office Implementation Guide onto Darasa360's Supabase + PostgreSQL RLS/RPC architecture.

/* ------------------------------------------------------------------ */
/* 1. Core Accounting Schema Extensions                               */
/* ------------------------------------------------------------------ */

alter table public.finance_settings
  add column if not exists allow_negative_stock boolean not null default false,
  add column if not exists strict_budget boolean not null default false,
  add column if not exists vat_recoverable boolean not null default false,
  add column if not exists match_tolerance_pct numeric(5, 2) not null default 5.00
    check (match_tolerance_pct >= 0 and match_tolerance_pct <= 100),
  add column if not exists default_payment_terms_days integer not null default 30
    check (default_payment_terms_days >= 0 and default_payment_terms_days <= 365),
  add column if not exists receipt_required_above numeric(12, 2) not null default 1000.00
    check (receipt_required_above >= 0);

alter table public.fiscal_periods
  add column if not exists locked_by uuid references public.profiles (id) on delete set null,
  add column if not exists locked_at timestamptz;

alter table public.accounts
  add column if not exists is_system boolean not null default false;

alter table public.finance_account_mappings
  drop constraint if exists finance_account_mappings_mapping_key_check;

alter table public.finance_account_mappings
  add constraint finance_account_mappings_mapping_key_check
  check (mapping_key in (
    'FEE_RECEIVABLE',
    'FEE_INCOME',
    'FEE_CASH',
    'FEE_BANK',
    'FEE_MPESA',
    'FEE_STRIPE',
    'FEE_UNSPECIFIED',
    'FEES_ADVANCE',
    'GRNI',
    'ACCOUNTS_PAYABLE',
    'VAT_INPUT',
    'WHT_PAYABLE',
    'PURCHASE_PRICE_VARIANCE',
    'COGS',
    'STOCK_SALES_INCOME',
    'INVENTORY_LOSS',
    'PETTY_CASH',
    'SUSPENSE',
    'ACCUMULATED_SURPLUS',
    'LIBRARY_FINE_INCOME',
    'ACTIVITY_INCOME',
    'BURSARY_EXPENSE'
  ));

alter table public.journal_entries
  add column if not exists reference text,
  add column if not exists idempotency_key text;

create unique index if not exists journal_entries_idempotency_uidx
  on public.journal_entries (tenant_id, idempotency_key)
  where idempotency_key is not null;

alter table public.journal_entries
  drop constraint if exists journal_entries_source_type_check;

alter table public.journal_entries
  add constraint journal_entries_source_type_check
  check (source_type in (
    'MANUAL',
    'FEE_INVOICE',
    'FEE_PAYMENT',
    'EXPENSE',
    'SUPPLIER_INVOICE',
    'SUPPLIER_PAYMENT',
    'STOCK_ISSUE',
    'STOCK_SALE',
    'STOCK_ADJUSTMENT',
    'GOODS_RECEIPT',
    'PETTY_CASH',
    'OPENING_BALANCE',
    'REVERSAL',
    'WALLET_TOPUP',
    'WALLET_SETTLEMENT',
    'ADJUSTMENT'
  ));

alter table public.fee_payments
  drop constraint if exists fee_payments_method_check;

alter table public.fee_payments
  add constraint fee_payments_method_check
  check (method in ('CASH', 'BANK', 'MPESA', 'STRIPE', 'WALLET', 'UNSPECIFIED'));

create table if not exists public.document_sequences (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  doc_type text not null,
  fiscal_year integer not null,
  last_number bigint not null default 0 check (last_number >= 0),
  primary key (tenant_id, doc_type, fiscal_year)
);

/* ------------------------------------------------------------------ */
/* 2. Deferred Double-Entry Balance Constraint Trigger                */
/* ------------------------------------------------------------------ */

create or replace function private.check_journal_entry_balanced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry_id uuid;
  v_total_debit numeric(14, 2);
  v_total_credit numeric(14, 2);
  v_line_count bigint;
begin
  v_entry_id := coalesce(new.entry_id, old.entry_id);
  if v_entry_id is null then
    return null;
  end if;

  select
    count(*),
    coalesce(sum(l.debit), 0),
    coalesce(sum(l.credit), 0)
  into v_line_count, v_total_debit, v_total_credit
  from public.journal_lines l
  where l.entry_id = v_entry_id;

  if v_line_count < 2 or v_total_debit <= 0 or v_total_debit <> v_total_credit then
    raise exception 'GL_UNBALANCED: Journal entry % must have at least 2 lines with equal positive debits (%) and credits (%)',
      v_entry_id, v_total_debit, v_total_credit;
  end if;

  return null;
end;
$function$;

drop trigger if exists trg_journal_balanced on public.journal_lines;
create constraint trigger trg_journal_balanced
after insert or update or delete on public.journal_lines
deferrable initially deferred
for each row execute function private.check_journal_entry_balanced();

/* ------------------------------------------------------------------ */
/* 3. Expanded Chart of Accounts, Mappings & Cost Centres Seeding     */
/* ------------------------------------------------------------------ */

create or replace function private.seed_finance_defaults(p_tenant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_rec record;
  v_asset_hdr uuid;
  v_liab_hdr uuid;
  v_eq_hdr uuid;
  v_inc_hdr uuid;
  v_exp_hdr uuid;
begin
  -- Top-level non-postable group headers (use 4-char codes that do not collide with 1000/3000/4000/5000)
  insert into public.accounts (tenant_id, code, name, account_type, is_postable, normal_balance, is_system)
  values
    (p_tenant_id, '1000-H', 'Assets', 'ASSET', false, 'DEBIT', true),
    (p_tenant_id, '2000-H', 'Liabilities', 'LIABILITY', false, 'CREDIT', true),
    (p_tenant_id, '3000-H', 'Equity & Reserves', 'EQUITY', false, 'CREDIT', true),
    (p_tenant_id, '4000-H', 'Income & Revenue', 'INCOME', false, 'CREDIT', true),
    (p_tenant_id, '5000-H', 'Expenses & Cost of Goods', 'EXPENSE', false, 'DEBIT', true)
  on conflict (tenant_id, code) do update
    set is_system = true;

  select id into v_asset_hdr from public.accounts where tenant_id = p_tenant_id and code = '1000-H';
  select id into v_liab_hdr from public.accounts where tenant_id = p_tenant_id and code = '2000-H';
  select id into v_eq_hdr from public.accounts where tenant_id = p_tenant_id and code = '3000-H';
  select id into v_inc_hdr from public.accounts where tenant_id = p_tenant_id and code = '4000-H';
  select id into v_exp_hdr from public.accounts where tenant_id = p_tenant_id and code = '5000-H';

  -- Postable default COA (preserving original 1000..5000 codes & adding full back-office chart)
  insert into public.accounts (tenant_id, code, name, account_type, parent_id, is_postable, normal_balance, is_system)
  values
    -- Assets
    (p_tenant_id, '1000', 'Cash on Hand', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1005', 'Petty Cash Float', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1010', 'Bank Clearing', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1020', 'M-Pesa Clearing', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1025', 'Stripe Clearing', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1030', 'Unclassified Receipts Clearing', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1100', 'Fees Receivable', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1200', 'Suspense Account', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1310', 'Food & Catering Inventory', 'ASSET', v_asset_hdr, true, 'DEBIT', false),
    (p_tenant_id, '1320', 'Stationery & Books Inventory', 'ASSET', v_asset_hdr, true, 'DEBIT', false),
    (p_tenant_id, '1330', 'Uniforms Inventory', 'ASSET', v_asset_hdr, true, 'DEBIT', false),
    (p_tenant_id, '1340', 'Maintenance & Lab Supplies', 'ASSET', v_asset_hdr, true, 'DEBIT', false),
    (p_tenant_id, '1400', 'VAT Input Recoverable', 'ASSET', v_asset_hdr, true, 'DEBIT', true),
    (p_tenant_id, '1500', 'Property, Plant & Equipment', 'ASSET', v_asset_hdr, true, 'DEBIT', false),
    -- Liabilities
    (p_tenant_id, '2100', 'Accounts Payable', 'LIABILITY', v_liab_hdr, true, 'CREDIT', true),
    (p_tenant_id, '2110', 'Goods Received Not Invoiced (GRNI)', 'LIABILITY', v_liab_hdr, true, 'CREDIT', true),
    (p_tenant_id, '2200', 'Fees Received in Advance', 'LIABILITY', v_liab_hdr, true, 'CREDIT', true),
    (p_tenant_id, '2300', 'Withholding Tax Payable', 'LIABILITY', v_liab_hdr, true, 'CREDIT', true),
    -- Equity
    (p_tenant_id, '3000', 'Retained Earnings', 'EQUITY', v_eq_hdr, true, 'CREDIT', true),
    (p_tenant_id, '3100', 'Opening Balance Equity', 'EQUITY', v_eq_hdr, true, 'CREDIT', true),
    (p_tenant_id, '3200', 'Accumulated Surplus / Deficit', 'EQUITY', v_eq_hdr, true, 'CREDIT', true),
    -- Income
    (p_tenant_id, '4000', 'Fees Income', 'INCOME', v_inc_hdr, true, 'CREDIT', true),
    (p_tenant_id, '4100', 'Library Fines Income', 'INCOME', v_inc_hdr, true, 'CREDIT', true),
    (p_tenant_id, '4200', 'Co-curricular & Trips Income', 'INCOME', v_inc_hdr, true, 'CREDIT', true),
    (p_tenant_id, '4300', 'Uniform & Bookshop Sales Income', 'INCOME', v_inc_hdr, true, 'CREDIT', true),
    -- Expenses
    (p_tenant_id, '5000', 'General Expenses', 'EXPENSE', v_exp_hdr, true, 'DEBIT', true),
    (p_tenant_id, '5100', 'Cost of Goods Sold (Stores)', 'EXPENSE', v_exp_hdr, true, 'DEBIT', true),
    (p_tenant_id, '5200', 'Staff & Payroll Expenses', 'EXPENSE', v_exp_hdr, true, 'DEBIT', false),
    (p_tenant_id, '5250', 'Bursaries & Fee Waivers', 'EXPENSE', v_exp_hdr, true, 'DEBIT', true),
    (p_tenant_id, '5300', 'Boarding & Catering Expenses', 'EXPENSE', v_exp_hdr, true, 'DEBIT', false),
    (p_tenant_id, '5400', 'Utilities & Facility Expenses', 'EXPENSE', v_exp_hdr, true, 'DEBIT', false),
    (p_tenant_id, '5500', 'Repairs & Maintenance', 'EXPENSE', v_exp_hdr, true, 'DEBIT', false),
    (p_tenant_id, '5600', 'Teaching & Learning Supplies', 'EXPENSE', v_exp_hdr, true, 'DEBIT', false),
    (p_tenant_id, '5700', 'Transport & Fuel', 'EXPENSE', v_exp_hdr, true, 'DEBIT', false),
    (p_tenant_id, '5800', 'Administrative & Office Expenses', 'EXPENSE', v_exp_hdr, true, 'DEBIT', false),
    (p_tenant_id, '5850', 'Bank & Mobile Money Charges', 'EXPENSE', v_exp_hdr, true, 'DEBIT', false),
    (p_tenant_id, '5900', 'Purchase Price Variance', 'EXPENSE', v_exp_hdr, true, 'DEBIT', true),
    (p_tenant_id, '5950', 'Inventory Loss & Write-offs', 'EXPENSE', v_exp_hdr, true, 'DEBIT', true)
  on conflict (tenant_id, code) do nothing;

  -- Mark core system accounts & attach parent headers if unset
  update public.accounts a
  set parent_id = case a.account_type
      when 'ASSET' then v_asset_hdr
      when 'LIABILITY' then v_liab_hdr
      when 'EQUITY' then v_eq_hdr
      when 'INCOME' then v_inc_hdr
      else v_exp_hdr
    end
  where a.tenant_id = p_tenant_id
    and a.parent_id is null
    and a.code not in ('1000-H', '2000-H', '3000-H', '4000-H', '5000-H');

  update public.accounts
  set is_system = true
  where tenant_id = p_tenant_id
    and code in ('1000','1005','1010','1020','1025','1030','1100','1200','1400','2100','2110','2200','2300','3000','3100','3200','4000','4100','4200','4300','5000','5100','5250','5900','5950');

  for v_rec in
    select m.mapping_key, m.code
    from (values
      ('FEE_CASH', '1000'),
      ('PETTY_CASH', '1005'),
      ('FEE_BANK', '1010'),
      ('FEE_MPESA', '1020'),
      ('FEE_STRIPE', '1025'),
      ('FEE_UNSPECIFIED', '1030'),
      ('FEE_RECEIVABLE', '1100'),
      ('SUSPENSE', '1200'),
      ('VAT_INPUT', '1400'),
      ('ACCOUNTS_PAYABLE', '2100'),
      ('GRNI', '2110'),
      ('FEES_ADVANCE', '2200'),
      ('WHT_PAYABLE', '2300'),
      ('ACCUMULATED_SURPLUS', '3200'),
      ('FEE_INCOME', '4000'),
      ('LIBRARY_FINE_INCOME', '4100'),
      ('ACTIVITY_INCOME', '4200'),
      ('STOCK_SALES_INCOME', '4300'),
      ('COGS', '5100'),
      ('BURSARY_EXPENSE', '5250'),
      ('PURCHASE_PRICE_VARIANCE', '5900'),
      ('INVENTORY_LOSS', '5950')
    ) as m(mapping_key, code)
  loop
    insert into public.finance_account_mappings (tenant_id, mapping_key, account_id)
    select p_tenant_id, v_rec.mapping_key, chart.id
    from public.accounts chart
    where chart.tenant_id = p_tenant_id
      and chart.code = v_rec.code
    on conflict (tenant_id, mapping_key) do nothing;
  end loop;

  insert into public.cost_centres (tenant_id, name)
  values
    (p_tenant_id, 'Academics'),
    (p_tenant_id, 'Boarding'),
    (p_tenant_id, 'Administration'),
    (p_tenant_id, 'Sports'),
    (p_tenant_id, 'Transport'),
    (p_tenant_id, 'Kitchen'),
    (p_tenant_id, 'Maintenance')
  on conflict do nothing;

  insert into public.journal_counters (tenant_id)
  values (p_tenant_id)
  on conflict (tenant_id) do nothing;
end;
$function$;

do $$
declare
  v_tid uuid;
begin
  for v_tid in select id from public.tenants
  loop
    perform private.seed_finance_defaults(v_tid);
  end loop;
end;
$$;

/* ------------------------------------------------------------------ */
/* 4. Core Posting & Sequence Helpers                                 */
/* ------------------------------------------------------------------ */

create or replace function private.next_document_no(
  p_tenant_id uuid,
  p_doc_type text,
  p_prefix text,
  p_year integer default extract(year from current_date)::integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_next bigint;
begin
  insert into public.document_sequences (tenant_id, doc_type, fiscal_year, last_number)
  values (p_tenant_id, p_doc_type, p_year, 0)
  on conflict (tenant_id, doc_type, fiscal_year) do nothing;

  update public.document_sequences
  set last_number = last_number + 1
  where tenant_id = p_tenant_id
    and doc_type = p_doc_type
    and fiscal_year = p_year
  returning last_number into v_next;

  return p_prefix || '-' || p_year::text || '-' || lpad(v_next::text, 5, '0');
end;
$function$;

create or replace function private.resolve_open_period(
  p_tenant_id uuid,
  p_entry_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period_id uuid;
begin
  select p.id into v_period_id
  from public.fiscal_periods p
  join public.fiscal_years y
    on y.tenant_id = p.tenant_id
   and y.id = p.fiscal_year_id
  where p.tenant_id = p_tenant_id
    and p.status = 'OPEN'
    and y.status = 'OPEN'
    and p_entry_date between p.start_date and p.end_date
  order by p.start_date desc
  limit 1;

  if v_period_id is null then
    raise exception 'PERIOD_CLOSED: No open fiscal period covers date %', p_entry_date;
  end if;

  return v_period_id;
end;
$function$;

create or replace function private.post_journal_entry_with_meta(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_entry_date date,
  p_period_id uuid,
  p_source_type text,
  p_source_id uuid,
  p_description text,
  p_lines jsonb,
  p_reference text default null,
  p_idempotency_key text default null,
  p_approved_by uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_entry_id uuid;
  target_period_id uuid;
  next_entry_no bigint;
  line_count bigint;
  debit_total numeric(14, 2);
  credit_total numeric(14, 2);
  v_ref text := nullif(trim(coalesce(p_reference, '')), '');
  v_idem text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if p_description is null or length(trim(p_description)) = 0 then
    raise exception 'A journal description is required';
  end if;

  if p_source_type is null or p_source_type not in (
    'MANUAL', 'FEE_INVOICE', 'FEE_PAYMENT', 'EXPENSE', 'SUPPLIER_INVOICE',
    'SUPPLIER_PAYMENT', 'STOCK_ISSUE', 'STOCK_SALE', 'STOCK_ADJUSTMENT',
    'GOODS_RECEIPT', 'PETTY_CASH', 'OPENING_BALANCE', 'REVERSAL',
    'WALLET_TOPUP', 'WALLET_SETTLEMENT', 'ADJUSTMENT'
  ) then
    raise exception 'Unsupported journal source type: %', p_source_type;
  end if;

  if p_source_type not in ('MANUAL', 'OPENING_BALANCE') and p_source_id is null then
    raise exception 'A source id is required for linked journal entries';
  end if;

  if v_idem is not null then
    select e.id into target_entry_id
    from public.journal_entries e
    where e.tenant_id = p_tenant_id
      and e.idempotency_key = v_idem;
    if target_entry_id is not null then
      return target_entry_id;
    end if;
  end if;

  if p_source_id is not null then
    select entry.id into target_entry_id
    from public.journal_entries entry
    where entry.tenant_id = p_tenant_id
      and entry.source_type = p_source_type
      and entry.source_id = p_source_id;
    if target_entry_id is not null then
      return target_entry_id;
    end if;
  end if;

  if p_branch_id is not null and not exists (
    select 1 from public.branches branch
    where branch.tenant_id = p_tenant_id and branch.id = p_branch_id
  ) then
    raise exception 'Journal branch does not belong to the tenant';
  end if;

  select period.id into target_period_id
  from public.fiscal_periods period
  join public.fiscal_years fiscal_year
    on fiscal_year.tenant_id = period.tenant_id
   and fiscal_year.id = period.fiscal_year_id
  where period.tenant_id = p_tenant_id
    and period.id = p_period_id
    and period.status = 'OPEN'
    and fiscal_year.status = 'OPEN'
    and p_entry_date between period.start_date and period.end_date
  for share of period, fiscal_year;

  if not found then
    raise exception 'PERIOD_CLOSED: Journal date must fall within an open fiscal period';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Journal lines must be a JSON array';
  end if;

  select
    count(*),
    coalesce(sum(coalesce(line.debit, 0)), 0),
    coalesce(sum(coalesce(line.credit, 0)), 0)
  into line_count, debit_total, credit_total
  from jsonb_to_recordset(p_lines) as line(
    account_id uuid, cost_centre_id uuid, debit numeric, credit numeric, memo text
  );

  if line_count < 2 or debit_total <= 0 or debit_total <> credit_total then
    raise exception 'GL_UNBALANCED: Journal debits and credits must be equal and greater than zero';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_lines) as line(
      account_id uuid, cost_centre_id uuid, debit numeric, credit numeric, memo text
    )
    left join public.accounts account
      on account.tenant_id = p_tenant_id and account.id = line.account_id
    left join public.cost_centres cost_centre
      on cost_centre.tenant_id = p_tenant_id and cost_centre.id = line.cost_centre_id
    where line.account_id is null
      or account.id is null
      or account.is_active is false
      or account.is_postable is false
      or (line.cost_centre_id is not null and cost_centre.id is null)
      or coalesce(line.debit, 0) < 0
      or coalesce(line.credit, 0) < 0
      or (coalesce(line.debit, 0) = 0 and coalesce(line.credit, 0) = 0)
      or (coalesce(line.debit, 0) > 0 and coalesce(line.credit, 0) > 0)
      or line.debit <> round(line.debit, 2)
      or line.credit <> round(line.credit, 2)
  ) then
    raise exception 'Journal lines must use active postable accounts and valid amounts with at most two decimal places';
  end if;

  insert into public.journal_counters (tenant_id, last_value)
  values (p_tenant_id, 0)
  on conflict (tenant_id) do nothing;

  update public.journal_counters counter
  set last_value = counter.last_value + 1
  where counter.tenant_id = p_tenant_id
  returning counter.last_value into next_entry_no;

  insert into public.journal_entries (
    tenant_id, branch_id, entry_no, entry_date, period_id,
    source_type, source_id, description, reference, idempotency_key,
    created_by, approved_by
  )
  values (
    p_tenant_id,
    p_branch_id,
    'JRN-' || lpad(next_entry_no::text, 8, '0'),
    p_entry_date,
    p_period_id,
    p_source_type,
    p_source_id,
    trim(p_description),
    v_ref,
    v_idem,
    (select auth.uid()),
    p_approved_by
  )
  returning id into target_entry_id;

  insert into public.journal_lines (
    tenant_id, entry_id, account_id, cost_centre_id, debit, credit, memo
  )
  select
    p_tenant_id,
    target_entry_id,
    line.account_id,
    line.cost_centre_id,
    coalesce(line.debit, 0),
    coalesce(line.credit, 0),
    nullif(trim(line.memo), '')
  from jsonb_to_recordset(p_lines) as line(
    account_id uuid, cost_centre_id uuid, debit numeric, credit numeric, memo text
  );

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    p_tenant_id,
    p_branch_id,
    (select auth.uid()),
    'POST',
    'JournalEntry',
    target_entry_id::text,
    jsonb_build_object(
      'entry_no', 'JRN-' || lpad(next_entry_no::text, 8, '0'),
      'source_type', p_source_type,
      'source_id', p_source_id,
      'entry_date', p_entry_date,
      'reference', v_ref
    )
  );

  return target_entry_id;
end;
$function$;

create or replace function private.post_journal_entry(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_entry_date date,
  p_period_id uuid,
  p_source_type text,
  p_source_id uuid,
  p_description text,
  p_lines jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
begin
  return private.post_journal_entry_with_meta(
    p_tenant_id, p_branch_id, p_entry_date, p_period_id,
    p_source_type, p_source_id, p_description, p_lines,
    null, null, null
  );
end;
$function$;

create or replace function private.reverse_journal_entry(
  p_tenant_id uuid,
  p_entry_id uuid,
  p_reversal_date date,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  original_entry public.journal_entries%rowtype;
  target_period_id uuid;
  reversal_entry_id uuid;
  reversal_lines jsonb;
begin
  select * into original_entry
  from public.journal_entries entry
  where entry.tenant_id = p_tenant_id
    and entry.id = p_entry_id
  for update;

  if not found then
    raise exception 'Journal entry not found';
  end if;

  if original_entry.status = 'REVERSED' then
    return original_entry.reversed_by_entry_id;
  end if;

  if original_entry.source_type = 'REVERSAL' then
    raise exception 'Reversal journal entries cannot themselves be reversed';
  end if;

  target_period_id := private.resolve_open_period(p_tenant_id, p_reversal_date);

  select jsonb_agg(jsonb_build_object(
    'account_id', line.account_id,
    'cost_centre_id', line.cost_centre_id,
    'debit', line.credit,
    'credit', line.debit,
    'memo', line.memo
  ) order by line.id)
  into reversal_lines
  from public.journal_lines line
  where line.tenant_id = p_tenant_id
    and line.entry_id = p_entry_id;

  reversal_entry_id := private.post_journal_entry_with_meta(
    p_tenant_id,
    original_entry.branch_id,
    p_reversal_date,
    target_period_id,
    'REVERSAL',
    original_entry.id,
    p_description,
    reversal_lines,
    original_entry.entry_no,
    'reversal:' || original_entry.id::text,
    (select auth.uid())
  );

  perform set_config('darasa360.allow_journal_reversal', 'on', true);
  update public.journal_entries
  set status = 'REVERSED',
      reversed_by_entry_id = reversal_entry_id
  where tenant_id = p_tenant_id
    and id = p_entry_id;
  perform set_config('darasa360.allow_journal_reversal', 'off', true);

  insert into public.audit_logs (
    tenant_id, branch_id, actor_id, action, entity_type, entity_id, old_values, new_values
  )
  values (
    p_tenant_id,
    original_entry.branch_id,
    (select auth.uid()),
    'REVERSE',
    'JournalEntry',
    p_entry_id::text,
    jsonb_build_object('status', 'POSTED'),
    jsonb_build_object('status', 'REVERSED', 'reversed_by_entry_id', reversal_entry_id)
  );

  return reversal_entry_id;
end;
$function$;

create or replace function private.guard_journal_entry_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'DELETE' then
    raise exception 'Journal entries cannot be deleted';
  end if;

  if current_setting('darasa360.allow_journal_reversal', true) is distinct from 'on'
    or old.status <> 'POSTED'
    or new.status <> 'REVERSED'
    or new.reversed_by_entry_id is null
    or (new.id, new.tenant_id, new.branch_id, new.entry_no, new.entry_date,
        new.period_id, new.source_type, new.source_id, new.description,
        new.reference, new.idempotency_key,
        new.created_by, new.approved_by, new.posted_at)
      is distinct from
       (old.id, old.tenant_id, old.branch_id, old.entry_no, old.entry_date,
        old.period_id, old.source_type, old.source_id, old.description,
        old.reference, old.idempotency_key,
        old.created_by, old.approved_by, old.posted_at)
  then
    raise exception 'Posted journal entries are immutable; reverse the entry instead';
  end if;
  return new;
end;
$function$;

/* ------------------------------------------------------------------ */
/* 5. Fix GL Leaks: Wallets, Gateway Top-ups, C2B Overpay & Fines     */
/* ------------------------------------------------------------------ */

create or replace function private.post_wallet_gl_entry(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_source_type text,
  p_source_id uuid,
  p_amount numeric,
  p_debit_mapping_key text,
  p_credit_mapping_key text,
  p_description text,
  p_reference text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period_id uuid;
  v_debit_acc uuid;
  v_credit_acc uuid;
begin
  if p_amount is null or p_amount <= 0 then
    return null;
  end if;

  perform private.seed_finance_defaults(p_tenant_id);
  v_period_id := private.resolve_open_period(p_tenant_id, current_date);

  select m.account_id into v_debit_acc
  from public.finance_account_mappings m
  where m.tenant_id = p_tenant_id and m.mapping_key = p_debit_mapping_key;

  select m.account_id into v_credit_acc
  from public.finance_account_mappings m
  where m.tenant_id = p_tenant_id and m.mapping_key = p_credit_mapping_key;

  if v_debit_acc is null or v_credit_acc is null then
    raise exception 'Required ledger account mapping (% / %) missing', p_debit_mapping_key, p_credit_mapping_key;
  end if;

  return private.post_journal_entry_with_meta(
    p_tenant_id,
    p_branch_id,
    current_date,
    v_period_id,
    p_source_type,
    p_source_id,
    p_description,
    jsonb_build_array(
      jsonb_build_object('account_id', v_debit_acc, 'debit', round(p_amount, 2), 'credit', 0, 'memo', p_description),
      jsonb_build_object('account_id', v_credit_acc, 'debit', 0, 'credit', round(p_amount, 2), 'memo', p_description)
    ),
    p_reference,
    p_idempotency_key,
    null
  );
end;
$function$;

create or replace function public.settle_invoices_from_wallet(
  p_allocations jsonb,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_guardian_id uuid;
  v_wallet public.wallets%rowtype;
  v_existing_idem public.wallet_idempotency_keys%rowtype;
  v_request_hash text;
  v_item_count bigint;
  v_distinct_count bigint;
  v_total_cents bigint := 0;
  v_item record;
  v_invoice public.invoices%rowtype;
  v_outstanding_cents bigint;
  v_amount_numeric numeric(12, 2);
  v_new_balance bigint;
  v_tx public.wallet_transactions%rowtype;
  v_txs jsonb := '[]'::jsonb;
  v_response jsonb;
  v_period_id uuid;
  v_advance_acc uuid;
  v_receivable_acc uuid;
  v_payment_id uuid;
  v_journal_id uuid;
begin
  if v_user_id is null or v_tenant_id is null then
    raise exception 'WAL_FORBIDDEN: Authentication required';
  end if;

  if p_idempotency_key is null or length(trim(p_idempotency_key)) = 0 then
    raise exception 'WAL_CONCURRENT_MUTATION: Idempotency key is required';
  end if;

  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array' or jsonb_array_length(p_allocations) = 0 then
    raise exception 'WAL_INVALID_AMOUNT: Select at least one invoice allocation';
  end if;

  v_request_hash := md5(p_allocations::text);

  select * into v_existing_idem
  from public.wallet_idempotency_keys k
  where k.tenant_id = v_tenant_id
    and k.actor_id = v_user_id
    and k.operation = 'SETTLE'
    and k.idempotency_key = p_idempotency_key;

  if found then
    if v_existing_idem.request_hash <> v_request_hash then
      raise exception 'WAL_CONCURRENT_MUTATION: Idempotency key reused with different payload';
    end if;
    return v_existing_idem.response;
  end if;

  select g.id into v_guardian_id
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.user_id = v_user_id
  limit 1;

  if not found then
    raise exception 'WAL_NOT_FOUND: Guardian wallet not found';
  end if;

  select * into v_wallet
  from public.wallets w
  where w.tenant_id = v_tenant_id
    and w.guardian_id = v_guardian_id
  for update;

  if not found then
    raise exception 'WAL_NOT_FOUND: Wallet not found';
  end if;

  select count(*), count(distinct alloc.invoice_id), coalesce(sum(alloc.amount_cents), 0)
  into v_item_count, v_distinct_count, v_total_cents
  from jsonb_to_recordset(p_allocations) as alloc(
    invoice_id uuid,
    amount_cents bigint
  );

  if v_item_count <> v_distinct_count then
    raise exception 'WAL_INVALID_AMOUNT: Duplicate invoice in allocations';
  end if;

  v_total_cents := 0;
  for v_item in
    select alloc.invoice_id, alloc.amount_cents
    from jsonb_to_recordset(p_allocations) as alloc(invoice_id uuid, amount_cents bigint)
  loop
    if v_item.invoice_id is null or v_item.amount_cents is null or v_item.amount_cents <= 0 then
      raise exception 'WAL_INVALID_AMOUNT: Allocation amount must be greater than zero';
    end if;
    v_total_cents := v_total_cents + v_item.amount_cents;
  end loop;

  if v_total_cents > v_wallet.balance_cents then
    raise exception 'WAL_INSUFFICIENT_BALANCE: Selected allocations exceed wallet balance';
  end if;

  perform private.seed_finance_defaults(v_tenant_id);
  v_period_id := private.resolve_open_period(v_tenant_id, current_date);

  select m.account_id into v_advance_acc
  from public.finance_account_mappings m
  where m.tenant_id = v_tenant_id and m.mapping_key = 'FEES_ADVANCE';

  select m.account_id into v_receivable_acc
  from public.finance_account_mappings m
  where m.tenant_id = v_tenant_id and m.mapping_key = 'FEE_RECEIVABLE';

  v_new_balance := v_wallet.balance_cents;

  for v_item in
    select alloc.invoice_id, alloc.amount_cents
    from jsonb_to_recordset(p_allocations) as alloc(invoice_id uuid, amount_cents bigint)
  loop
    select * into v_invoice
    from public.invoices i
    where i.tenant_id = v_tenant_id
      and i.id = v_item.invoice_id
    for update;

    if not found then
      raise exception 'WAL_NOT_FOUND: Invoice not found';
    end if;

    if not exists (
      select 1
      from public.guardian_students gs
      where gs.tenant_id = v_tenant_id
        and gs.guardian_id = v_guardian_id
        and gs.student_id = v_invoice.student_id
    ) then
      raise exception 'WAL_FORBIDDEN: Invoice does not belong to linked student';
    end if;

    if v_invoice.status not in ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE') then
      raise exception 'WAL_INVALID_AMOUNT: Invoice is not eligible for settlement';
    end if;

    v_outstanding_cents := round((v_invoice.total_amount - v_invoice.paid_amount) * 100)::bigint;
    if v_item.amount_cents > v_outstanding_cents then
      raise exception 'WAL_INVALID_AMOUNT: Allocation exceeds outstanding invoice balance';
    end if;

    v_amount_numeric := round(v_item.amount_cents::numeric / 100.0, 2);
    v_payment_id := gen_random_uuid();

    v_journal_id := private.post_journal_entry_with_meta(
      v_tenant_id,
      v_invoice.branch_id,
      current_date,
      v_period_id,
      'WALLET_SETTLEMENT',
      v_payment_id,
      'Wallet settlement for invoice ' || v_invoice.invoice_number,
      jsonb_build_array(
        jsonb_build_object('account_id', v_advance_acc, 'debit', v_amount_numeric, 'credit', 0, 'memo', 'Apply guardian wallet advance'),
        jsonb_build_object('account_id', v_receivable_acc, 'debit', 0, 'credit', v_amount_numeric, 'memo', 'Reduce fees receivable')
      ),
      'WALLET-' || left(p_idempotency_key, 24),
      'wallet_settle:' || p_idempotency_key || ':' || v_invoice.id::text,
      null
    );

    insert into public.fee_payments (
      id, tenant_id, branch_id, invoice_id, amount, method, reference, received_by, journal_entry_id
    )
    values (
      v_payment_id,
      v_tenant_id,
      v_invoice.branch_id,
      v_invoice.id,
      v_amount_numeric,
      'WALLET',
      'WALLET-' || left(p_idempotency_key, 24),
      v_user_id,
      v_journal_id
    );

    perform set_config('darasa360.allow_invoice_payment', 'on', true);
    update public.invoices
    set paid_amount = paid_amount + v_amount_numeric,
        status = case
          when paid_amount + v_amount_numeric = total_amount then 'PAID'::public.invoice_status
          else 'PARTIALLY_PAID'::public.invoice_status
        end
    where id = v_invoice.id;
    perform set_config('darasa360.allow_invoice_payment', 'off', true);

    v_new_balance := v_new_balance - v_item.amount_cents;

    insert into public.wallet_transactions (
      tenant_id, wallet_id, guardian_id, type, amount_cents, balance_after_cents,
      description, reason_code, related_payment_id, related_invoice_id, actor_id, idempotency_key
    )
    values (
      v_tenant_id, v_wallet.id, v_guardian_id, 'DEBIT', v_item.amount_cents, v_new_balance,
      'Invoice settlement ' || v_invoice.invoice_number, 'INVOICE_SETTLEMENT',
      v_payment_id, v_invoice.id, v_user_id, p_idempotency_key
    )
    returning * into v_tx;

    v_txs := v_txs || jsonb_build_array(row_to_json(v_tx)::jsonb);
  end loop;

  update public.wallets
  set balance_cents = v_new_balance,
      last_transaction_at = now(),
      updated_at = now()
  where id = v_wallet.id
  returning * into v_wallet;

  v_response := jsonb_build_object(
    'wallet', row_to_json(v_wallet)::jsonb,
    'transactions', v_txs
  );

  insert into public.wallet_idempotency_keys (
    tenant_id, actor_id, operation, idempotency_key, request_hash, response
  )
  values (
    v_tenant_id, v_user_id, 'SETTLE', p_idempotency_key, v_request_hash, v_response
  );

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_tenant_id,
    v_user_id,
    'WALLET_SETTLE',
    'Wallet',
    v_wallet.id::text,
    jsonb_build_object(
      'total_cents', v_total_cents,
      'balance_after_cents', v_new_balance,
      'allocations', p_allocations
    )
  );

  return v_response;
end;
$function$;

create or replace function public.admin_adjust_wallet(
  p_parent_id uuid,
  p_type text,
  p_amount_cents bigint,
  p_description text,
  p_reason_code text,
  p_related_payment_id uuid default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_wallet public.wallets%rowtype;
  v_existing_idem public.wallet_idempotency_keys%rowtype;
  v_request_hash text;
  v_description text := trim(coalesce(p_description, ''));
  v_new_balance bigint;
  v_tx public.wallet_transactions%rowtype;
  v_response jsonb;
  v_amount_numeric numeric(12, 2);
  v_debit_key text;
  v_credit_key text;
begin
  if v_user_id is null or v_tenant_id is null or not private.can_access_wallet_admin(v_tenant_id) then
    raise exception 'WAL_FORBIDDEN: Manual wallet adjustment requires Finance permission';
  end if;

  if p_type not in ('CREDIT', 'DEBIT') then
    raise exception 'WAL_INVALID_AMOUNT: Adjustment type must be CREDIT or DEBIT';
  end if;

  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'WAL_INVALID_AMOUNT: Amount must be greater than zero';
  end if;

  if length(v_description) < 1 or length(v_description) > 200 then
    raise exception 'WAL_INVALID_AMOUNT: Description must be between 1 and 200 characters';
  end if;

  if p_type = 'CREDIT' and p_reason_code not in ('CASH_TOPUP', 'BURSARY', 'CORRECTION', 'OTHER') then
    raise exception 'WAL_INVALID_AMOUNT: Invalid credit reason code';
  end if;

  if p_type = 'DEBIT' and p_reason_code not in ('INVOICE_SETTLEMENT', 'CORRECTION', 'OTHER') then
    raise exception 'WAL_INVALID_AMOUNT: Invalid debit reason code';
  end if;

  if p_idempotency_key is null or length(trim(p_idempotency_key)) = 0 then
    raise exception 'WAL_CONCURRENT_MUTATION: Idempotency key is required';
  end if;

  v_request_hash := md5(
    p_parent_id::text || ':' || p_type || ':' || p_amount_cents::text || ':' ||
    v_description || ':' || p_reason_code || ':' || coalesce(p_related_payment_id::text, '')
  );

  select * into v_existing_idem
  from public.wallet_idempotency_keys k
  where k.tenant_id = v_tenant_id
    and k.actor_id = v_user_id
    and k.operation = p_type
    and k.idempotency_key = p_idempotency_key;

  if found then
    if v_existing_idem.request_hash <> v_request_hash then
      raise exception 'WAL_CONCURRENT_MUTATION: Idempotency key reused with different payload';
    end if;
    return v_existing_idem.response;
  end if;

  select * into v_wallet
  from public.wallets w
  where w.tenant_id = v_tenant_id
    and w.guardian_id = p_parent_id
  for update;

  if not found then
    raise exception 'WAL_NOT_FOUND: Wallet not found';
  end if;

  if p_type = 'DEBIT' and p_amount_cents > v_wallet.balance_cents then
    raise exception 'WAL_INSUFFICIENT_BALANCE: Debit exceeds available wallet balance';
  end if;

  v_new_balance := case
    when p_type = 'CREDIT' then v_wallet.balance_cents + p_amount_cents
    else v_wallet.balance_cents - p_amount_cents
  end;

  insert into public.wallet_transactions (
    tenant_id, wallet_id, guardian_id, type, amount_cents, balance_after_cents,
    description, reason_code, related_payment_id, actor_id, idempotency_key
  )
  values (
    v_tenant_id, v_wallet.id, v_wallet.guardian_id, p_type, p_amount_cents, v_new_balance,
    v_description, p_reason_code, p_related_payment_id, v_user_id, p_idempotency_key
  )
  returning * into v_tx;

  v_amount_numeric := round(p_amount_cents::numeric / 100.0, 2);
  if p_type = 'CREDIT' then
    v_debit_key := case p_reason_code
      when 'CASH_TOPUP' then 'FEE_CASH'
      when 'BURSARY' then 'BURSARY_EXPENSE'
      else 'SUSPENSE'
    end;
    v_credit_key := 'FEES_ADVANCE';
  else
    v_debit_key := 'FEES_ADVANCE';
    v_credit_key := case p_reason_code
      when 'INVOICE_SETTLEMENT' then 'FEE_RECEIVABLE'
      else 'SUSPENSE'
    end;
  end if;

  perform private.post_wallet_gl_entry(
    v_tenant_id,
    null,
    'WALLET_TOPUP',
    v_tx.id,
    v_amount_numeric,
    v_debit_key,
    v_credit_key,
    'Wallet ' || lower(p_type) || ' (' || p_reason_code || '): ' || v_description,
    p_idempotency_key,
    'wallet_adj:' || v_tx.id::text
  );

  update public.wallets
  set balance_cents = v_new_balance,
      last_transaction_at = now(),
      updated_at = now()
  where id = v_wallet.id
  returning * into v_wallet;

  v_response := jsonb_build_object(
    'wallet', row_to_json(v_wallet)::jsonb,
    'transaction', row_to_json(v_tx)::jsonb
  );

  insert into public.wallet_idempotency_keys (
    tenant_id, actor_id, operation, idempotency_key, request_hash, response
  )
  values (
    v_tenant_id, v_user_id, p_type, p_idempotency_key, v_request_hash, v_response
  );

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, old_values, new_values
  )
  values (
    v_tenant_id,
    v_user_id,
    case when p_type = 'CREDIT' then 'WALLET_CREDIT' else 'WALLET_DEBIT' end,
    'Wallet',
    v_wallet.id::text,
    jsonb_build_object('balance_cents', case when p_type = 'CREDIT' then v_new_balance - p_amount_cents else v_new_balance + p_amount_cents end),
    jsonb_build_object(
      'balance_cents', v_new_balance,
      'amount_cents', p_amount_cents,
      'reason_code', p_reason_code,
      'description', v_description,
      'related_payment_id', p_related_payment_id
    )
  );

  return v_response;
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
    tenant_id, wallet_id, guardian_id, type, amount_cents, balance_after_cents,
    description, reason_code, actor_id, idempotency_key
  )
  values (
    v_order.tenant_id, v_wallet.id, p_guardian_id, 'CREDIT', p_amount_cents, v_new_balance,
    left(coalesce(nullif(trim(p_description), ''), 'Stripe & Link wallet top-up'), 200),
    'STRIPE_TOPUP', v_order.actor_user_id, v_idem
  )
  returning * into v_tx;

  perform private.post_wallet_gl_entry(
    v_order.tenant_id,
    v_order.branch_id,
    'WALLET_TOPUP',
    v_tx.id,
    round(p_amount_cents::numeric / 100.0, 2),
    'FEE_STRIPE',
    'FEES_ADVANCE',
    'Stripe wallet top-up',
    p_payment_order_id::text,
    v_idem
  );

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
    v_order.tenant_id, v_order.actor_user_id, 'WALLET_STRIPE_TOPUP', 'Wallet', v_wallet.id::text,
    jsonb_build_object('amount_cents', p_amount_cents, 'payment_order_id', p_payment_order_id)
  );

  return jsonb_build_object(
    'wallet', row_to_json(v_wallet)::jsonb,
    'transaction', row_to_json(v_tx)::jsonb
  );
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
    tenant_id, wallet_id, guardian_id, type, amount_cents, balance_after_cents,
    description, reason_code, actor_id, idempotency_key
  )
  values (
    v_request.tenant_id, v_wallet.id, p_guardian_id, 'CREDIT', p_amount_cents, v_new_balance,
    left(coalesce(nullif(trim(p_description), ''), 'Jenga M-Pesa wallet top-up'), 200),
    'MPESA_TOPUP', v_request.actor_user_id, v_idem
  )
  returning * into v_tx;

  perform private.post_wallet_gl_entry(
    v_request.tenant_id,
    v_request.branch_id,
    'WALLET_TOPUP',
    v_tx.id,
    round(p_amount_cents::numeric / 100.0, 2),
    'FEE_MPESA',
    'FEES_ADVANCE',
    'Jenga M-Pesa wallet top-up',
    coalesce(v_request.telco_reference, v_request.payment_ref),
    v_idem
  );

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
    v_request.tenant_id, v_request.actor_user_id, 'WALLET_JENGA_MPESA_TOPUP', 'Wallet', v_wallet.id::text,
    jsonb_build_object('amount_cents', p_amount_cents, 'payment_request_id', p_payment_request_id, 'payment_ref', v_request.payment_ref)
  );

  return jsonb_build_object(
    'wallet', row_to_json(v_wallet)::jsonb,
    'transaction', row_to_json(v_tx)::jsonb
  );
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
    tenant_id, wallet_id, guardian_id, type, amount_cents, balance_after_cents,
    description, reason_code, actor_id, idempotency_key
  )
  values (
    v_request.tenant_id, v_wallet.id, p_guardian_id, 'CREDIT', p_amount_cents, v_new_balance,
    left(coalesce(nullif(trim(p_description), ''), 'Safaricom M-Pesa wallet top-up'), 200),
    'MPESA_TOPUP', v_request.actor_user_id, v_idem
  )
  returning * into v_tx;

  perform private.post_wallet_gl_entry(
    v_request.tenant_id,
    v_request.branch_id,
    'WALLET_TOPUP',
    v_tx.id,
    round(p_amount_cents::numeric / 100.0, 2),
    'FEE_MPESA',
    'FEES_ADVANCE',
    'Daraja M-Pesa wallet top-up',
    coalesce(v_request.mpesa_receipt_number, v_request.account_reference),
    v_idem
  );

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

  perform private.post_wallet_gl_entry(
    v_order.tenant_id,
    v_order.branch_id,
    'FEE_PAYMENT',
    p_payment_order_id,
    round(v_order.gross_amount_cents::numeric / 100.0, 2),
    'FEE_STRIPE',
    'LIBRARY_FINE_INCOME',
    'Library fine collected via Stripe',
    p_payment_order_id::text,
    'stripe_lib_fine:' || p_payment_order_id::text
  );

  update public.stripe_payment_orders
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_order_id;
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

  perform private.post_wallet_gl_entry(
    v_order.tenant_id,
    v_order.branch_id,
    'FEE_PAYMENT',
    p_payment_order_id,
    round(v_order.gross_amount_cents::numeric / 100.0, 2),
    'FEE_STRIPE',
    'ACTIVITY_INCOME',
    'Co-curricular trip/event fee collected via Stripe',
    p_payment_order_id::text,
    'stripe_activity:' || p_payment_order_id::text
  );

  update public.stripe_payment_orders
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_order_id;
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

  perform private.post_wallet_gl_entry(
    v_request.tenant_id,
    v_request.branch_id,
    'FEE_PAYMENT',
    p_payment_request_id,
    round(v_request.amount_cents::numeric / 100.0, 2),
    'FEE_MPESA',
    'LIBRARY_FINE_INCOME',
    'Library fine collected via Jenga M-Pesa',
    coalesce(v_request.telco_reference, v_request.payment_ref),
    'jenga_lib_fine:' || p_payment_request_id::text
  );

  update public.jenga_payment_requests
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_request_id;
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

  perform private.post_wallet_gl_entry(
    v_request.tenant_id,
    v_request.branch_id,
    'FEE_PAYMENT',
    p_payment_request_id,
    round(v_request.amount_cents::numeric / 100.0, 2),
    'FEE_MPESA',
    'ACTIVITY_INCOME',
    'Co-curricular trip/event fee collected via Jenga M-Pesa',
    coalesce(v_request.telco_reference, v_request.payment_ref),
    'jenga_activity:' || p_payment_request_id::text
  );

  update public.jenga_payment_requests
  set status = 'SUCCEEDED',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_payment_request_id;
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

  perform private.post_wallet_gl_entry(
    v_request.tenant_id,
    v_request.branch_id,
    'FEE_PAYMENT',
    p_stk_request_id,
    round(v_request.amount_cents::numeric / 100.0, 2),
    'FEE_MPESA',
    'LIBRARY_FINE_INCOME',
    'Library fine collected via Daraja M-Pesa',
    coalesce(v_request.mpesa_receipt_number, v_request.account_reference),
    'daraja_lib_fine:' || p_stk_request_id::text
  );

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

  perform private.post_wallet_gl_entry(
    v_request.tenant_id,
    v_request.branch_id,
    'FEE_PAYMENT',
    p_stk_request_id,
    round(v_request.amount_cents::numeric / 100.0, 2),
    'FEE_MPESA',
    'ACTIVITY_INCOME',
    'Co-curricular trip/event fee collected via Daraja M-Pesa',
    coalesce(v_request.mpesa_receipt_number, v_request.account_reference),
    'daraja_activity:' || p_stk_request_id::text
  );

  update public.daraja_stk_requests
  set status = 'SUCCEEDED',
      result_code = '0',
      fulfilled_at = coalesce(fulfilled_at, now())
  where id = p_stk_request_id;
end;
$function$;

-- Fix Daraja C2B confirmation so any overpayment excess posts to FEES_ADVANCE instead of being dropped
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
  v_receivable_account_id uuid;
  v_advance_account_id uuid;
  v_suspense_account_id uuid;
  v_journal_id uuid;
  v_payment_id uuid := gen_random_uuid();
  v_apply_amount numeric(12, 2);
  v_excess_amount numeric(12, 2);
  v_lines jsonb;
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
  v_period_id := private.resolve_open_period(v_c2b.tenant_id, current_date);

  select m.account_id into v_mpesa_account_id
  from public.finance_account_mappings m
  where m.tenant_id = v_c2b.tenant_id and m.mapping_key = 'FEE_MPESA';

  select m.account_id into v_advance_account_id
  from public.finance_account_mappings m
  where m.tenant_id = v_c2b.tenant_id and m.mapping_key = 'FEES_ADVANCE';

  select m.account_id into v_suspense_account_id
  from public.finance_account_mappings m
  where m.tenant_id = v_c2b.tenant_id and m.mapping_key = 'FEE_UNSPECIFIED';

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
    select m.account_id into v_receivable_account_id
    from public.finance_account_mappings m
    where m.tenant_id = v_c2b.tenant_id and m.mapping_key = 'FEE_RECEIVABLE';

    v_apply_amount := least(v_c2b.trans_amount, greatest(0, v_invoice.total_amount - v_invoice.paid_amount));
    v_excess_amount := greatest(0, round(v_c2b.trans_amount - v_apply_amount, 2));

    if v_apply_amount > 0 then
      v_lines := jsonb_build_array(
        jsonb_build_object('account_id', v_mpesa_account_id, 'debit', v_c2b.trans_amount, 'credit', 0, 'memo', 'M-Pesa C2B receipt'),
        jsonb_build_object('account_id', v_receivable_account_id, 'debit', 0, 'credit', v_apply_amount, 'memo', 'Reduce fees receivable')
      );

      if v_excess_amount > 0 then
        v_lines := v_lines || jsonb_build_array(
          jsonb_build_object('account_id', v_advance_account_id, 'debit', 0, 'credit', v_excess_amount, 'memo', 'Student fee overpayment advance')
        );
      end if;

      v_journal_id := private.post_journal_entry_with_meta(
        v_c2b.tenant_id,
        v_invoice.branch_id,
        current_date,
        v_period_id,
        'FEE_PAYMENT',
        v_payment_id,
        'M-Pesa C2B Paybill receipt ' || v_c2b.trans_id || ' for ' || v_invoice.invoice_number,
        v_lines,
        v_c2b.trans_id,
        'c2b:' || v_c2b.id::text,
        null
      );

      insert into public.fee_payments (
        id, tenant_id, branch_id, invoice_id, amount, method, reference, journal_entry_id
      )
      values (
        v_payment_id, v_c2b.tenant_id, v_invoice.branch_id, v_invoice.id,
        v_apply_amount, 'MPESA', v_c2b.trans_id, v_journal_id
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

  v_journal_id := private.post_journal_entry_with_meta(
    v_c2b.tenant_id,
    v_c2b.branch_id,
    current_date,
    v_period_id,
    'FEE_PAYMENT',
    v_c2b.id,
    'M-Pesa C2B Paybill receipt ' || v_c2b.trans_id || ' (' || coalesce(nullif(v_c2b.bill_ref_number, ''), 'Unreferenced') || ')',
    jsonb_build_array(
      jsonb_build_object('account_id', v_mpesa_account_id, 'debit', v_c2b.trans_amount, 'credit', 0, 'memo', 'M-Pesa C2B Paybill collection'),
      jsonb_build_object('account_id', v_suspense_account_id, 'debit', 0, 'credit', v_c2b.trans_amount, 'memo', 'Unallocated M-Pesa receipt suspense')
    ),
    v_c2b.trans_id,
    'c2b_unalloc:' || v_c2b.id::text,
    null
  );

  update public.daraja_c2b_transactions
  set journal_entry_id = v_journal_id,
      status = 'CONFIRMED'
  where id = v_c2b.id
  returning * into v_c2b;

  return v_c2b;
end;
$function$;

/* ------------------------------------------------------------------ */
/* 6. Approvals, Budgeting, Operating Expenses & Petty Cash Tables    */
/* ------------------------------------------------------------------ */

create table if not exists public.approval_thresholds (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  entity_type text not null check (entity_type in ('EXPENSE', 'BUDGET', 'PETTY_CASH_REPLENISH', 'MANUAL_JOURNAL')),
  min_amount numeric(12, 2) not null default 0 check (min_amount >= 0),
  max_amount numeric(12, 2) check (max_amount is null or max_amount >= min_amount),
  required_permission text not null default 'finance:edit',
  created_at timestamptz not null default now()
);

create table if not exists public.approval_actions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('SUBMITTED', 'APPROVED', 'REJECTED', 'RETURNED', 'PAID')),
  comment text,
  created_at timestamptz not null default now()
);

create index if not exists idx_approval_actions_entity
  on public.approval_actions (tenant_id, entity_type, entity_id, created_at desc);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  fiscal_year_id uuid not null,
  cost_centre_id uuid,
  name text not null check (length(btrim(name)) > 0),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'APPROVED', 'LOCKED')),
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, fiscal_year_id)
    references public.fiscal_years (tenant_id, id) on delete restrict,
  foreign key (tenant_id, cost_centre_id)
    references public.cost_centres (tenant_id, id) on delete restrict
);

create unique index if not exists idx_budgets_unique_scope
  on public.budgets (
    tenant_id,
    fiscal_year_id,
    coalesce(cost_centre_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create table if not exists public.budget_lines (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  budget_id uuid not null,
  account_id uuid not null,
  period_id uuid,
  allocated_amount numeric(12, 2) not null default 0 check (allocated_amount >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, budget_id)
    references public.budgets (tenant_id, id) on delete cascade,
  foreign key (tenant_id, account_id)
    references public.accounts (tenant_id, id) on delete restrict,
  foreign key (tenant_id, period_id)
    references public.fiscal_periods (tenant_id, id) on delete restrict
);

create unique index if not exists idx_budget_lines_unique
  on public.budget_lines (
    budget_id,
    account_id,
    coalesce(period_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid,
  expense_no text not null,
  expense_date date not null default current_date,
  cost_centre_id uuid,
  account_id uuid not null,
  payee_name text not null check (length(btrim(payee_name)) > 0),
  description text not null check (length(btrim(description)) > 0),
  amount numeric(12, 2) not null check (amount > 0),
  vat_amount numeric(12, 2) not null default 0 check (vat_amount >= 0),
  total_amount numeric(12, 2) generated always as (amount + vat_amount) stored,
  payment_method text not null default 'BANK'
    check (payment_method in ('CASH', 'BANK', 'MPESA', 'PETTY_CASH')),
  payment_reference text,
  receipt_url text,
  status text not null default 'DRAFT'
    check (status in ('DRAFT', 'SUBMITTED', 'APPROVED', 'PAID', 'REJECTED', 'VOID')),
  rejection_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  paid_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  journal_entry_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, expense_no),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete restrict,
  foreign key (tenant_id, cost_centre_id)
    references public.cost_centres (tenant_id, id) on delete restrict,
  foreign key (tenant_id, account_id)
    references public.accounts (tenant_id, id) on delete restrict,
  foreign key (tenant_id, journal_entry_id)
    references public.journal_entries (tenant_id, id) on delete restrict
);

create index if not exists idx_expenses_tenant_status
  on public.expenses (tenant_id, status, expense_date desc);

create table if not exists public.petty_cash_floats (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid,
  name text not null check (length(btrim(name)) > 0),
  custodian_id uuid references public.profiles (id) on delete set null,
  gl_account_id uuid not null,
  float_limit numeric(12, 2) not null check (float_limit > 0),
  current_balance numeric(12, 2) not null default 0 check (current_balance >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete restrict,
  foreign key (tenant_id, gl_account_id)
    references public.accounts (tenant_id, id) on delete restrict
);

create table if not exists public.petty_cash_transactions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  float_id uuid not null,
  tx_no text not null,
  tx_date date not null default current_date,
  tx_type text not null check (tx_type in ('OPENING', 'DISBURSEMENT', 'REPLENISHMENT', 'RETURN')),
  account_id uuid,
  cost_centre_id uuid,
  payee_name text,
  description text not null check (length(btrim(description)) > 0),
  amount numeric(12, 2) not null check (amount > 0),
  receipt_ref text,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  journal_entry_id uuid,
  created_at timestamptz not null default now(),
  unique (tenant_id, tx_no),
  foreign key (tenant_id, float_id)
    references public.petty_cash_floats (tenant_id, id) on delete restrict,
  foreign key (tenant_id, account_id)
    references public.accounts (tenant_id, id) on delete restrict,
  foreign key (tenant_id, cost_centre_id)
    references public.cost_centres (tenant_id, id) on delete restrict,
  foreign key (tenant_id, journal_entry_id)
    references public.journal_entries (tenant_id, id) on delete restrict
);

/* ------------------------------------------------------------------ */
/* 7. Public Phase 1 GL RPCs                                          */
/* ------------------------------------------------------------------ */

create or replace function public.create_gl_account(
  p_code text,
  p_name text,
  p_account_type text,
  p_parent_id uuid default null,
  p_is_postable boolean default true,
  p_normal_balance text default null
)
returns public.accounts
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_normal text;
  v_row public.accounts%rowtype;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', null::uuid) then
    raise exception 'Access denied: finance permission required';
  end if;

  if length(v_code) < 2 or length(v_code) > 20 then
    raise exception 'Account code must be 2 to 20 characters';
  end if;
  if length(v_name) < 2 then
    raise exception 'Account name is required';
  end if;
  if p_account_type not in ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE') then
    raise exception 'Invalid account type';
  end if;

  v_normal := coalesce(p_normal_balance, case
    when p_account_type in ('ASSET', 'EXPENSE') then 'DEBIT'
    else 'CREDIT'
  end);

  if p_parent_id is not null and not exists (
    select 1 from public.accounts a
    where a.tenant_id = v_tenant_id and a.id = p_parent_id
  ) then
    raise exception 'Parent account does not belong to this tenant';
  end if;

  insert into public.accounts (
    tenant_id, code, name, account_type, parent_id, is_postable, normal_balance, is_active, is_system
  )
  values (
    v_tenant_id, v_code, v_name, p_account_type, p_parent_id, coalesce(p_is_postable, true), v_normal, true, false
  )
  returning * into v_row;

  insert into public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, new_values)
  values (v_tenant_id, (select auth.uid()), 'CREATE', 'Account', v_row.id::text, row_to_json(v_row)::jsonb);

  return v_row;
end;
$function$;

create or replace function public.update_gl_account(
  p_account_id uuid,
  p_name text default null,
  p_is_active boolean default null,
  p_parent_id uuid default null,
  p_is_postable boolean default null
)
returns public.accounts
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_existing public.accounts%rowtype;
  v_row public.accounts%rowtype;
  v_has_postings boolean;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', null::uuid) then
    raise exception 'Access denied: finance permission required';
  end if;

  select * into v_existing
  from public.accounts a
  where a.tenant_id = v_tenant_id and a.id = p_account_id
  for update;

  if not found then
    raise exception 'Account not found';
  end if;

  select exists(
    select 1 from public.journal_lines l
    where l.tenant_id = v_tenant_id and l.account_id = p_account_id
  ) into v_has_postings;

  if p_is_active is false and v_existing.is_system then
    raise exception 'System-mapped control accounts cannot be deactivated';
  end if;

  if p_is_postable is not null and p_is_postable is distinct from v_existing.is_postable and v_has_postings then
    raise exception 'Cannot toggle postable flag after journal entries have posted to this account';
  end if;

  update public.accounts
  set name = coalesce(nullif(trim(coalesce(p_name, '')), ''), name),
      is_active = coalesce(p_is_active, is_active),
      parent_id = case when p_parent_id is not null and p_parent_id <> p_account_id then p_parent_id else parent_id end,
      is_postable = coalesce(p_is_postable, is_postable)
  where id = p_account_id
  returning * into v_row;

  insert into public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_tenant_id, (select auth.uid()), 'UPDATE', 'Account', p_account_id::text, row_to_json(v_existing)::jsonb, row_to_json(v_row)::jsonb);

  return v_row;
end;
$function$;

create or replace function public.post_manual_journal(
  p_entry_date date,
  p_branch_id uuid,
  p_description text,
  p_reference text,
  p_lines jsonb,
  p_idempotency_key text default null
)
returns public.journal_entries
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_period_id uuid;
  v_entry_id uuid;
  v_entry public.journal_entries%rowtype;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', p_branch_id) then
    raise exception 'Access denied: finance permission required';
  end if;

  perform private.seed_finance_defaults(v_tenant_id);
  v_period_id := private.resolve_open_period(v_tenant_id, p_entry_date);

  v_entry_id := private.post_journal_entry_with_meta(
    v_tenant_id,
    p_branch_id,
    p_entry_date,
    v_period_id,
    'MANUAL',
    null,
    p_description,
    p_lines,
    p_reference,
    p_idempotency_key,
    (select auth.uid())
  );

  select * into v_entry from public.journal_entries where id = v_entry_id;
  return v_entry;
end;
$function$;

create or replace function public.reverse_gl_journal(
  p_entry_id uuid,
  p_reversal_date date default current_date,
  p_reason text default 'Manual journal reversal'
)
returns public.journal_entries
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_orig public.journal_entries%rowtype;
  v_rev_id uuid;
  v_rev public.journal_entries%rowtype;
begin
  select * into v_orig
  from public.journal_entries e
  where e.id = p_entry_id;

  if not found or not private.can_access_tenant(v_orig.tenant_id, 'finance', v_orig.branch_id) then
    raise exception 'Journal entry not found or access denied';
  end if;

  if v_orig.source_type in ('FEE_INVOICE', 'FEE_PAYMENT') then
    raise exception 'Fee sub-ledger journals must be reversed through invoice voiding or payment refund';
  end if;

  v_rev_id := private.reverse_journal_entry(
    v_orig.tenant_id,
    p_entry_id,
    coalesce(p_reversal_date, current_date),
    coalesce(nullif(trim(p_reason), ''), 'Reversal of ' || v_orig.entry_no)
  );

  select * into v_rev from public.journal_entries where id = v_rev_id;
  return v_rev;
end;
$function$;

create or replace function public.upsert_cost_centre(
  p_id uuid default null,
  p_name text default null,
  p_branch_id uuid default null,
  p_head_staff_id uuid default null,
  p_is_active boolean default true
)
returns public.cost_centres
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_name text := trim(coalesce(p_name, ''));
  v_row public.cost_centres%rowtype;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', p_branch_id) then
    raise exception 'Access denied: finance permission required';
  end if;

  if p_id is null then
    if length(v_name) < 2 then
      raise exception 'Cost centre name is required';
    end if;
    insert into public.cost_centres (tenant_id, branch_id, name, head_staff_id, is_active)
    values (v_tenant_id, p_branch_id, v_name, p_head_staff_id, coalesce(p_is_active, true))
    returning * into v_row;
  else
    update public.cost_centres
    set name = coalesce(nullif(v_name, ''), name),
        branch_id = p_branch_id,
        head_staff_id = p_head_staff_id,
        is_active = coalesce(p_is_active, is_active)
    where tenant_id = v_tenant_id and id = p_id
    returning * into v_row;
    if not found then
      raise exception 'Cost centre not found';
    end if;
  end if;

  insert into public.audit_logs (tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values)
  values (v_tenant_id, v_row.branch_id, (select auth.uid()), case when p_id is null then 'CREATE' else 'UPDATE' end, 'CostCentre', v_row.id::text, row_to_json(v_row)::jsonb);

  return v_row;
end;
$function$;

create or replace function public.update_finance_account_mapping(
  p_mapping_key text,
  p_account_id uuid
)
returns public.finance_account_mappings
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_account public.accounts%rowtype;
  v_row public.finance_account_mappings%rowtype;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', null::uuid) then
    raise exception 'Access denied: finance permission required';
  end if;

  select * into v_account
  from public.accounts a
  where a.tenant_id = v_tenant_id and a.id = p_account_id;

  if not found or not v_account.is_active or not v_account.is_postable then
    raise exception 'Mapped account must be an active postable account in this tenant';
  end if;

  insert into public.finance_account_mappings (tenant_id, mapping_key, account_id)
  values (v_tenant_id, p_mapping_key, p_account_id)
  on conflict (tenant_id, mapping_key) do update
    set account_id = excluded.account_id
  returning * into v_row;

  insert into public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, new_values)
  values (v_tenant_id, (select auth.uid()), 'UPDATE', 'FinanceAccountMapping', p_mapping_key, row_to_json(v_row)::jsonb);

  return v_row;
end;
$function$;

create or replace function public.update_finance_settings(
  p_base_currency text default null,
  p_allow_negative_stock boolean default null,
  p_strict_budget boolean default null,
  p_vat_recoverable boolean default null,
  p_match_tolerance_pct numeric default null,
  p_default_payment_terms_days integer default null,
  p_receipt_required_above numeric default null
)
returns public.finance_settings
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_row public.finance_settings%rowtype;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', null::uuid) then
    raise exception 'Access denied: finance permission required';
  end if;

  update public.finance_settings
  set base_currency = coalesce(nullif(upper(trim(coalesce(p_base_currency, ''))), ''), base_currency),
      allow_negative_stock = coalesce(p_allow_negative_stock, allow_negative_stock),
      strict_budget = coalesce(p_strict_budget, strict_budget),
      vat_recoverable = coalesce(p_vat_recoverable, vat_recoverable),
      match_tolerance_pct = coalesce(p_match_tolerance_pct, match_tolerance_pct),
      default_payment_terms_days = coalesce(p_default_payment_terms_days, default_payment_terms_days),
      receipt_required_above = coalesce(p_receipt_required_above, receipt_required_above),
      updated_at = now()
  where tenant_id = v_tenant_id
  returning * into v_row;

  insert into public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, new_values)
  values (v_tenant_id, (select auth.uid()), 'UPDATE', 'FinanceSettings', v_tenant_id::text, row_to_json(v_row)::jsonb);

  return v_row;
end;
$function$;

create or replace function public.run_period_close_checks(
  p_period_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_period public.fiscal_periods%rowtype;
  v_tb_diff numeric(14, 2);
  v_ar_account_id uuid;
  v_gl_ar numeric(14, 2);
  v_subledger_ar numeric(14, 2);
  v_unapproved_expenses bigint;
  v_draft_invoices bigint;
begin
  select * into v_period
  from public.fiscal_periods p
  where p.id = p_period_id;

  if not found or not private.can_access_tenant(v_period.tenant_id, 'finance', null::uuid) then
    raise exception 'Fiscal period not found or access denied';
  end if;

  select coalesce(sum(l.debit) - sum(l.credit), 0)
  into v_tb_diff
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  where e.tenant_id = v_period.tenant_id
    and e.entry_date <= v_period.end_date;

  select m.account_id into v_ar_account_id
  from public.finance_account_mappings m
  where m.tenant_id = v_period.tenant_id and m.mapping_key = 'FEE_RECEIVABLE';

  select coalesce(sum(l.debit) - sum(l.credit), 0)
  into v_gl_ar
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  where e.tenant_id = v_period.tenant_id
    and l.account_id = v_ar_account_id
    and e.entry_date <= v_period.end_date;

  select coalesce(sum(i.total_amount - i.paid_amount), 0)
  into v_subledger_ar
  from public.invoices i
  where i.tenant_id = v_period.tenant_id
    and i.status in ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE');

  select count(*) into v_unapproved_expenses
  from public.expenses ex
  where ex.tenant_id = v_period.tenant_id
    and ex.expense_date between v_period.start_date and v_period.end_date
    and ex.status in ('SUBMITTED', 'APPROVED');

  select count(*) into v_draft_invoices
  from public.invoices i
  where i.tenant_id = v_period.tenant_id
    and i.status = 'DRAFT'
    and i.created_at::date between v_period.start_date and v_period.end_date;

  return jsonb_build_object(
    'period_id', v_period.id,
    'period_name', v_period.name,
    'trial_balance_diff', v_tb_diff,
    'trial_balance_ok', abs(v_tb_diff) < 0.01,
    'gl_fees_receivable', v_gl_ar,
    'subledger_fees_receivable', v_subledger_ar,
    'ar_variance', round(v_gl_ar - v_subledger_ar, 2),
    'unapproved_expenses_count', v_unapproved_expenses,
    'draft_invoices_count', v_draft_invoices,
    'checked_at', now()
  );
end;
$function$;

create or replace function public.lock_fiscal_period(
  p_period_id uuid
)
returns public.fiscal_periods
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period public.fiscal_periods%rowtype;
  v_checks jsonb;
begin
  select * into v_period from public.fiscal_periods where id = p_period_id for update;
  if not found or not private.can_access_tenant(v_period.tenant_id, 'finance', null::uuid) then
    raise exception 'Fiscal period not found or access denied';
  end if;

  if v_period.status = 'LOCKED' then
    return v_period;
  end if;

  v_checks := public.run_period_close_checks(p_period_id);
  if coalesce((v_checks ->> 'trial_balance_ok')::boolean, false) is false then
    raise exception 'Cannot lock period: trial balance is out of balance';
  end if;

  update public.fiscal_periods
  set status = 'LOCKED',
      locked_by = (select auth.uid()),
      locked_at = now()
  where id = p_period_id
  returning * into v_period;

  insert into public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, new_values)
  values (v_period.tenant_id, (select auth.uid()), 'LOCK', 'FiscalPeriod', v_period.id::text, v_checks);

  return v_period;
end;
$function$;

create or replace function public.reopen_fiscal_period(
  p_period_id uuid
)
returns public.fiscal_periods
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period public.fiscal_periods%rowtype;
begin
  select * into v_period from public.fiscal_periods where id = p_period_id for update;
  if not found or not private.can_access_tenant(v_period.tenant_id, 'finance', null::uuid) then
    raise exception 'Fiscal period not found or access denied';
  end if;

  if exists (
    select 1 from public.fiscal_years y
    where y.id = v_period.fiscal_year_id and y.status = 'CLOSED'
  ) then
    raise exception 'Cannot reopen a period belonging to a closed fiscal year';
  end if;

  update public.fiscal_periods
  set status = 'OPEN',
      locked_by = null,
      locked_at = null
  where id = p_period_id
  returning * into v_period;

  insert into public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, new_values)
  values (v_period.tenant_id, (select auth.uid()), 'REOPEN', 'FiscalPeriod', v_period.id::text, jsonb_build_object('status', 'OPEN'));

  return v_period;
end;
$function$;

create or replace function public.post_opening_balances(
  p_entry_date date,
  p_description text,
  p_lines jsonb,
  p_idempotency_key text default null
)
returns public.journal_entries
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_period_id uuid;
  v_entry_id uuid;
  v_entry public.journal_entries%rowtype;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', null::uuid) then
    raise exception 'Access denied: finance permission required';
  end if;

  perform private.seed_finance_defaults(v_tenant_id);
  v_period_id := private.resolve_open_period(v_tenant_id, p_entry_date);

  v_entry_id := private.post_journal_entry_with_meta(
    v_tenant_id,
    null,
    p_entry_date,
    v_period_id,
    'OPENING_BALANCE',
    null,
    coalesce(nullif(trim(p_description), ''), 'Opening balances import'),
    p_lines,
    'OPENING-BAL',
    p_idempotency_key,
    (select auth.uid())
  );

  select * into v_entry from public.journal_entries where id = v_entry_id;
  return v_entry;
end;
$function$;

create or replace function public.bulk_generate_term_invoices(
  p_invoices jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_item record;
  v_inv_no text;
  v_inv public.invoices%rowtype;
  v_created jsonb := '[]'::jsonb;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'invoices', null::uuid) then
    raise exception 'Access denied: invoices permission required';
  end if;

  if p_invoices is null or jsonb_typeof(p_invoices) <> 'array' or jsonb_array_length(p_invoices) = 0 then
    raise exception 'At least one invoice payload is required';
  end if;

  for v_item in
    select item.branch_id, item.student_id, item.currency, item.total_amount, item.status, item.due_date
    from jsonb_to_recordset(p_invoices) as item(
      branch_id uuid, student_id uuid, currency text, total_amount numeric, status text, due_date date
    )
  loop
    v_inv_no := public.next_invoice_number();
    insert into public.invoices (
      tenant_id, branch_id, student_id, invoice_number, currency, total_amount, paid_amount, status, due_date
    )
    values (
      v_tenant_id,
      v_item.branch_id,
      v_item.student_id,
      v_inv_no,
      v_item.currency,
      round(v_item.total_amount, 2),
      0,
      coalesce(nullif(v_item.status, ''), 'ISSUED')::public.invoice_status,
      v_item.due_date
    )
    returning * into v_inv;

    v_created := v_created || jsonb_build_array(row_to_json(v_inv)::jsonb);
  end loop;

  return v_created;
end;
$function$;

/* ------------------------------------------------------------------ */
/* 8. Phase 3-4 RPCs: Budgeting, Operating Expenses & Petty Cash      */
/* ------------------------------------------------------------------ */

create or replace function public.save_budget_with_lines(
  p_fiscal_year_id uuid,
  p_cost_centre_id uuid,
  p_name text,
  p_lines jsonb
)
returns public.budgets
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_budget public.budgets%rowtype;
  v_line record;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', null::uuid) then
    raise exception 'Access denied: finance permission required';
  end if;

  select * into v_budget
  from public.budgets b
  where b.tenant_id = v_tenant_id
    and b.fiscal_year_id = p_fiscal_year_id
    and coalesce(b.cost_centre_id, '00000000-0000-0000-0000-000000000000'::uuid)
      = coalesce(p_cost_centre_id, '00000000-0000-0000-0000-000000000000'::uuid)
  for update;

  if found then
    if v_budget.status = 'LOCKED' then
      raise exception 'Locked budgets cannot be modified';
    end if;
    update public.budgets
    set name = coalesce(nullif(trim(p_name), ''), name),
        status = 'DRAFT',
        approved_by = null,
        approved_at = null,
        updated_at = now()
    where id = v_budget.id
    returning * into v_budget;
  else
    insert into public.budgets (tenant_id, fiscal_year_id, cost_centre_id, name, status, created_by)
    values (v_tenant_id, p_fiscal_year_id, p_cost_centre_id, trim(p_name), 'DRAFT', (select auth.uid()))
    returning * into v_budget;
  end if;

  delete from public.budget_lines where budget_id = v_budget.id;

  if p_lines is not null and jsonb_typeof(p_lines) = 'array' then
    for v_line in
      select l.account_id, l.period_id, l.allocated_amount, l.notes
      from jsonb_to_recordset(p_lines) as l(
        account_id uuid, period_id uuid, allocated_amount numeric, notes text
      )
    loop
      insert into public.budget_lines (tenant_id, budget_id, account_id, period_id, allocated_amount, notes)
      values (v_tenant_id, v_budget.id, v_line.account_id, v_line.period_id, round(coalesce(v_line.allocated_amount, 0), 2), v_line.notes);
    end loop;
  end if;

  return v_budget;
end;
$function$;

create or replace function public.approve_budget(
  p_budget_id uuid
)
returns public.budgets
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_budget public.budgets%rowtype;
begin
  select * into v_budget from public.budgets where id = p_budget_id for update;
  if not found or not private.can_access_tenant(v_budget.tenant_id, 'finance', null::uuid) then
    raise exception 'Budget not found or access denied';
  end if;

  if v_budget.created_by = v_user_id then
    raise exception 'SOD_VIOLATION: Budget creator cannot approve their own budget';
  end if;

  update public.budgets
  set status = 'APPROVED',
      approved_by = v_user_id,
      approved_at = now(),
      updated_at = now()
  where id = p_budget_id
  returning * into v_budget;

  insert into public.approval_actions (tenant_id, entity_type, entity_id, actor_id, action, comment)
  values (v_tenant_id, 'BUDGET', p_budget_id, v_user_id, 'APPROVED', 'Budget approved');

  return v_budget;
end;
$function$;

create or replace function public.create_or_submit_expense(
  p_branch_id uuid,
  p_expense_date date,
  p_cost_centre_id uuid,
  p_account_id uuid,
  p_payee_name text,
  p_description text,
  p_amount numeric,
  p_vat_amount numeric default 0,
  p_payment_method text default 'BANK',
  p_receipt_url text default null,
  p_submit boolean default true
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_settings public.finance_settings%rowtype;
  v_expense_no text;
  v_row public.expenses%rowtype;
  v_total numeric(12, 2);
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', p_branch_id) then
    raise exception 'Access denied: finance permission required';
  end if;

  perform private.seed_finance_defaults(v_tenant_id);
  select * into v_settings from public.finance_settings where tenant_id = v_tenant_id;

  v_total := round(coalesce(p_amount, 0) + coalesce(p_vat_amount, 0), 2);
  if v_total <= 0 then
    raise exception 'Expense amount must be greater than zero';
  end if;

  if p_submit and v_total > coalesce(v_settings.receipt_required_above, 1000)
     and nullif(trim(coalesce(p_receipt_url, '')), '') is null
  then
    raise exception 'RECEIPT_REQUIRED: A receipt reference or URL is required for expenses above %', v_settings.receipt_required_above;
  end if;

  v_expense_no := private.next_document_no(v_tenant_id, 'EXP', 'EXP');

  insert into public.expenses (
    tenant_id, branch_id, expense_no, expense_date, cost_centre_id, account_id,
    payee_name, description, amount, vat_amount, payment_method, receipt_url,
    status, created_by
  )
  values (
    v_tenant_id, p_branch_id, v_expense_no, coalesce(p_expense_date, current_date),
    p_cost_centre_id, p_account_id, trim(p_payee_name), trim(p_description),
    round(p_amount, 2), round(coalesce(p_vat_amount, 0), 2), p_payment_method,
    nullif(trim(coalesce(p_receipt_url, '')), ''),
    case when p_submit then 'SUBMITTED' else 'DRAFT' end,
    v_user_id
  )
  returning * into v_row;

  if p_submit then
    insert into public.approval_actions (tenant_id, entity_type, entity_id, actor_id, action, comment)
    values (v_tenant_id, 'EXPENSE', v_row.id, v_user_id, 'SUBMITTED', v_row.description);
  end if;

  insert into public.audit_logs (tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values)
  values (v_tenant_id, p_branch_id, v_user_id, 'CREATE', 'Expense', v_row.id::text, row_to_json(v_row)::jsonb);

  return v_row;
end;
$function$;

create or replace function public.approve_expense(
  p_expense_id uuid,
  p_comment text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_row public.expenses%rowtype;
  v_settings public.finance_settings%rowtype;
  v_allocated numeric(14, 2);
  v_spent numeric(14, 2);
begin
  select * into v_row from public.expenses where id = p_expense_id for update;
  if not found or not private.can_access_tenant(v_row.tenant_id, 'finance', v_row.branch_id) then
    raise exception 'Expense not found or access denied';
  end if;

  if v_row.status <> 'SUBMITTED' then
    raise exception 'Only submitted expenses can be approved';
  end if;

  if v_row.created_by = v_user_id then
    raise exception 'SOD_VIOLATION: Expense creator cannot approve their own expense';
  end if;

  select * into v_settings from public.finance_settings where tenant_id = v_row.tenant_id;

  if v_settings.strict_budget then
    select coalesce(sum(bl.allocated_amount), 0)
    into v_allocated
    from public.budget_lines bl
    join public.budgets b on b.id = bl.budget_id
    join public.fiscal_years fy on fy.id = b.fiscal_year_id
    where b.tenant_id = v_row.tenant_id
      and b.status in ('APPROVED', 'LOCKED')
      and bl.account_id = v_row.account_id
      and (b.cost_centre_id is null or b.cost_centre_id = v_row.cost_centre_id)
      and v_row.expense_date between fy.start_date and fy.end_date;

    select coalesce(sum(ex.total_amount), 0)
    into v_spent
    from public.expenses ex
    where ex.tenant_id = v_row.tenant_id
      and ex.account_id = v_row.account_id
      and (v_row.cost_centre_id is null or ex.cost_centre_id = v_row.cost_centre_id)
      and ex.status in ('APPROVED', 'PAID')
      and ex.id <> v_row.id;

    if v_allocated <= 0 or (v_spent + v_row.total_amount) > v_allocated then
      raise exception 'BUDGET_EXCEEDED: Strict budget mode blocked approval (Allocated %, Used %, Requested %)',
        v_allocated, v_spent, v_row.total_amount;
    end if;
  end if;

  update public.expenses
  set status = 'APPROVED',
      approved_by = v_user_id,
      approved_at = now(),
      updated_at = now()
  where id = p_expense_id
  returning * into v_row;

  insert into public.approval_actions (tenant_id, entity_type, entity_id, actor_id, action, comment)
  values (v_row.tenant_id, 'EXPENSE', v_row.id, v_user_id, 'APPROVED', coalesce(p_comment, 'Approved'));

  return v_row;
end;
$function$;

create or replace function public.reject_expense(
  p_expense_id uuid,
  p_reason text
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_row public.expenses%rowtype;
begin
  select * into v_row from public.expenses where id = p_expense_id for update;
  if not found or not private.can_access_tenant(v_row.tenant_id, 'finance', v_row.branch_id) then
    raise exception 'Expense not found or access denied';
  end if;

  if v_row.status not in ('SUBMITTED', 'APPROVED') then
    raise exception 'Only submitted or approved expenses can be rejected';
  end if;

  update public.expenses
  set status = 'REJECTED',
      rejection_reason = trim(coalesce(p_reason, 'Rejected')),
      updated_at = now()
  where id = p_expense_id
  returning * into v_row;

  insert into public.approval_actions (tenant_id, entity_type, entity_id, actor_id, action, comment)
  values (v_row.tenant_id, 'EXPENSE', v_row.id, v_user_id, 'REJECTED', v_row.rejection_reason);

  return v_row;
end;
$function$;

create or replace function public.pay_expense(
  p_expense_id uuid,
  p_payment_reference text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_row public.expenses%rowtype;
  v_settings public.finance_settings%rowtype;
  v_period_id uuid;
  v_cash_acc uuid;
  v_vat_acc uuid;
  v_lines jsonb;
  v_journal_id uuid;
  v_mapping_key text;
begin
  select * into v_row from public.expenses where id = p_expense_id for update;
  if not found or not private.can_access_tenant(v_row.tenant_id, 'finance', v_row.branch_id) then
    raise exception 'Expense not found or access denied';
  end if;

  if v_row.status <> 'APPROVED' then
    raise exception 'Only approved expenses can be paid';
  end if;

  perform private.seed_finance_defaults(v_row.tenant_id);
  select * into v_settings from public.finance_settings where tenant_id = v_row.tenant_id;
  v_period_id := private.resolve_open_period(v_row.tenant_id, current_date);

  v_mapping_key := case v_row.payment_method
    when 'CASH' then 'FEE_CASH'
    when 'MPESA' then 'FEE_MPESA'
    when 'PETTY_CASH' then 'PETTY_CASH'
    else 'FEE_BANK'
  end;

  select m.account_id into v_cash_acc
  from public.finance_account_mappings m
  where m.tenant_id = v_row.tenant_id and m.mapping_key = v_mapping_key;

  if v_settings.vat_recoverable and v_row.vat_amount > 0 then
    select m.account_id into v_vat_acc
    from public.finance_account_mappings m
    where m.tenant_id = v_row.tenant_id and m.mapping_key = 'VAT_INPUT';

    v_lines := jsonb_build_array(
      jsonb_build_object('account_id', v_row.account_id, 'cost_centre_id', v_row.cost_centre_id, 'debit', v_row.amount, 'credit', 0, 'memo', v_row.description),
      jsonb_build_object('account_id', v_vat_acc, 'cost_centre_id', v_row.cost_centre_id, 'debit', v_row.vat_amount, 'credit', 0, 'memo', 'Recoverable VAT input'),
      jsonb_build_object('account_id', v_cash_acc, 'debit', 0, 'credit', v_row.total_amount, 'memo', 'Paid to ' || v_row.payee_name)
    );
  else
    v_lines := jsonb_build_array(
      jsonb_build_object('account_id', v_row.account_id, 'cost_centre_id', v_row.cost_centre_id, 'debit', v_row.total_amount, 'credit', 0, 'memo', v_row.description),
      jsonb_build_object('account_id', v_cash_acc, 'debit', 0, 'credit', v_row.total_amount, 'memo', 'Paid to ' || v_row.payee_name)
    );
  end if;

  v_journal_id := private.post_journal_entry_with_meta(
    v_row.tenant_id,
    v_row.branch_id,
    current_date,
    v_period_id,
    'EXPENSE',
    v_row.id,
    'Expense ' || v_row.expense_no || ': ' || v_row.payee_name,
    v_lines,
    coalesce(nullif(trim(coalesce(p_payment_reference, '')), ''), v_row.expense_no),
    'expense_pay:' || v_row.id::text,
    v_row.approved_by
  );

  update public.expenses
  set status = 'PAID',
      paid_by = v_user_id,
      paid_at = now(),
      payment_reference = coalesce(nullif(trim(coalesce(p_payment_reference, '')), ''), payment_reference),
      journal_entry_id = v_journal_id,
      updated_at = now()
  where id = p_expense_id
  returning * into v_row;

  insert into public.approval_actions (tenant_id, entity_type, entity_id, actor_id, action, comment)
  values (v_row.tenant_id, 'EXPENSE', v_row.id, v_user_id, 'PAID', v_row.payment_reference);

  return v_row;
end;
$function$;

create or replace function public.open_petty_cash_float(
  p_branch_id uuid,
  p_name text,
  p_custodian_id uuid,
  p_float_limit numeric,
  p_initial_funding numeric default 0,
  p_funding_source text default 'BANK'
)
returns public.petty_cash_floats
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_petty_acc uuid;
  v_source_acc uuid;
  v_float public.petty_cash_floats%rowtype;
  v_tx_id uuid := gen_random_uuid();
  v_tx_no text;
  v_period_id uuid;
  v_journal_id uuid;
begin
  if v_tenant_id is null or not private.can_access_tenant(v_tenant_id, 'finance', p_branch_id) then
    raise exception 'Access denied: finance permission required';
  end if;

  perform private.seed_finance_defaults(v_tenant_id);
  select m.account_id into v_petty_acc
  from public.finance_account_mappings m
  where m.tenant_id = v_tenant_id and m.mapping_key = 'PETTY_CASH';

  insert into public.petty_cash_floats (
    tenant_id, branch_id, name, custodian_id, gl_account_id, float_limit, current_balance
  )
  values (
    v_tenant_id, p_branch_id, trim(p_name), p_custodian_id, v_petty_acc, round(p_float_limit, 2), round(coalesce(p_initial_funding, 0), 2)
  )
  returning * into v_float;

  if coalesce(p_initial_funding, 0) > 0 then
    v_period_id := private.resolve_open_period(v_tenant_id, current_date);
    select m.account_id into v_source_acc
    from public.finance_account_mappings m
    where m.tenant_id = v_tenant_id
      and m.mapping_key = case p_funding_source when 'CASH' then 'FEE_CASH' when 'MPESA' then 'FEE_MPESA' else 'FEE_BANK' end;

    v_tx_no := private.next_document_no(v_tenant_id, 'PCV', 'PCV');
    v_journal_id := private.post_journal_entry_with_meta(
      v_tenant_id, p_branch_id, current_date, v_period_id, 'PETTY_CASH', v_tx_id,
      'Petty cash float opening funding: ' || v_float.name,
      jsonb_build_array(
        jsonb_build_object('account_id', v_petty_acc, 'debit', round(p_initial_funding, 2), 'credit', 0, 'memo', 'Fund petty cash float'),
        jsonb_build_object('account_id', v_source_acc, 'debit', 0, 'credit', round(p_initial_funding, 2), 'memo', 'Transfer to petty cash')
      ),
      v_tx_no, 'pc_open:' || v_float.id::text, (select auth.uid())
    );

    insert into public.petty_cash_transactions (
      id, tenant_id, float_id, tx_no, tx_date, tx_type, account_id, description, amount, created_by, journal_entry_id
    )
    values (
      v_tx_id, v_tenant_id, v_float.id, v_tx_no, current_date, 'OPENING', v_source_acc,
      'Initial float funding', round(p_initial_funding, 2), (select auth.uid()), v_journal_id
    );
  end if;

  return v_float;
end;
$function$;

create or replace function public.record_petty_cash_disbursement(
  p_float_id uuid,
  p_tx_date date,
  p_account_id uuid,
  p_cost_centre_id uuid,
  p_payee_name text,
  p_description text,
  p_amount numeric,
  p_receipt_ref text default null
)
returns public.petty_cash_transactions
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_float public.petty_cash_floats%rowtype;
  v_period_id uuid;
  v_tx_id uuid := gen_random_uuid();
  v_tx_no text;
  v_journal_id uuid;
  v_tx public.petty_cash_transactions%rowtype;
begin
  select * into v_float from public.petty_cash_floats where id = p_float_id for update;
  if not found or not private.can_access_tenant(v_float.tenant_id, 'finance', v_float.branch_id) then
    raise exception 'Petty cash float not found or access denied';
  end if;

  if round(p_amount, 2) <= 0 or round(p_amount, 2) > v_float.current_balance then
    raise exception 'Insufficient petty cash float balance (% available)', v_float.current_balance;
  end if;

  v_period_id := private.resolve_open_period(v_float.tenant_id, coalesce(p_tx_date, current_date));
  v_tx_no := private.next_document_no(v_float.tenant_id, 'PCV', 'PCV');

  v_journal_id := private.post_journal_entry_with_meta(
    v_float.tenant_id, v_float.branch_id, coalesce(p_tx_date, current_date), v_period_id,
    'PETTY_CASH', v_tx_id,
    'Petty cash voucher ' || v_tx_no || ': ' || trim(p_description),
    jsonb_build_array(
      jsonb_build_object('account_id', p_account_id, 'cost_centre_id', p_cost_centre_id, 'debit', round(p_amount, 2), 'credit', 0, 'memo', trim(p_description)),
      jsonb_build_object('account_id', v_float.gl_account_id, 'debit', 0, 'credit', round(p_amount, 2), 'memo', 'Petty cash paid to ' || trim(coalesce(p_payee_name, 'Payee')))
    ),
    coalesce(nullif(trim(coalesce(p_receipt_ref, '')), ''), v_tx_no),
    'pc_disb:' || v_tx_id::text,
    (select auth.uid())
  );

  insert into public.petty_cash_transactions (
    id, tenant_id, float_id, tx_no, tx_date, tx_type, account_id, cost_centre_id,
    payee_name, description, amount, receipt_ref, created_by, journal_entry_id
  )
  values (
    v_tx_id, v_float.tenant_id, v_float.id, v_tx_no, coalesce(p_tx_date, current_date),
    'DISBURSEMENT', p_account_id, p_cost_centre_id, trim(p_payee_name), trim(p_description),
    round(p_amount, 2), nullif(trim(coalesce(p_receipt_ref, '')), ''), (select auth.uid()), v_journal_id
  )
  returning * into v_tx;

  update public.petty_cash_floats
  set current_balance = current_balance - round(p_amount, 2),
      updated_at = now()
  where id = v_float.id;

  return v_tx;
end;
$function$;

create or replace function public.replenish_petty_cash_float(
  p_float_id uuid,
  p_amount numeric,
  p_funding_source text default 'BANK',
  p_reference text default null
)
returns public.petty_cash_transactions
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_float public.petty_cash_floats%rowtype;
  v_source_acc uuid;
  v_period_id uuid;
  v_tx_id uuid := gen_random_uuid();
  v_tx_no text;
  v_journal_id uuid;
  v_tx public.petty_cash_transactions%rowtype;
begin
  select * into v_float from public.petty_cash_floats where id = p_float_id for update;
  if not found or not private.can_access_tenant(v_float.tenant_id, 'finance', v_float.branch_id) then
    raise exception 'Petty cash float not found or access denied';
  end if;

  if round(p_amount, 2) <= 0 then
    raise exception 'Replenishment amount must be positive';
  end if;

  if v_float.current_balance + round(p_amount, 2) > v_float.float_limit then
    raise exception 'Replenishment exceeds float limit (%)', v_float.float_limit;
  end if;

  select m.account_id into v_source_acc
  from public.finance_account_mappings m
  where m.tenant_id = v_float.tenant_id
    and m.mapping_key = case p_funding_source when 'CASH' then 'FEE_CASH' when 'MPESA' then 'FEE_MPESA' else 'FEE_BANK' end;

  v_period_id := private.resolve_open_period(v_float.tenant_id, current_date);
  v_tx_no := private.next_document_no(v_float.tenant_id, 'PCV', 'PCV');

  v_journal_id := private.post_journal_entry_with_meta(
    v_float.tenant_id, v_float.branch_id, current_date, v_period_id,
    'PETTY_CASH', v_tx_id,
    'Petty cash replenishment: ' || v_float.name,
    jsonb_build_array(
      jsonb_build_object('account_id', v_float.gl_account_id, 'debit', round(p_amount, 2), 'credit', 0, 'memo', 'Replenish petty cash float'),
      jsonb_build_object('account_id', v_source_acc, 'debit', 0, 'credit', round(p_amount, 2), 'memo', 'Float replenishment transfer')
    ),
    coalesce(nullif(trim(coalesce(p_reference, '')), ''), v_tx_no),
    'pc_replenish:' || v_tx_id::text,
    (select auth.uid())
  );

  insert into public.petty_cash_transactions (
    id, tenant_id, float_id, tx_no, tx_date, tx_type, account_id,
    description, amount, receipt_ref, created_by, journal_entry_id
  )
  values (
    v_tx_id, v_float.tenant_id, v_float.id, v_tx_no, current_date, 'REPLENISHMENT', v_source_acc,
    'Petty cash replenishment', round(p_amount, 2), nullif(trim(coalesce(p_reference, '')), ''),
    (select auth.uid()), v_journal_id
  )
  returning * into v_tx;

  update public.petty_cash_floats
  set current_balance = current_balance + round(p_amount, 2),
      updated_at = now()
  where id = v_float.id;

  return v_tx;
end;
$function$;

/* ------------------------------------------------------------------ */
/* 9. RLS, Privileges & Schema Reload                                 */
/* ------------------------------------------------------------------ */

do $$
declare
  t text;
begin
  foreach t in array array[
    'approval_thresholds',
    'approval_actions',
    'budgets',
    'budget_lines',
    'expenses',
    'petty_cash_floats',
    'petty_cash_transactions'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists finance_read on public.%I', t);
    execute format(
      'create policy finance_read on public.%I for select to authenticated '
      'using (private.can_access_tenant(tenant_id, %L, null::uuid) '
      'or exists (select 1 from public.branches b where b.tenant_id = %I.tenant_id '
      'and private.can_access_tenant(%I.tenant_id, %L, b.id)))',
      t, 'finance', t, t, 'finance'
    );
  end loop;
end;
$$;

revoke all on
  public.document_sequences,
  public.approval_thresholds,
  public.approval_actions,
  public.budgets,
  public.budget_lines,
  public.expenses,
  public.petty_cash_floats,
  public.petty_cash_transactions
from public, anon, authenticated;

grant select on
  public.approval_thresholds,
  public.approval_actions,
  public.budgets,
  public.budget_lines,
  public.expenses,
  public.petty_cash_floats,
  public.petty_cash_transactions
to authenticated;

grant all on
  public.document_sequences,
  public.approval_thresholds,
  public.approval_actions,
  public.budgets,
  public.budget_lines,
  public.expenses,
  public.petty_cash_floats,
  public.petty_cash_transactions
to service_role;

revoke all on function private.check_journal_entry_balanced() from public, anon, authenticated;
revoke all on function private.next_document_no(uuid, text, text, integer) from public, anon, authenticated;
revoke all on function private.resolve_open_period(uuid, date) from public, anon, authenticated;
revoke all on function private.post_journal_entry_with_meta(uuid, uuid, date, uuid, text, uuid, text, jsonb, text, text, uuid) from public, anon, authenticated;
revoke all on function private.post_wallet_gl_entry(uuid, uuid, text, uuid, numeric, text, text, text, text, text) from public, anon, authenticated;

grant execute on function public.create_gl_account(text, text, text, uuid, boolean, text) to authenticated, service_role;
grant execute on function public.update_gl_account(uuid, text, boolean, uuid, boolean) to authenticated, service_role;
grant execute on function public.post_manual_journal(date, uuid, text, text, jsonb, text) to authenticated, service_role;
grant execute on function public.reverse_gl_journal(uuid, date, text) to authenticated, service_role;
grant execute on function public.upsert_cost_centre(uuid, text, uuid, uuid, boolean) to authenticated, service_role;
grant execute on function public.update_finance_account_mapping(text, uuid) to authenticated, service_role;
grant execute on function public.update_finance_settings(text, boolean, boolean, boolean, numeric, integer, numeric) to authenticated, service_role;
grant execute on function public.run_period_close_checks(uuid) to authenticated, service_role;
grant execute on function public.lock_fiscal_period(uuid) to authenticated, service_role;
grant execute on function public.reopen_fiscal_period(uuid) to authenticated, service_role;
grant execute on function public.post_opening_balances(date, text, jsonb, text) to authenticated, service_role;
grant execute on function public.bulk_generate_term_invoices(jsonb) to authenticated, service_role;
grant execute on function public.save_budget_with_lines(uuid, uuid, text, jsonb) to authenticated, service_role;
grant execute on function public.approve_budget(uuid) to authenticated, service_role;
grant execute on function public.create_or_submit_expense(uuid, date, uuid, uuid, text, text, numeric, numeric, text, text, boolean) to authenticated, service_role;
grant execute on function public.approve_expense(uuid, text) to authenticated, service_role;
grant execute on function public.reject_expense(uuid, text) to authenticated, service_role;
grant execute on function public.pay_expense(uuid, text) to authenticated, service_role;
grant execute on function public.open_petty_cash_float(uuid, text, uuid, numeric, numeric, text) to authenticated, service_role;
grant execute on function public.record_petty_cash_disbursement(uuid, date, uuid, uuid, text, text, numeric, text) to authenticated, service_role;
grant execute on function public.replenish_petty_cash_float(uuid, numeric, text, text) to authenticated, service_role;

notify pgrst, 'reload schema';
