create table if not exists public.finance_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  base_currency text not null default 'KES' check (base_currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.fiscal_years (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  academic_year_id uuid,
  name text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED')),
  created_at timestamptz not null default now(),
  check (start_date <= end_date),
  unique (tenant_id, id),
  unique (tenant_id, academic_year_id),
  foreign key (tenant_id, academic_year_id)
    references public.academic_years (tenant_id, id) on delete restrict
);

create unique index if not exists academic_terms_tenant_id_uidx
  on public.academic_terms (tenant_id, id);

create table if not exists public.fiscal_periods (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  fiscal_year_id uuid not null,
  academic_term_id uuid,
  name text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'LOCKED')),
  created_at timestamptz not null default now(),
  check (start_date <= end_date),
  unique (tenant_id, id),
  unique (tenant_id, academic_term_id),
  foreign key (tenant_id, fiscal_year_id)
    references public.fiscal_years (tenant_id, id) on delete cascade,
  foreign key (tenant_id, academic_term_id)
    references public.academic_terms (tenant_id, id) on delete restrict
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  code text not null,
  name text not null,
  account_type text not null
    check (account_type in ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE')),
  parent_id uuid,
  is_postable boolean not null default true,
  normal_balance text not null check (normal_balance in ('DEBIT', 'CREDIT')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, code),
  foreign key (tenant_id, parent_id)
    references public.accounts (tenant_id, id) on delete restrict
);

create table if not exists public.cost_centres (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid,
  name text not null,
  head_staff_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  foreign key (tenant_id, head_staff_id)
    references public.profiles (tenant_id, id) on delete set null (head_staff_id)
);

create unique index if not exists cost_centres_tenant_branch_name_uidx
  on public.cost_centres (
    tenant_id,
    coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(name)
  );

create table if not exists public.finance_account_mappings (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  mapping_key text not null
    check (mapping_key in (
      'FEE_RECEIVABLE',
      'FEE_INCOME',
      'FEE_CASH',
      'FEE_BANK',
      'FEE_MPESA',
      'FEE_UNSPECIFIED'
    )),
  account_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, mapping_key),
  foreign key (tenant_id, account_id)
    references public.accounts (tenant_id, id) on delete restrict
);

create table if not exists public.journal_counters (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  last_value bigint not null default 0 check (last_value >= 0)
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid,
  entry_no text not null,
  entry_date date not null,
  period_id uuid not null,
  source_type text not null
    check (source_type in (
      'MANUAL',
      'FEE_INVOICE',
      'FEE_PAYMENT',
      'EXPENSE',
      'SUPPLIER_INVOICE',
      'SUPPLIER_PAYMENT',
      'STOCK_ISSUE',
      'ADJUSTMENT'
    )),
  source_id uuid,
  description text not null,
  status text not null default 'POSTED' check (status in ('POSTED', 'REVERSED')),
  reversed_by_entry_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  posted_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, entry_no),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete restrict,
  foreign key (tenant_id, period_id)
    references public.fiscal_periods (tenant_id, id) on delete restrict,
  foreign key (tenant_id, reversed_by_entry_id)
    references public.journal_entries (tenant_id, id) on delete restrict
);

create unique index if not exists journal_entries_source_uidx
  on public.journal_entries (tenant_id, source_type, source_id)
  where source_id is not null;
create index if not exists journal_entries_tenant_date_idx
  on public.journal_entries (tenant_id, entry_date desc);
create index if not exists journal_entries_period_idx
  on public.journal_entries (tenant_id, period_id);

create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  entry_id uuid not null,
  account_id uuid not null,
  cost_centre_id uuid,
  debit numeric(12, 2) not null default 0 check (debit >= 0),
  credit numeric(12, 2) not null default 0 check (credit >= 0),
  memo text,
  created_at timestamptz not null default now(),
  check (
    (debit > 0 and credit = 0)
    or (credit > 0 and debit = 0)
  ),
  foreign key (tenant_id, entry_id)
    references public.journal_entries (tenant_id, id) on delete restrict,
  foreign key (tenant_id, account_id)
    references public.accounts (tenant_id, id) on delete restrict,
  foreign key (tenant_id, cost_centre_id)
    references public.cost_centres (tenant_id, id) on delete restrict
);

create index if not exists journal_lines_account_period_idx
  on public.journal_lines (tenant_id, account_id, entry_id);
create index if not exists journal_lines_cost_centre_idx
  on public.journal_lines (tenant_id, cost_centre_id)
  where cost_centre_id is not null;

create table if not exists public.fee_payments (
  id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid not null,
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  method text not null
    check (method in ('CASH', 'BANK', 'MPESA', 'UNSPECIFIED')),
  reference text check (reference is null or length(reference) <= 120),
  paid_at timestamptz not null default now(),
  received_by uuid references public.profiles (id) on delete set null,
  journal_entry_id uuid not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, journal_entry_id),
  foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete restrict,
  foreign key (tenant_id, journal_entry_id)
    references public.journal_entries (tenant_id, id) on delete restrict
);

create index if not exists fee_payments_invoice_paid_at_idx
  on public.fee_payments (tenant_id, invoice_id, paid_at desc);

alter table public.invoices
  add column if not exists issued_at timestamptz;

update public.invoices
set issued_at = created_at
where status <> 'DRAFT'
  and issued_at is null;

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

create or replace function private.seed_finance_defaults_after_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.finance_settings (tenant_id, base_currency)
  values (new.id, 'KES')
  on conflict (tenant_id) do nothing;

  perform private.seed_finance_defaults(new.id);
  return new;
end;
$function$;

drop trigger if exists tenants_seed_finance_defaults on public.tenants;
create trigger tenants_seed_finance_defaults
after insert on public.tenants
for each row execute function private.seed_finance_defaults_after_tenant();

create or replace function private.set_first_branch_finance_currency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform 1
  from public.tenants tenant
  where tenant.id = new.tenant_id
  for update;

  if not exists (
    select 1
    from public.branches branch
    where branch.tenant_id = new.tenant_id
      and branch.id <> new.id
  ) then
    insert into public.finance_settings (tenant_id, base_currency)
    values (new.tenant_id, new.currency)
    on conflict (tenant_id) do update
    set base_currency = excluded.base_currency,
        updated_at = now();
  end if;
  return new;
end;
$function$;

drop trigger if exists branches_set_first_finance_currency on public.branches;
create trigger branches_set_first_finance_currency
after insert on public.branches
for each row execute function private.set_first_branch_finance_currency();

create or replace function private.sync_fiscal_year_from_academic_year()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_year public.fiscal_years%rowtype;
begin
  select * into target_year
  from public.fiscal_years fiscal_year
  where fiscal_year.tenant_id = new.tenant_id
    and fiscal_year.academic_year_id = new.id
  for update;

  if not found then
    insert into public.fiscal_years (
      tenant_id, academic_year_id, name, start_date, end_date
    )
    values (
      new.tenant_id, new.id, new.name, new.start_date, new.end_date
    );
    return new;
  end if;

  if (target_year.name, target_year.start_date, target_year.end_date)
      is distinct from (new.name, new.start_date, new.end_date) then
    if target_year.status <> 'OPEN'
      or exists (
        select 1
        from public.journal_entries entry
        join public.fiscal_periods period
          on period.tenant_id = entry.tenant_id
         and period.id = entry.period_id
        where period.tenant_id = new.tenant_id
          and period.fiscal_year_id = target_year.id
      )
    then
      raise exception 'Academic year dates cannot change after finance entries exist or the fiscal year is closed';
    end if;

    update public.fiscal_years
    set name = new.name,
        start_date = new.start_date,
        end_date = new.end_date
    where tenant_id = new.tenant_id
      and id = target_year.id;
  end if;
  return new;
end;
$function$;

drop trigger if exists academic_years_sync_fiscal_year on public.academic_years;
create trigger academic_years_sync_fiscal_year
after insert or update of name, start_date, end_date on public.academic_years
for each row execute function private.sync_fiscal_year_from_academic_year();

create or replace function private.sync_fiscal_period_from_academic_term()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_fiscal_year public.fiscal_years%rowtype;
  target_period public.fiscal_periods%rowtype;
begin
  select * into target_fiscal_year
  from public.fiscal_years fiscal_year
  where fiscal_year.tenant_id = new.tenant_id
    and fiscal_year.academic_year_id = new.academic_year_id
  for update;

  if not found then
    raise exception 'Fiscal year must exist before its academic term can be synchronized';
  end if;

  select * into target_period
  from public.fiscal_periods period
  where period.tenant_id = new.tenant_id
    and period.academic_term_id = new.id
  for update;

  if not found then
    insert into public.fiscal_periods (
      tenant_id, fiscal_year_id, academic_term_id, name, start_date, end_date
    )
    values (
      new.tenant_id,
      target_fiscal_year.id,
      new.id,
      new.name,
      new.start_date,
      new.end_date
    );
    return new;
  end if;

  if target_period.fiscal_year_id <> target_fiscal_year.id
    or (target_period.name, target_period.start_date, target_period.end_date)
      is distinct from (new.name, new.start_date, new.end_date)
  then
    if target_period.status <> 'OPEN'
      or exists (
        select 1
        from public.journal_entries entry
        where entry.tenant_id = new.tenant_id
          and entry.period_id = target_period.id
      )
    then
      raise exception 'Academic term cannot change after finance entries exist or the period is locked';
    end if;

    update public.fiscal_periods
    set fiscal_year_id = target_fiscal_year.id,
        name = new.name,
        start_date = new.start_date,
        end_date = new.end_date
    where tenant_id = new.tenant_id
      and id = target_period.id;
  end if;
  return new;
end;
$function$;

drop trigger if exists academic_terms_sync_fiscal_period on public.academic_terms;
create trigger academic_terms_sync_fiscal_period
after insert or update of academic_year_id, name, start_date, end_date on public.academic_terms
for each row execute function private.sync_fiscal_period_from_academic_term();

insert into public.fiscal_years (
  tenant_id, academic_year_id, name, start_date, end_date
)
select tenant_id, id, name, start_date, end_date
from public.academic_years
on conflict (tenant_id, academic_year_id) do nothing;

insert into public.fiscal_periods (
  tenant_id, fiscal_year_id, academic_term_id, name, start_date, end_date
)
select term.tenant_id, fiscal_year.id, term.id, term.name, term.start_date, term.end_date
from public.academic_terms term
join public.fiscal_years fiscal_year
  on fiscal_year.tenant_id = term.tenant_id
 and fiscal_year.academic_year_id = term.academic_year_id
on conflict (tenant_id, academic_term_id) do nothing;

insert into public.finance_settings (tenant_id, base_currency)
select tenant.id,
  coalesce((
    select branch.currency
    from public.branches branch
    where branch.tenant_id = tenant.id
    order by branch.created_at, branch.id
    limit 1
  ), 'KES')
from public.tenants tenant
on conflict (tenant_id) do nothing;

do $$
declare
  target_tenant_id uuid;
begin
  for target_tenant_id in select tenant.id from public.tenants tenant
  loop
    perform private.seed_finance_defaults(target_tenant_id);
  end loop;
end;
$$;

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
declare
  target_entry_id uuid;
  target_period_id uuid;
  next_entry_no bigint;
  line_count bigint;
  debit_total numeric(14, 2);
  credit_total numeric(14, 2);
begin
  if p_description is null or length(trim(p_description)) = 0 then
    raise exception 'A journal description is required';
  end if;

  if p_source_type is null or p_source_type not in (
    'MANUAL',
    'FEE_INVOICE',
    'FEE_PAYMENT',
    'EXPENSE',
    'SUPPLIER_INVOICE',
    'SUPPLIER_PAYMENT',
    'STOCK_ISSUE',
    'ADJUSTMENT'
  ) then
    raise exception 'Unsupported journal source type';
  end if;

  if p_source_type <> 'MANUAL' and p_source_id is null then
    raise exception 'A source id is required for linked journal entries';
  end if;

  if p_branch_id is not null and not exists (
    select 1
    from public.branches branch
    where branch.tenant_id = p_tenant_id
      and branch.id = p_branch_id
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
    raise exception 'Journal date must fall within an open fiscal period';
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
    account_id uuid,
    cost_centre_id uuid,
    debit numeric,
    credit numeric,
    memo text
  );

  if line_count < 2 or debit_total <= 0 or debit_total <> credit_total then
    raise exception 'Journal debits and credits must be equal and greater than zero';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_lines) as line(
      account_id uuid,
      cost_centre_id uuid,
      debit numeric,
      credit numeric,
      memo text
    )
    left join public.accounts account
      on account.tenant_id = p_tenant_id
     and account.id = line.account_id
    left join public.cost_centres cost_centre
      on cost_centre.tenant_id = p_tenant_id
     and cost_centre.id = line.cost_centre_id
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

  insert into public.journal_counters (tenant_id, last_value)
  values (p_tenant_id, 0)
  on conflict (tenant_id) do nothing;

  update public.journal_counters counter
  set last_value = counter.last_value + 1
  where counter.tenant_id = p_tenant_id
  returning counter.last_value into next_entry_no;

  insert into public.journal_entries (
    tenant_id,
    branch_id,
    entry_no,
    entry_date,
    period_id,
    source_type,
    source_id,
    description,
    created_by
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
    (select auth.uid())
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
    account_id uuid,
    cost_centre_id uuid,
    debit numeric,
    credit numeric,
    memo text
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
      'entry_date', p_entry_date
    )
  );

  return target_entry_id;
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

  select period.id into target_period_id
  from public.fiscal_periods period
  where period.tenant_id = p_tenant_id
    and period.status = 'OPEN'
    and p_reversal_date between period.start_date and period.end_date
  order by period.start_date desc
  limit 1;

  if target_period_id is null then
    raise exception 'No open fiscal period exists for the reversal date';
  end if;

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

  reversal_entry_id := private.post_journal_entry(
    p_tenant_id,
    original_entry.branch_id,
    p_reversal_date,
    target_period_id,
    'ADJUSTMENT',
    original_entry.id,
    p_description,
    reversal_lines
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
        new.created_by, new.approved_by, new.posted_at)
      is distinct from
       (old.id, old.tenant_id, old.branch_id, old.entry_no, old.entry_date,
        old.period_id, old.source_type, old.source_id, old.description,
        old.created_by, old.approved_by, old.posted_at)
  then
    raise exception 'Posted journal entries are immutable; reverse the entry instead';
  end if;
  return new;
end;
$function$;

drop trigger if exists journal_entries_immutable on public.journal_entries;
create trigger journal_entries_immutable
before update or delete on public.journal_entries
for each row execute function private.guard_journal_entry_update();

create or replace function private.guard_journal_line_immutability()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'Journal lines are immutable';
end;
$function$;

drop trigger if exists journal_lines_immutable on public.journal_lines;
create trigger journal_lines_immutable
before update or delete on public.journal_lines
for each row execute function private.guard_journal_line_immutability();

create or replace function private.guard_fee_payment_immutability()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'Fee payment records are immutable';
end;
$function$;

drop trigger if exists fee_payments_immutable on public.fee_payments;
create trigger fee_payments_immutable
before update or delete on public.fee_payments
for each row execute function private.guard_fee_payment_immutability();

create or replace function private.guard_invoice_accounting_fields()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.paid_amount <> 0 or new.status not in ('DRAFT', 'ISSUED') then
      raise exception 'New invoices must be unpaid and either draft or issued';
    end if;
    if new.status = 'ISSUED' then
      new.issued_at := now();
      if new.total_amount <= 0 then
        raise exception 'Issued invoices must have a positive total';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.status <> 'DRAFT'
      or exists (
        select 1 from public.journal_entries entry
        where entry.tenant_id = old.tenant_id
          and entry.source_type = 'FEE_INVOICE'
          and entry.source_id = old.id
      )
    then
      raise exception 'Issued or posted invoices cannot be deleted';
    end if;
    return old;
  end if;

  if new.paid_amount is distinct from old.paid_amount
    and current_setting('darasa360.allow_invoice_payment', true) is distinct from 'on'
  then
    raise exception 'Invoice paid amounts can only be changed by recording a payment';
  end if;

  if old.status <> 'DRAFT'
    and (new.total_amount, new.currency, new.student_id, new.branch_id)
      is distinct from
       (old.total_amount, old.currency, old.student_id, old.branch_id)
  then
    raise exception 'Issued invoice financial details cannot be edited';
  end if;

  if old.status <> 'DRAFT' and new.status = 'DRAFT' then
    raise exception 'Issued invoices cannot return to draft';
  end if;

  if old.status = 'VOID' and new.status <> 'VOID' then
    raise exception 'Voided invoices cannot be reopened';
  end if;

  if new.status = 'PAID' and new.paid_amount <> new.total_amount then
    raise exception 'An invoice can only be marked paid when its balance is zero';
  end if;

  if new.status = 'PARTIALLY_PAID'
    and (new.paid_amount <= 0 or new.paid_amount >= new.total_amount)
  then
    raise exception 'Partially paid invoices must have a positive remaining balance';
  end if;

  if new.status = 'VOID' and new.paid_amount > 0 then
    raise exception 'Invoices with payments cannot be voided; reverse or refund their payments first';
  end if;

  if old.status = 'DRAFT' and new.status = 'ISSUED' then
    new.issued_at := now();
    if new.total_amount <= 0 then
      raise exception 'Issued invoices must have a positive total';
    end if;
  elsif new.issued_at is distinct from old.issued_at then
    raise exception 'Invoice issue dates are system managed';
  end if;

  return new;
end;
$function$;

drop trigger if exists invoices_guard_accounting_fields on public.invoices;
create trigger invoices_guard_accounting_fields
before insert or update or delete on public.invoices
for each row execute function private.guard_invoice_accounting_fields();

create or replace function private.post_issued_fee_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  base_currency text;
  target_period_id uuid;
  receivable_account_id uuid;
  income_account_id uuid;
begin
  if new.status <> 'ISSUED' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status <> 'DRAFT' then
    return new;
  end if;

  select setting.base_currency into base_currency
  from public.finance_settings setting
  where setting.tenant_id = new.tenant_id;

  if base_currency is null then
    raise exception 'Finance base currency is not configured for this school';
  end if;

  if new.currency <> base_currency then
    raise exception 'Invoice currency % does not match the school ledger currency %',
      new.currency, base_currency;
  end if;

  select period.id into target_period_id
  from public.fiscal_periods period
  where period.tenant_id = new.tenant_id
    and period.status = 'OPEN'
    and new.issued_at::date between period.start_date and period.end_date
  order by period.start_date desc
  limit 1;

  if target_period_id is null then
    raise exception 'No open fiscal period exists for the invoice issue date';
  end if;

  select mapping.account_id into receivable_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = new.tenant_id
    and mapping.mapping_key = 'FEE_RECEIVABLE';

  select mapping.account_id into income_account_id
  from public.finance_account_mappings mapping
  where mapping.tenant_id = new.tenant_id
    and mapping.mapping_key = 'FEE_INCOME';

  if receivable_account_id is null or income_account_id is null then
    raise exception 'Default fee ledger accounts are not configured';
  end if;

  perform private.post_journal_entry(
    new.tenant_id,
    new.branch_id,
    new.issued_at::date,
    target_period_id,
    'FEE_INVOICE',
    new.id,
    'Fee invoice ' || new.invoice_number || ' issued',
    jsonb_build_array(
      jsonb_build_object(
        'account_id', receivable_account_id,
        'debit', new.total_amount,
        'credit', 0,
        'memo', 'Student fees receivable'
      ),
      jsonb_build_object(
        'account_id', income_account_id,
        'debit', 0,
        'credit', new.total_amount,
        'memo', 'Fees income'
      )
    )
  );
  return new;
end;
$function$;

drop trigger if exists invoices_post_issued_fee_invoice on public.invoices;
create trigger invoices_post_issued_fee_invoice
after insert or update of status on public.invoices
for each row execute function private.post_issued_fee_invoice();

create or replace function private.reverse_voided_fee_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  original_entry_id uuid;
begin
  if new.status <> 'VOID' or old.status = 'VOID' then
    return new;
  end if;

  select entry.id into original_entry_id
  from public.journal_entries entry
  where entry.tenant_id = new.tenant_id
    and entry.source_type = 'FEE_INVOICE'
    and entry.source_id = new.id;

  if original_entry_id is not null then
    perform private.reverse_journal_entry(
      new.tenant_id,
      original_entry_id,
      current_date,
      'Void fee invoice ' || new.invoice_number
    );
  end if;
  return new;
end;
$function$;

drop trigger if exists invoices_reverse_voided_fee_invoice on public.invoices;
create trigger invoices_reverse_voided_fee_invoice
after update of status on public.invoices
for each row execute function private.reverse_voided_fee_invoice();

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

  if p_method is null or p_method not in ('CASH', 'BANK', 'MPESA', 'UNSPECIFIED') then
    raise exception 'Unsupported payment method';
  end if;

  if target_invoice.status in ('DRAFT', 'VOID') then
    raise exception 'Payments cannot be recorded for draft or void invoices';
  end if;

  if not exists (
    select 1
    from public.journal_entries entry
    where entry.tenant_id = target_invoice.tenant_id
      and entry.source_type = 'FEE_INVOICE'
      and entry.source_id = target_invoice.id
      and entry.status = 'POSTED'
  ) then
    raise exception 'This invoice predates ledger posting and needs an approved opening-balance conversion before recording payments';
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

create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount numeric
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $function$
begin
  raise exception 'Payment method is required. Reload the app and record this payment again.';
end;
$function$;

revoke all on function private.seed_finance_defaults(uuid) from public, anon, authenticated;
revoke all on function private.seed_finance_defaults_after_tenant() from public, anon, authenticated;
revoke all on function private.set_first_branch_finance_currency() from public, anon, authenticated;
revoke all on function private.sync_fiscal_year_from_academic_year() from public, anon, authenticated;
revoke all on function private.sync_fiscal_period_from_academic_term() from public, anon, authenticated;
revoke all on function private.post_journal_entry(uuid, uuid, date, uuid, text, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function private.reverse_journal_entry(uuid, uuid, date, text) from public, anon, authenticated;
revoke all on function private.guard_journal_entry_update() from public, anon, authenticated;
revoke all on function private.guard_journal_line_immutability() from public, anon, authenticated;
revoke all on function private.guard_fee_payment_immutability() from public, anon, authenticated;
revoke all on function private.guard_invoice_accounting_fields() from public, anon, authenticated;
revoke all on function private.post_issued_fee_invoice() from public, anon, authenticated;
revoke all on function private.reverse_voided_fee_invoice() from public, anon, authenticated;
revoke all on function public.record_invoice_payment_with_details(uuid, numeric, text, text, uuid) from public, anon;
revoke all on function public.record_invoice_payment(uuid, numeric) from public, anon;
grant execute on function public.record_invoice_payment_with_details(uuid, numeric, text, text, uuid)
  to authenticated, service_role;
grant execute on function public.record_invoice_payment(uuid, numeric)
  to authenticated, service_role;

do $$
declare
  config record;
begin
  for config in
    select *
    from (values
      ('finance_settings', 'finance', null),
      ('fiscal_years', 'finance', null),
      ('fiscal_periods', 'finance', null),
      ('accounts', 'finance', null),
      ('cost_centres', 'finance', 'branch_id'),
      ('finance_account_mappings', 'finance', null),
      ('journal_entries', 'finance', 'branch_id'),
      ('journal_lines', 'finance', null)
    ) as policies(table_name, module_name, branch_column)
  loop
    execute format('alter table public.%I enable row level security', config.table_name);
    execute format('drop policy if exists finance_read on public.%I', config.table_name);
    execute format(
      'create policy finance_read on public.%I for select to authenticated '
      'using (private.can_access_tenant(tenant_id, %L, %s))',
      config.table_name,
      config.module_name,
      case
        when config.branch_column is null then 'null::uuid'
        else format('%I', config.branch_column)
      end
    );
  end loop;
end;
$$;

drop policy if exists finance_read on public.finance_settings;
drop policy if exists finance_read on public.fiscal_years;
drop policy if exists finance_read on public.fiscal_periods;
drop policy if exists finance_read on public.accounts;
drop policy if exists finance_read on public.cost_centres;
drop policy if exists finance_read on public.finance_account_mappings;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'finance_settings',
    'fiscal_years',
    'fiscal_periods',
    'accounts',
    'finance_account_mappings'
  ]
  loop
    execute format(
      'create policy finance_read on public.%I for select to authenticated '
      'using (private.can_access_tenant(tenant_id, %L, null::uuid) '
      'or exists (select 1 from public.branches scoped_branch '
      'where scoped_branch.tenant_id = %I.tenant_id '
      'and private.can_access_tenant(%I.tenant_id, %L, scoped_branch.id)))',
      table_name,
      'finance',
      table_name,
      table_name,
      'finance'
    );
  end loop;
end;
$$;

create policy finance_read on public.cost_centres for select to authenticated
using (
  (
    branch_id is null
    and (
      private.can_access_tenant(tenant_id, 'finance', null::uuid)
      or exists (
        select 1
        from public.branches scoped_branch
        where scoped_branch.tenant_id = cost_centres.tenant_id
          and private.can_access_tenant(cost_centres.tenant_id, 'finance', scoped_branch.id)
      )
    )
  )
  or (
    branch_id is not null
    and private.can_access_tenant(tenant_id, 'finance', branch_id)
  )
);

drop policy if exists finance_read on public.journal_lines;
create policy finance_read on public.journal_lines for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'finance', null::uuid)
  or exists (
    select 1
    from public.journal_entries entry
    where entry.tenant_id = journal_lines.tenant_id
      and entry.id = journal_lines.entry_id
      and private.can_access_tenant(entry.tenant_id, 'finance', entry.branch_id)
  )
);

alter table public.fee_payments enable row level security;
drop policy if exists fee_payments_read on public.fee_payments;
create policy fee_payments_read
on public.fee_payments for select to authenticated
using (
  private.can_access_tenant(tenant_id, 'invoices', branch_id)
  or private.can_access_tenant(tenant_id, 'finance', branch_id)
);

revoke all on
  public.finance_settings,
  public.fiscal_years,
  public.fiscal_periods,
  public.accounts,
  public.cost_centres,
  public.finance_account_mappings,
  public.journal_counters,
  public.journal_entries,
  public.journal_lines,
  public.fee_payments
from public, anon, authenticated;

grant select on
  public.finance_settings,
  public.fiscal_years,
  public.fiscal_periods,
  public.accounts,
  public.cost_centres,
  public.finance_account_mappings,
  public.journal_entries,
  public.journal_lines,
  public.fee_payments
to authenticated;

grant all on
  public.finance_settings,
  public.fiscal_years,
  public.fiscal_periods,
  public.accounts,
  public.cost_centres,
  public.finance_account_mappings,
  public.journal_counters,
  public.journal_entries,
  public.journal_lines,
  public.fee_payments
to service_role;

notify pgrst, 'reload schema';
