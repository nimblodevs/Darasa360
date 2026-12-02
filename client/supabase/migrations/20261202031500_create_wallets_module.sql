-- Module 18: Finance - Guardian Wallets (WAL)

create table if not exists public.guardians (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  first_name text not null,
  last_name text not null,
  phone text not null default '',
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);

create unique index if not exists guardians_tenant_user_uidx
  on public.guardians (tenant_id, user_id)
  where user_id is not null;

create index if not exists guardians_tenant_name_idx
  on public.guardians (tenant_id, last_name, first_name);

create table if not exists public.guardian_students (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  guardian_id uuid not null,
  student_id uuid not null references public.students (id) on delete cascade,
  relationship text not null default 'GUARDIAN',
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, guardian_id)
    references public.guardians (tenant_id, id) on delete cascade,
  unique (tenant_id, guardian_id, student_id)
);

create index if not exists guardian_students_student_idx
  on public.guardian_students (tenant_id, student_id);

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  guardian_id uuid not null,
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  balance_cents bigint not null default 0 check (balance_cents >= 0),
  low_balance_threshold_cents bigint not null default 500000 check (low_balance_threshold_cents >= 0),
  last_transaction_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, guardian_id)
    references public.guardians (tenant_id, id) on delete cascade,
  unique (tenant_id, guardian_id),
  unique (tenant_id, id)
);

create index if not exists wallets_tenant_balance_idx
  on public.wallets (tenant_id, balance_cents desc);

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  wallet_id uuid not null,
  guardian_id uuid not null,
  type text not null check (type in ('CREDIT', 'DEBIT')),
  amount_cents bigint not null check (amount_cents > 0),
  balance_after_cents bigint not null check (balance_after_cents >= 0),
  description text not null check (length(trim(description)) between 1 and 200),
  reason_code text not null check (
    reason_code in ('CASH_TOPUP', 'BURSARY', 'INVOICE_SETTLEMENT', 'CORRECTION', 'OTHER')
  ),
  related_payment_id uuid references public.fee_payments (id) on delete set null,
  related_invoice_id uuid references public.invoices (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  idempotency_key text,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, wallet_id)
    references public.wallets (tenant_id, id) on delete restrict,
  foreign key (tenant_id, guardian_id)
    references public.guardians (tenant_id, id) on delete restrict
);

create index if not exists wallet_transactions_wallet_cursor_idx
  on public.wallet_transactions (tenant_id, wallet_id, created_at desc, id desc);

create index if not exists wallet_transactions_guardian_cursor_idx
  on public.wallet_transactions (tenant_id, guardian_id, created_at desc, id desc);

create table if not exists public.wallet_idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  operation text not null check (operation in ('SETTLE', 'CREDIT', 'DEBIT')),
  idempotency_key text not null,
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, actor_id, operation, idempotency_key)
);

drop trigger if exists guardians_set_updated_at on public.guardians;
create trigger guardians_set_updated_at
before update on public.guardians
for each row execute function public.set_updated_at();

drop trigger if exists wallets_set_updated_at on public.wallets;
create trigger wallets_set_updated_at
before update on public.wallets
for each row execute function public.set_updated_at();

create or replace function private.guard_wallet_transaction_immutability()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'Wallet ledger transactions are append-only and cannot be modified or deleted';
end;
$function$;

drop trigger if exists wallet_transactions_immutable on public.wallet_transactions;
create trigger wallet_transactions_immutable
before update or delete on public.wallet_transactions
for each row execute function private.guard_wallet_transaction_immutability();

create or replace function private.is_guardian_for(
  p_tenant_id uuid,
  p_guardian_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.guardians g
    where g.tenant_id = p_tenant_id
      and g.id = p_guardian_id
      and g.user_id = (select auth.uid())
  );
$function$;

create or replace function private.can_access_wallet_admin(
  p_tenant_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select (
    private.can_access_tenant(p_tenant_id, 'finance', null::uuid)
    or exists (
      select 1
      from public.branches b
      where b.tenant_id = p_tenant_id
        and private.can_access_tenant(p_tenant_id, 'finance', b.id)
    )
  );
$function$;

revoke all on function private.guard_wallet_transaction_immutability() from public, anon, authenticated;
revoke all on function private.is_guardian_for(uuid, uuid) from public, anon;
revoke all on function private.can_access_wallet_admin(uuid) from public, anon;
grant execute on function private.is_guardian_for(uuid, uuid) to authenticated, service_role;
grant execute on function private.can_access_wallet_admin(uuid) to authenticated, service_role;

/* ------------------------------------------------------------------ */
/* RLS                                                                 */
/* ------------------------------------------------------------------ */

alter table public.guardians enable row level security;
alter table public.guardian_students enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.wallet_idempotency_keys enable row level security;

drop policy if exists guardians_read on public.guardians;
create policy guardians_read on public.guardians
for select to authenticated
using (
  user_id = (select auth.uid())
  or private.can_access_wallet_admin(tenant_id)
);

drop policy if exists guardian_students_read on public.guardian_students;
create policy guardian_students_read on public.guardian_students
for select to authenticated
using (
  private.is_guardian_for(tenant_id, guardian_id)
  or private.can_access_wallet_admin(tenant_id)
);

drop policy if exists wallets_read on public.wallets;
create policy wallets_read on public.wallets
for select to authenticated
using (
  private.is_guardian_for(tenant_id, guardian_id)
  or private.can_access_wallet_admin(tenant_id)
);

drop policy if exists wallet_transactions_read on public.wallet_transactions;
create policy wallet_transactions_read on public.wallet_transactions
for select to authenticated
using (
  private.is_guardian_for(tenant_id, guardian_id)
  or private.can_access_wallet_admin(tenant_id)
);

revoke all on
  public.guardians,
  public.guardian_students,
  public.wallets,
  public.wallet_transactions,
  public.wallet_idempotency_keys
from public, anon, authenticated;

grant select on
  public.guardians,
  public.guardian_students,
  public.wallets,
  public.wallet_transactions
to authenticated;

grant all on
  public.guardians,
  public.guardian_students,
  public.wallets,
  public.wallet_transactions,
  public.wallet_idempotency_keys
to service_role;

/* ------------------------------------------------------------------ */
/* RPCs                                                                */
/* ------------------------------------------------------------------ */

create or replace function public.get_my_wallet_overview()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_guardian public.guardians%rowtype;
  v_wallet public.wallets%rowtype;
  v_transactions jsonb;
begin
  if v_user_id is null or v_tenant_id is null then
    raise exception 'WAL_FORBIDDEN: Authentication required';
  end if;

  select * into v_guardian
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.user_id = v_user_id
  limit 1;

  if not found then
    return null;
  end if;

  select * into v_wallet
  from public.wallets w
  where w.tenant_id = v_tenant_id
    and w.guardian_id = v_guardian.id
  limit 1;

  if not found then
    raise exception 'WAL_NOT_FOUND: Wallet not found for guardian';
  end if;

  select coalesce(jsonb_agg(row_to_json(tx)), '[]'::jsonb)
  into v_transactions
  from (
    select
      t.id,
      t.tenant_id,
      t.wallet_id,
      t.guardian_id,
      t.type,
      t.amount_cents,
      t.balance_after_cents,
      t.description,
      t.reason_code,
      t.related_payment_id,
      t.related_invoice_id,
      t.actor_id,
      t.created_at
    from public.wallet_transactions t
    where t.tenant_id = v_tenant_id
      and t.wallet_id = v_wallet.id
    order by t.created_at desc, t.id desc
    limit 10
  ) tx;

  return jsonb_build_object(
    'wallet', row_to_json(v_wallet)::jsonb,
    'guardian', row_to_json(v_guardian)::jsonb,
    'recent_transactions', v_transactions
  );
end;
$function$;

create or replace function public.list_my_wallet_transactions(
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 25,
  p_type text default null,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_wallet_id uuid;
  v_safe_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_rows jsonb;
begin
  if v_user_id is null or v_tenant_id is null then
    raise exception 'WAL_FORBIDDEN: Authentication required';
  end if;

  select w.id into v_wallet_id
  from public.wallets w
  join public.guardians g
    on g.tenant_id = w.tenant_id
   and g.id = w.guardian_id
  where w.tenant_id = v_tenant_id
    and g.user_id = v_user_id
  limit 1;

  if not found then
    raise exception 'WAL_NOT_FOUND: Wallet not found';
  end if;

  select coalesce(jsonb_agg(row_to_json(tx)), '[]'::jsonb)
  into v_rows
  from (
    select
      t.id,
      t.tenant_id,
      t.wallet_id,
      t.guardian_id,
      t.type,
      t.amount_cents,
      t.balance_after_cents,
      t.description,
      t.reason_code,
      t.related_payment_id,
      t.related_invoice_id,
      t.actor_id,
      t.created_at
    from public.wallet_transactions t
    where t.tenant_id = v_tenant_id
      and t.wallet_id = v_wallet_id
      and (p_type is null or t.type = p_type)
      and (p_from is null or t.created_at >= p_from)
      and (p_to is null or t.created_at <= p_to)
      and (
        p_cursor_created_at is null
        or t.created_at < p_cursor_created_at
        or (t.created_at = p_cursor_created_at and t.id < p_cursor_id)
      )
    order by t.created_at desc, t.id desc
    limit v_safe_limit + 1
  ) tx;

  return v_rows;
end;
$function$;

create or replace function public.get_settleable_invoices_for_wallet()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_guardian_id uuid;
  v_rows jsonb;
begin
  if v_user_id is null or v_tenant_id is null then
    raise exception 'WAL_FORBIDDEN: Authentication required';
  end if;

  select g.id into v_guardian_id
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.user_id = v_user_id
  limit 1;

  if not found then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(row_to_json(inv)), '[]'::jsonb)
  into v_rows
  from (
    select
      i.id,
      i.invoice_number,
      i.student_id,
      s.first_name || ' ' || s.last_name as student_name,
      s.admission_number,
      i.currency,
      round(i.total_amount * 100)::bigint as total_cents,
      round(i.paid_amount * 100)::bigint as paid_cents,
      round((i.total_amount - i.paid_amount) * 100)::bigint as outstanding_cents,
      i.due_date,
      i.status
    from public.invoices i
    join public.students s
      on s.tenant_id = i.tenant_id
     and s.id = i.student_id
    join public.guardian_students gs
      on gs.tenant_id = s.tenant_id
     and gs.student_id = s.id
    where i.tenant_id = v_tenant_id
      and gs.guardian_id = v_guardian_id
      and i.status in ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE')
      and i.total_amount > i.paid_amount
    order by s.last_name asc, s.first_name asc, i.due_date asc
  ) inv;

  return v_rows;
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
    select
      alloc.invoice_id,
      alloc.amount_cents
    from jsonb_to_recordset(p_allocations) as alloc(
      invoice_id uuid,
      amount_cents bigint
    )
  loop
    if v_item.invoice_id is null or v_item.amount_cents is null or v_item.amount_cents <= 0 then
      raise exception 'WAL_INVALID_AMOUNT: Allocation amount must be greater than zero';
    end if;
    v_total_cents := v_total_cents + v_item.amount_cents;
  end loop;

  if v_total_cents > v_wallet.balance_cents then
    raise exception 'WAL_INSUFFICIENT_BALANCE: Selected allocations exceed wallet balance';
  end if;

  v_new_balance := v_wallet.balance_cents;

  for v_item in
    select
      alloc.invoice_id,
      alloc.amount_cents
    from jsonb_to_recordset(p_allocations) as alloc(
      invoice_id uuid,
      amount_cents bigint
    )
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
      tenant_id,
      wallet_id,
      guardian_id,
      type,
      amount_cents,
      balance_after_cents,
      description,
      reason_code,
      related_invoice_id,
      actor_id,
      idempotency_key
    )
    values (
      v_tenant_id,
      v_wallet.id,
      v_guardian_id,
      'DEBIT',
      v_item.amount_cents,
      v_new_balance,
      'Invoice settlement ' || v_invoice.invoice_number,
      'INVOICE_SETTLEMENT',
      v_invoice.id,
      v_user_id,
      p_idempotency_key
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

create or replace function public.list_admin_wallets(
  p_search text default null,
  p_min_balance_cents bigint default null,
  p_max_balance_cents bigint default null,
  p_low_balance_only boolean default false,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_safe_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_safe_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total_count bigint;
  v_items jsonb;
begin
  if v_tenant_id is null or not private.can_access_wallet_admin(v_tenant_id) then
    raise exception 'WAL_FORBIDDEN: Wallet administration requires Finance permission';
  end if;

  select count(*)
  into v_total_count
  from public.wallets w
  join public.guardians g
    on g.tenant_id = w.tenant_id
   and g.id = w.guardian_id
  where w.tenant_id = v_tenant_id
    and (
      v_search is null
      or (g.first_name || ' ' || g.last_name) ilike '%' || v_search || '%'
      or g.phone ilike '%' || v_search || '%'
      or g.email ilike '%' || v_search || '%'
    )
    and (p_min_balance_cents is null or w.balance_cents >= p_min_balance_cents)
    and (p_max_balance_cents is null or w.balance_cents <= p_max_balance_cents)
    and (
      not coalesce(p_low_balance_only, false)
      or (w.balance_cents > 0 and w.balance_cents < w.low_balance_threshold_cents)
    );

  select coalesce(jsonb_agg(row_to_json(item)), '[]'::jsonb)
  into v_items
  from (
    select
      w.id as wallet_id,
      g.id as guardian_id,
      g.first_name || ' ' || g.last_name as guardian_name,
      g.phone,
      g.email,
      (
        select count(*)::integer
        from public.guardian_students gs
        where gs.tenant_id = w.tenant_id
          and gs.guardian_id = g.id
      ) as children_count,
      w.balance_cents,
      w.currency,
      w.low_balance_threshold_cents,
      (w.balance_cents > 0 and w.balance_cents < w.low_balance_threshold_cents) as is_low_balance,
      w.last_transaction_at,
      w.updated_at
    from public.wallets w
    join public.guardians g
      on g.tenant_id = w.tenant_id
     and g.id = w.guardian_id
    where w.tenant_id = v_tenant_id
      and (
        v_search is null
        or (g.first_name || ' ' || g.last_name) ilike '%' || v_search || '%'
        or g.phone ilike '%' || v_search || '%'
        or g.email ilike '%' || v_search || '%'
      )
      and (p_min_balance_cents is null or w.balance_cents >= p_min_balance_cents)
      and (p_max_balance_cents is null or w.balance_cents <= p_max_balance_cents)
      and (
        not coalesce(p_low_balance_only, false)
        or (w.balance_cents > 0 and w.balance_cents < w.low_balance_threshold_cents)
      )
    order by w.balance_cents desc, g.last_name asc, g.first_name asc
    limit v_safe_limit
    offset v_safe_offset
  ) item;

  return jsonb_build_object(
    'items', v_items,
    'total_count', v_total_count
  );
end;
$function$;

create or replace function public.get_admin_wallet_detail(
  p_parent_id uuid,
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 25
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_guardian public.guardians%rowtype;
  v_wallet public.wallets%rowtype;
  v_children jsonb;
  v_transactions jsonb;
  v_safe_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
begin
  if v_tenant_id is null or not private.can_access_wallet_admin(v_tenant_id) then
    raise exception 'WAL_FORBIDDEN: Wallet detail requires Finance permission';
  end if;

  select * into v_guardian
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.id = p_parent_id
  limit 1;

  if not found then
    raise exception 'WAL_NOT_FOUND: Guardian wallet not found';
  end if;

  select * into v_wallet
  from public.wallets w
  where w.tenant_id = v_tenant_id
    and w.guardian_id = v_guardian.id
  limit 1;

  if not found then
    raise exception 'WAL_NOT_FOUND: Wallet not found';
  end if;

  select coalesce(jsonb_agg(row_to_json(ch)), '[]'::jsonb)
  into v_children
  from (
    select
      s.id,
      s.admission_number,
      s.first_name,
      s.last_name,
      s.status,
      gs.relationship
    from public.guardian_students gs
    join public.students s
      on s.tenant_id = gs.tenant_id
     and s.id = gs.student_id
    where gs.tenant_id = v_tenant_id
      and gs.guardian_id = v_guardian.id
    order by s.last_name asc, s.first_name asc
  ) ch;

  select coalesce(jsonb_agg(row_to_json(tx)), '[]'::jsonb)
  into v_transactions
  from (
    select
      t.id,
      t.tenant_id,
      t.wallet_id,
      t.guardian_id,
      t.type,
      t.amount_cents,
      t.balance_after_cents,
      t.description,
      t.reason_code,
      t.related_payment_id,
      t.related_invoice_id,
      t.actor_id,
      t.created_at
    from public.wallet_transactions t
    where t.tenant_id = v_tenant_id
      and t.wallet_id = v_wallet.id
      and (
        p_cursor_created_at is null
        or t.created_at < p_cursor_created_at
        or (t.created_at = p_cursor_created_at and t.id < p_cursor_id)
      )
    order by t.created_at desc, t.id desc
    limit v_safe_limit + 1
  ) tx;

  return jsonb_build_object(
    'guardian', row_to_json(v_guardian)::jsonb,
    'wallet', row_to_json(v_wallet)::jsonb,
    'children', v_children,
    'transactions', v_transactions
  );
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
    tenant_id,
    wallet_id,
    guardian_id,
    type,
    amount_cents,
    balance_after_cents,
    description,
    reason_code,
    related_payment_id,
    actor_id,
    idempotency_key
  )
  values (
    v_tenant_id,
    v_wallet.id,
    v_wallet.guardian_id,
    p_type,
    p_amount_cents,
    v_new_balance,
    v_description,
    p_reason_code,
    p_related_payment_id,
    v_user_id,
    p_idempotency_key
  )
  returning * into v_tx;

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

create or replace function public.reconcile_wallets()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_rows jsonb;
begin
  if not private.is_platform_admin() then
    raise exception 'WAL_FORBIDDEN: Reconciliation is restricted to platform administrators';
  end if;

  select coalesce(jsonb_agg(row_to_json(drift)), '[]'::jsonb)
  into v_rows
  from (
    select
      w.id as wallet_id,
      w.guardian_id,
      g.first_name || ' ' || g.last_name as guardian_name,
      w.currency,
      w.balance_cents,
      coalesce(sum(case when t.type = 'CREDIT' then t.amount_cents else -t.amount_cents end), 0)::bigint as ledger_balance_cents,
      (w.balance_cents - coalesce(sum(case when t.type = 'CREDIT' then t.amount_cents else -t.amount_cents end), 0))::bigint as delta_cents
    from public.wallets w
    join public.guardians g
      on g.tenant_id = w.tenant_id
     and g.id = w.guardian_id
    left join public.wallet_transactions t
      on t.tenant_id = w.tenant_id
     and t.wallet_id = w.id
    where v_tenant_id is null or w.tenant_id = v_tenant_id
    group by w.id, w.guardian_id, g.first_name, g.last_name, w.currency, w.balance_cents
    having w.balance_cents <> coalesce(sum(case when t.type = 'CREDIT' then t.amount_cents else -t.amount_cents end), 0)
    order by abs(w.balance_cents - coalesce(sum(case when t.type = 'CREDIT' then t.amount_cents else -t.amount_cents end), 0)) desc
  ) drift;

  return jsonb_build_object(
    'checked_at', now(),
    'drifts', v_rows
  );
end;
$function$;

revoke all on function public.get_my_wallet_overview() from public, anon;
revoke all on function public.list_my_wallet_transactions(timestamptz, uuid, integer, text, timestamptz, timestamptz) from public, anon;
revoke all on function public.get_settleable_invoices_for_wallet() from public, anon;
revoke all on function public.settle_invoices_from_wallet(jsonb, text) from public, anon;
revoke all on function public.list_admin_wallets(text, bigint, bigint, boolean, integer, integer) from public, anon;
revoke all on function public.get_admin_wallet_detail(uuid, timestamptz, uuid, integer) from public, anon;
revoke all on function public.admin_adjust_wallet(uuid, text, bigint, text, text, uuid, text) from public, anon;
revoke all on function public.reconcile_wallets() from public, anon;

grant execute on function public.get_my_wallet_overview() to authenticated, service_role;
grant execute on function public.list_my_wallet_transactions(timestamptz, uuid, integer, text, timestamptz, timestamptz) to authenticated, service_role;
grant execute on function public.get_settleable_invoices_for_wallet() to authenticated, service_role;
grant execute on function public.settle_invoices_from_wallet(jsonb, text) to authenticated, service_role;
grant execute on function public.list_admin_wallets(text, bigint, bigint, boolean, integer, integer) to authenticated, service_role;
grant execute on function public.get_admin_wallet_detail(uuid, timestamptz, uuid, integer) to authenticated, service_role;
grant execute on function public.admin_adjust_wallet(uuid, text, bigint, text, text, uuid, text) to authenticated, service_role;
grant execute on function public.reconcile_wallets() to authenticated, service_role;

grant usage on schema public to authenticated, service_role;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';
