-- Module 5: Parents & Guardians (PAR)
-- Extends Module 18 guardians / guardian_students with parent profile metadata,
-- authoritative per-link visibility flags, single-holder partial unique indexes,
-- append-only revocation, immutable relationship enforcement, RLS, and PAR RPCs.

/* ------------------------------------------------------------------ */
/* 1. Enum & Parent Profile Metadata                                  */
/* ------------------------------------------------------------------ */

do $$
begin
  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'relationship_type'
  ) then
    create type public.relationship_type as enum (
      'FATHER',
      'MOTHER',
      'GUARDIAN',
      'OTHER',
      'SIBLING',
      'SPONSOR',
      'GRANDPARENT'
    );
  end if;
end;
$$;

alter table public.guardians
  add column if not exists occupation text,
  add column if not exists employer text,
  add column if not exists address text;

/* ------------------------------------------------------------------ */
/* 2. Student-Parent Link Columns, Constraints & Partial Unique Index */
/* ------------------------------------------------------------------ */

-- Normalize legacy 'PARENT' strings before casting/constraining to relationship_type
update public.guardian_students
set relationship = 'GUARDIAN'
where upper(trim(relationship)) not in (
  'FATHER', 'MOTHER', 'GUARDIAN', 'OTHER', 'SIBLING', 'SPONSOR', 'GRANDPARENT'
);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'guardian_students'
      and column_name = 'relationship'
      and udt_name <> 'relationship_type'
  ) then
    alter table public.guardian_students
      alter column relationship drop default;

    alter table public.guardian_students
      alter column relationship type public.relationship_type
      using (upper(trim(relationship))::public.relationship_type);

    alter table public.guardian_students
      alter column relationship set default 'GUARDIAN'::public.relationship_type;
  end if;
end;
$$;

alter table public.guardian_students
  add column if not exists is_primary_communication boolean not null default false,
  add column if not exists is_primary_fee_payer boolean not null default false,
  add column if not exists can_view_grades boolean not null default true,
  add column if not exists can_view_attendance boolean not null default true,
  add column if not exists can_view_finance boolean not null default true,
  add column if not exists can_view_behavior boolean not null default true,
  add column if not exists is_financial_guardian boolean not null default false,
  add column if not exists access_revoked_at timestamptz,
  add column if not exists revoked_reason text;

-- Backfill existing primary rows safely so at most one active fee payer / primary comm exists per student
with ranked_primary as (
  select
    gs.id,
    row_number() over (partition by gs.tenant_id, gs.student_id order by gs.created_at asc, gs.id asc) as rn
  from public.guardian_students gs
  where gs.is_primary = true
    and gs.access_revoked_at is null
)
update public.guardian_students gs
set is_primary_fee_payer = true,
    is_primary_communication = true,
    is_financial_guardian = true
from ranked_primary rp
where gs.id = rp.id
  and rp.rn = 1
  and not exists (
    select 1
    from public.guardian_students existing_fp
    where existing_fp.tenant_id = gs.tenant_id
      and existing_fp.student_id = gs.student_id
      and existing_fp.is_primary_fee_payer = true
      and existing_fp.access_revoked_at is null
  )
  and not exists (
    select 1
    from public.guardian_students existing_cm
    where existing_cm.tenant_id = gs.tenant_id
      and existing_cm.student_id = gs.student_id
      and existing_cm.is_primary_communication = true
      and existing_cm.access_revoked_at is null
  );

-- Replace unconditional (tenant_id, guardian_id, student_id) unique constraint with active-only partial index
-- so revoked links stay immutable for audit history and re-linking inserts a fresh row (Invariant I7).
alter table public.guardian_students
  drop constraint if exists guardian_students_tenant_id_guardian_id_student_id_key;

create unique index if not exists student_parents_active_link_uidx
  on public.guardian_students (tenant_id, guardian_id, student_id)
  where access_revoked_at is null;

-- Partial unique indexes (Invariants I2 & I3).
-- Note: AND access_revoked_at IS NULL is required so revoked primary links can coexist with a new active holder.
create unique index if not exists student_parents_one_fee_payer
  on public.guardian_students (tenant_id, student_id)
  where is_primary_fee_payer and access_revoked_at is null;

create unique index if not exists student_parents_one_primary_comm
  on public.guardian_students (tenant_id, student_id)
  where is_primary_communication and access_revoked_at is null;

create index if not exists student_parents_student_active_idx
  on public.guardian_students (tenant_id, student_id, access_revoked_at);

create index if not exists student_parents_guardian_idx
  on public.guardian_students (tenant_id, guardian_id);

-- Check constraint (§6.3): a revoked link cannot hold active primary flags
alter table public.guardian_students
  drop constraint if exists student_parents_revoked_flags_chk;

alter table public.guardian_students
  add constraint student_parents_revoked_flags_chk
  check (
    access_revoked_at is null
    or (is_primary_fee_payer = false and is_primary_communication = false)
  );

/* ------------------------------------------------------------------ */
/* 3. Triggers: Append-only Revocation (I7) & Immutable Relationship  */
/* ------------------------------------------------------------------ */

create or replace function private.student_parents_guard_immutability()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if old.access_revoked_at is not null and new.access_revoked_at is null then
    raise exception 'PAR_LINK_REVOKED: access_revoked_at cannot be unset';
  end if;

  if old.relationship is distinct from new.relationship then
    raise exception 'PAR_FORBIDDEN: relationship type is immutable after creation';
  end if;

  return new;
end;
$function$;

revoke all on function private.student_parents_guard_immutability() from public, anon, authenticated;

drop trigger if exists student_parents_no_unrevoke on public.guardian_students;
create trigger student_parents_no_unrevoke
before update on public.guardian_students
for each row execute function private.student_parents_guard_immutability();

/* ------------------------------------------------------------------ */
/* 4. RLS & Helper Functions                                          */
/* ------------------------------------------------------------------ */

create or replace function private.can_read_parents(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select (
    private.is_tenant_admin(p_tenant_id)
    or private.can_access_tenant(p_tenant_id, 'students', null::uuid)
    or private.can_access_tenant(p_tenant_id, 'finance', null::uuid)
    or private.can_access_tenant(p_tenant_id, 'invoices', null::uuid)
    or exists (
      select 1
      from public.branches b
      where b.tenant_id = p_tenant_id
        and (
          private.can_access_tenant(p_tenant_id, 'students', b.id)
          or private.can_access_tenant(p_tenant_id, 'finance', b.id)
          or private.can_access_tenant(p_tenant_id, 'invoices', b.id)
        )
    )
  );
$function$;

create or replace function private.can_manage_parents(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select (
    private.is_tenant_admin(p_tenant_id)
    or private.can_access_tenant(p_tenant_id, 'students', null::uuid)
    or private.can_access_tenant(p_tenant_id, 'finance', null::uuid)
    or exists (
      select 1
      from public.branches b
      where b.tenant_id = p_tenant_id
        and (
          private.can_access_tenant(p_tenant_id, 'students', b.id)
          or private.can_access_tenant(p_tenant_id, 'finance', b.id)
        )
    )
  );
$function$;

revoke all on function private.can_read_parents(uuid) from public, anon;
revoke all on function private.can_manage_parents(uuid) from public, anon;
grant execute on function private.can_read_parents(uuid) to authenticated, service_role;
grant execute on function private.can_manage_parents(uuid) to authenticated, service_role;

drop policy if exists guardians_read on public.guardians;
create policy guardians_read on public.guardians
for select to authenticated
using (
  user_id = (select auth.uid())
  or private.can_read_parents(tenant_id)
);

drop policy if exists guardian_students_read on public.guardian_students;
create policy guardian_students_read on public.guardian_students
for select to authenticated
using (
  (private.is_guardian_for(tenant_id, guardian_id) and access_revoked_at is null)
  or private.can_read_parents(tenant_id)
);

/* ------------------------------------------------------------------ */
/* 5. Wallet Integration Update: Enforce active + is_financial_guardian*/
/* ------------------------------------------------------------------ */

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
      greatest(0, round((i.total_amount - i.paid_amount) * 100)::bigint) as outstanding_cents,
      i.due_date,
      i.status
    from public.invoices i
    join public.students s
      on s.tenant_id = i.tenant_id
     and s.id = i.student_id
    join public.guardian_students gs
      on gs.tenant_id = i.tenant_id
     and gs.student_id = i.student_id
     and gs.guardian_id = v_guardian_id
     and gs.access_revoked_at is null
     and gs.can_view_finance = true
     and gs.is_financial_guardian = true
    where i.tenant_id = v_tenant_id
      and i.status in ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE')
      and i.total_amount > i.paid_amount
    order by i.due_date asc, i.created_at asc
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
        and gs.access_revoked_at is null
        and gs.is_financial_guardian = true
    ) then
      raise exception 'WAL_FORBIDDEN: Guardian is not authorized to settle invoices for this student';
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
      tenant_id, wallet_id, guardian_id, type, amount_cents, balance_after_cents,
      description, reason_code, related_invoice_id, actor_id, idempotency_key
    )
    values (
      v_tenant_id, v_wallet.id, v_guardian_id, 'DEBIT', v_item.amount_cents, v_new_balance,
      'Invoice settlement ' || v_invoice.invoice_number, 'INVOICE_SETTLEMENT',
      v_invoice.id, v_user_id, p_idempotency_key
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
    v_tenant_id, v_user_id, 'WALLET_SETTLE', 'Wallet', v_wallet.id::text,
    jsonb_build_object(
      'total_cents', v_total_cents,
      'balance_after_cents', v_new_balance,
      'allocations', p_allocations
    )
  );

  return v_response;
end;
$function$;

/* ------------------------------------------------------------------ */
/* 6. Module 5 PAR Service-Layer RPCs                                 */
/* ------------------------------------------------------------------ */

create or replace function public.get_primary_fee_payer(p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_row record;
begin
  if v_tenant_id is null or not private.can_read_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to read guardians';
  end if;

  select gs.guardian_id as parent_id, g.user_id, g.first_name, g.last_name
  into v_row
  from public.guardian_students gs
  join public.guardians g
    on g.tenant_id = gs.tenant_id
   and g.id = gs.guardian_id
  where gs.tenant_id = v_tenant_id
    and gs.student_id = p_student_id
    and gs.is_primary_fee_payer = true
    and gs.access_revoked_at is null
  limit 1;

  if not found then
    raise exception 'PAR_NO_PRIMARY_FEE_PAYER: This student has no primary fee payer';
  end if;

  return row_to_json(v_row)::jsonb;
end;
$function$;

create or replace function public.list_guardians_for_student(p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_student jsonb;
  v_links jsonb;
  v_has_fee_payer boolean := false;
  v_has_primary_comm boolean := false;
begin
  if v_tenant_id is null or not private.can_read_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to manage guardians';
  end if;

  select row_to_json(s)::jsonb
  into v_student
  from (
    select id, tenant_id, branch_id, admission_number, first_name, last_name, status
    from public.students
    where tenant_id = v_tenant_id
      and id = p_student_id
  ) s;

  if v_student is null then
    raise exception 'PAR_FORBIDDEN: Student not found in current school';
  end if;

  select
    coalesce(bool_or(gs.is_primary_fee_payer and gs.access_revoked_at is null), false),
    coalesce(bool_or(gs.is_primary_communication and gs.access_revoked_at is null), false)
  into v_has_fee_payer, v_has_primary_comm
  from public.guardian_students gs
  where gs.tenant_id = v_tenant_id
    and gs.student_id = p_student_id;

  select coalesce(jsonb_agg(item), '[]'::jsonb)
  into v_links
  from (
    select
      gs.id,
      gs.tenant_id,
      gs.student_id,
      gs.guardian_id,
      gs.relationship::text as relationship,
      gs.is_primary_communication,
      gs.is_primary_fee_payer,
      gs.can_view_grades,
      gs.can_view_attendance,
      gs.can_view_finance,
      gs.can_view_behavior,
      gs.is_financial_guardian,
      gs.access_revoked_at,
      gs.revoked_reason,
      gs.created_at,
      row_to_json(g)::jsonb as guardian
    from public.guardian_students gs
    join public.guardians g
      on g.tenant_id = gs.tenant_id
     and g.id = gs.guardian_id
    where gs.tenant_id = v_tenant_id
      and gs.student_id = p_student_id
    order by (gs.access_revoked_at is not null) asc,
             gs.is_primary_fee_payer desc,
             gs.is_primary_communication desc,
             gs.created_at asc
  ) item;

  return jsonb_build_object(
    'student', v_student,
    'links', v_links,
    'has_primary_fee_payer', v_has_fee_payer,
    'has_primary_communication', v_has_primary_comm
  );
end;
$function$;

create or replace function public.list_admin_parents(
  p_search text default null,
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
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_search text := lower(nullif(trim(coalesce(p_search, '')), ''));
  v_items jsonb;
  v_total bigint;
begin
  if v_tenant_id is null or not private.can_read_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to view parents';
  end if;

  select count(*)
  into v_total
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and (
      v_search is null
      or lower(g.first_name || ' ' || g.last_name || ' ' || g.phone || ' ' || g.email) like '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(row_to_json(row_item)), '[]'::jsonb)
  into v_items
  from (
    select
      g.id,
      g.tenant_id,
      g.user_id,
      g.first_name,
      g.last_name,
      g.phone,
      g.email,
      g.occupation,
      g.employer,
      g.address,
      g.created_at,
      g.updated_at,
      coalesce((
        select count(*)
        from public.guardian_students gs
        where gs.tenant_id = g.tenant_id
          and gs.guardian_id = g.id
          and gs.access_revoked_at is null
      ), 0)::integer as active_children_count,
      coalesce((
        select count(*)
        from public.guardian_students gs
        where gs.tenant_id = g.tenant_id
          and gs.guardian_id = g.id
          and gs.access_revoked_at is null
          and gs.is_primary_fee_payer = true
      ), 0)::integer as fee_payer_count,
      coalesce((
        select w.balance_cents
        from public.wallets w
        where w.tenant_id = g.tenant_id
          and w.guardian_id = g.id
        limit 1
      ), 0)::bigint as wallet_balance_cents,
      coalesce((
        select w.currency
        from public.wallets w
        where w.tenant_id = g.tenant_id
          and w.guardian_id = g.id
        limit 1
      ), 'KES') as wallet_currency
    from public.guardians g
    where g.tenant_id = v_tenant_id
      and (
        v_search is null
        or lower(g.first_name || ' ' || g.last_name || ' ' || g.phone || ' ' || g.email) like '%' || v_search || '%'
      )
    order by g.last_name asc, g.first_name asc
    limit v_limit
    offset v_offset
  ) row_item;

  return jsonb_build_object(
    'items', v_items,
    'total_count', coalesce(v_total, 0)
  );
end;
$function$;

create or replace function public.get_admin_parent_detail(p_parent_id uuid)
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
begin
  if v_tenant_id is null or not private.can_read_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to view parent details';
  end if;

  select * into v_guardian
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.id = p_parent_id;

  if not found then
    raise exception 'PAR_FORBIDDEN: Guardian not found';
  end if;

  select * into v_wallet
  from public.wallets w
  where w.tenant_id = v_tenant_id
    and w.guardian_id = p_parent_id;

  select coalesce(jsonb_agg(item), '[]'::jsonb)
  into v_children
  from (
    select
      gs.id,
      gs.tenant_id,
      gs.student_id,
      gs.guardian_id,
      gs.relationship::text as relationship,
      gs.is_primary_communication,
      gs.is_primary_fee_payer,
      gs.can_view_grades,
      gs.can_view_attendance,
      gs.can_view_finance,
      gs.can_view_behavior,
      gs.is_financial_guardian,
      gs.access_revoked_at,
      gs.revoked_reason,
      gs.created_at,
      row_to_json(st)::jsonb as student
    from public.guardian_students gs
    join (
      select id, tenant_id, branch_id, admission_number, first_name, last_name, status
      from public.students
      where tenant_id = v_tenant_id
    ) st on st.id = gs.student_id
    where gs.tenant_id = v_tenant_id
      and gs.guardian_id = p_parent_id
    order by (gs.access_revoked_at is not null) asc, gs.created_at desc
  ) item;

  return jsonb_build_object(
    'guardian', row_to_json(v_guardian)::jsonb,
    'wallet', case when v_wallet.id is not null then row_to_json(v_wallet)::jsonb else null end,
    'children', v_children
  );
end;
$function$;

create or replace function public.create_guardian_profile(
  p_first_name text,
  p_last_name text,
  p_phone text default '',
  p_email text default '',
  p_occupation text default null,
  p_employer text default null,
  p_address text default null,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_actor_id uuid := (select auth.uid());
  v_guardian public.guardians%rowtype;
  v_currency text;
begin
  if v_tenant_id is null or not private.can_manage_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to create parent profiles';
  end if;

  if length(trim(coalesce(p_first_name, ''))) = 0 or length(trim(coalesce(p_last_name, ''))) = 0 then
    raise exception 'PAR_FORBIDDEN: First and last name are required';
  end if;

  insert into public.guardians (
    tenant_id, user_id, first_name, last_name, phone, email, occupation, employer, address
  )
  values (
    v_tenant_id,
    p_user_id,
    trim(p_first_name),
    trim(p_last_name),
    trim(coalesce(p_phone, '')),
    trim(coalesce(p_email, '')),
    nullif(trim(coalesce(p_occupation, '')), ''),
    nullif(trim(coalesce(p_employer, '')), ''),
    nullif(trim(coalesce(p_address, '')), '')
  )
  returning * into v_guardian;

  select coalesce((
    select b.currency from public.branches b
    where b.tenant_id = v_tenant_id
    order by b.created_at asc
    limit 1
  ), 'KES') into v_currency;

  insert into public.wallets (tenant_id, guardian_id, currency, balance_cents)
  values (v_tenant_id, v_guardian.id, v_currency, 0)
  on conflict (tenant_id, guardian_id) do nothing;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_tenant_id, v_actor_id, 'PARENT_CREATED', 'ParentProfile', v_guardian.id::text,
    jsonb_build_object(
      'first_name', v_guardian.first_name,
      'last_name', v_guardian.last_name,
      'email', v_guardian.email,
      'phone', v_guardian.phone
    )
  );

  return row_to_json(v_guardian)::jsonb;
end;
$function$;

create or replace function public.update_guardian_profile(
  p_parent_id uuid,
  p_first_name text default null,
  p_last_name text default null,
  p_phone text default null,
  p_email text default null,
  p_occupation text default null,
  p_employer text default null,
  p_address text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_actor_id uuid := (select auth.uid());
  v_existing public.guardians%rowtype;
  v_updated public.guardians%rowtype;
  v_is_self boolean := false;
begin
  if v_tenant_id is null or v_actor_id is null then
    raise exception 'PAR_FORBIDDEN: Authentication required';
  end if;

  select * into v_existing
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.id = p_parent_id;

  if not found then
    raise exception 'PAR_FORBIDDEN: Guardian profile not found';
  end if;

  v_is_self := v_existing.user_id = v_actor_id;

  if not v_is_self and not private.can_manage_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to update this guardian profile';
  end if;

  update public.guardians
  set first_name = case when v_is_self and not private.can_manage_parents(v_tenant_id) then first_name else coalesce(nullif(trim(p_first_name), ''), first_name) end,
      last_name = case when v_is_self and not private.can_manage_parents(v_tenant_id) then last_name else coalesce(nullif(trim(p_last_name), ''), last_name) end,
      phone = coalesce(trim(p_phone), phone),
      email = coalesce(trim(p_email), email),
      occupation = case when p_occupation is null then occupation else nullif(trim(p_occupation), '') end,
      employer = case when p_employer is null then employer else nullif(trim(p_employer), '') end,
      address = case when p_address is null then address else nullif(trim(p_address), '') end,
      updated_at = now()
  where id = p_parent_id
    and tenant_id = v_tenant_id
  returning * into v_updated;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, old_values, new_values
  )
  values (
    v_tenant_id, v_actor_id, 'PARENT_UPDATED', 'ParentProfile', v_updated.id::text,
    jsonb_build_object('occupation', v_existing.occupation, 'employer', v_existing.employer, 'address', v_existing.address),
    jsonb_build_object('occupation', v_updated.occupation, 'employer', v_updated.employer, 'address', v_updated.address)
  );

  return row_to_json(v_updated)::jsonb;
end;
$function$;

create or replace function public.link_guardian(
  p_student_id uuid,
  p_parent_id uuid,
  p_relationship text default 'GUARDIAN',
  p_is_primary_fee_payer boolean default false,
  p_is_primary_communication boolean default false,
  p_can_view_grades boolean default true,
  p_can_view_attendance boolean default true,
  p_can_view_finance boolean default true,
  p_can_view_behavior boolean default true,
  p_is_financial_guardian boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_actor_id uuid := (select auth.uid());
  v_existing public.guardian_students%rowtype;
  v_inserted public.guardian_students%rowtype;
  v_rel public.relationship_type;
begin
  if v_tenant_id is null or not private.can_manage_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to link guardians';
  end if;

  if not exists (
    select 1 from public.students s where s.tenant_id = v_tenant_id and s.id = p_student_id
  ) then
    raise exception 'PAR_FORBIDDEN: Student does not belong to current school';
  end if;

  if not exists (
    select 1 from public.guardians g where g.tenant_id = v_tenant_id and g.id = p_parent_id
  ) then
    raise exception 'PAR_FORBIDDEN: Guardian does not belong to current school';
  end if;

  v_rel := upper(trim(coalesce(p_relationship, 'GUARDIAN')))::public.relationship_type;

  -- Check existing active link (with 5-second mobile double-tap idempotency)
  select * into v_existing
  from public.guardian_students gs
  where gs.tenant_id = v_tenant_id
    and gs.student_id = p_student_id
    and gs.guardian_id = p_parent_id
    and gs.access_revoked_at is null
  limit 1;

  if found then
    if now() - v_existing.created_at <= interval '5 seconds' then
      return row_to_json(v_existing)::jsonb;
    end if;
    raise exception 'PAR_LINK_EXISTS: This guardian is already linked to this student';
  end if;

  -- Clear current primary holders BEFORE inserting (required by partial unique indexes §6.2)
  if coalesce(p_is_primary_fee_payer, false) then
    update public.guardian_students
    set is_primary_fee_payer = false,
        is_primary = is_primary_communication
    where tenant_id = v_tenant_id
      and student_id = p_student_id
      and is_primary_fee_payer = true
      and access_revoked_at is null;
  end if;

  if coalesce(p_is_primary_communication, false) then
    update public.guardian_students
    set is_primary_communication = false,
        is_primary = is_primary_fee_payer
    where tenant_id = v_tenant_id
      and student_id = p_student_id
      and is_primary_communication = true
      and access_revoked_at is null;
  end if;

  insert into public.guardian_students (
    tenant_id,
    guardian_id,
    student_id,
    relationship,
    is_primary,
    is_primary_communication,
    is_primary_fee_payer,
    can_view_grades,
    can_view_attendance,
    can_view_finance,
    can_view_behavior,
    is_financial_guardian
  )
  values (
    v_tenant_id,
    p_parent_id,
    p_student_id,
    v_rel,
    coalesce(p_is_primary_fee_payer, false) or coalesce(p_is_primary_communication, false),
    coalesce(p_is_primary_communication, false),
    coalesce(p_is_primary_fee_payer, false),
    coalesce(p_can_view_grades, true),
    coalesce(p_can_view_attendance, true),
    coalesce(p_can_view_finance, true),
    coalesce(p_can_view_behavior, true),
    coalesce(p_is_financial_guardian, false) or coalesce(p_is_primary_fee_payer, false)
  )
  returning * into v_inserted;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_tenant_id, v_actor_id, 'PARENT_LINKED', 'StudentParent', v_inserted.id::text,
    jsonb_build_object(
      'student_id', p_student_id,
      'guardian_id', p_parent_id,
      'relationship', v_rel::text,
      'is_primary_fee_payer', v_inserted.is_primary_fee_payer,
      'is_primary_communication', v_inserted.is_primary_communication
    )
  );

  return row_to_json(v_inserted)::jsonb;
end;
$function$;

create or replace function public.update_guardian_flags(
  p_student_id uuid,
  p_parent_id uuid,
  p_can_view_grades boolean default null,
  p_can_view_attendance boolean default null,
  p_can_view_finance boolean default null,
  p_can_view_behavior boolean default null,
  p_is_financial_guardian boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_actor_id uuid := (select auth.uid());
  v_existing public.guardian_students%rowtype;
  v_updated public.guardian_students%rowtype;
begin
  if v_tenant_id is null or not private.can_manage_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to update guardian flags';
  end if;

  select * into v_existing
  from public.guardian_students gs
  where gs.tenant_id = v_tenant_id
    and gs.student_id = p_student_id
    and gs.guardian_id = p_parent_id
  order by (gs.access_revoked_at is not null) asc, gs.created_at desc
  limit 1;

  if not found then
    raise exception 'PAR_FORBIDDEN: Guardian link not found';
  end if;

  if v_existing.access_revoked_at is not null then
    raise exception 'PAR_LINK_REVOKED: Revoked links cannot be modified';
  end if;

  update public.guardian_students
  set can_view_grades = coalesce(p_can_view_grades, can_view_grades),
      can_view_attendance = coalesce(p_can_view_attendance, can_view_attendance),
      can_view_finance = coalesce(p_can_view_finance, can_view_finance),
      can_view_behavior = coalesce(p_can_view_behavior, can_view_behavior),
      is_financial_guardian = coalesce(p_is_financial_guardian, is_financial_guardian)
  where id = v_existing.id
  returning * into v_updated;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, old_values, new_values
  )
  values (
    v_tenant_id, v_actor_id, 'PARENT_FLAGS_UPDATED', 'StudentParent', v_updated.id::text,
    jsonb_build_object(
      'can_view_grades', v_existing.can_view_grades,
      'can_view_attendance', v_existing.can_view_attendance,
      'can_view_finance', v_existing.can_view_finance,
      'can_view_behavior', v_existing.can_view_behavior,
      'is_financial_guardian', v_existing.is_financial_guardian
    ),
    jsonb_build_object(
      'can_view_grades', v_updated.can_view_grades,
      'can_view_attendance', v_updated.can_view_attendance,
      'can_view_finance', v_updated.can_view_finance,
      'can_view_behavior', v_updated.can_view_behavior,
      'is_financial_guardian', v_updated.is_financial_guardian
    )
  );

  return row_to_json(v_updated)::jsonb;
end;
$function$;

create or replace function public.transfer_primary_role(
  p_student_id uuid,
  p_role text,
  p_to_parent_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_actor_id uuid := (select auth.uid());
  v_target public.guardian_students%rowtype;
begin
  if v_tenant_id is null or not private.can_manage_parents(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: You do not have permission to transfer primary guardian roles';
  end if;

  if p_role not in ('FEE_PAYER', 'COMMUNICATION') then
    raise exception 'PAR_FORBIDDEN: Invalid primary role';
  end if;

  select * into v_target
  from public.guardian_students gs
  where gs.tenant_id = v_tenant_id
    and gs.student_id = p_student_id
    and gs.guardian_id = p_to_parent_id
    and gs.access_revoked_at is null
  for update;

  if not found then
    raise exception 'PAR_LINK_REVOKED: Target guardian must have an active link to this student';
  end if;

  -- Clear current holder first, then set new holder so partial unique indexes §6.2 never collide
  if p_role = 'FEE_PAYER' then
    update public.guardian_students
    set is_primary_fee_payer = false,
        is_primary = is_primary_communication
    where tenant_id = v_tenant_id
      and student_id = p_student_id
      and is_primary_fee_payer = true
      and access_revoked_at is null;

    update public.guardian_students
    set is_primary_fee_payer = true,
        is_financial_guardian = true,
        is_primary = true
    where id = v_target.id;
  else
    update public.guardian_students
    set is_primary_communication = false,
        is_primary = is_primary_fee_payer
    where tenant_id = v_tenant_id
      and student_id = p_student_id
      and is_primary_communication = true
      and access_revoked_at is null;

    update public.guardian_students
    set is_primary_communication = true,
        is_primary = true
    where id = v_target.id;
  end if;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, new_values
  )
  values (
    v_tenant_id, v_actor_id, 'PARENT_PRIMARY_TRANSFERRED', 'StudentParent', v_target.id::text,
    jsonb_build_object(
      'student_id', p_student_id,
      'role', p_role,
      'to_parent_id', p_to_parent_id
    )
  );
end;
$function$;

create or replace function public.revoke_guardian_access(
  p_student_id uuid,
  p_parent_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_actor_id uuid := (select auth.uid());
  v_link public.guardian_students%rowtype;
  v_now timestamptz := now();
  v_clean_reason text := trim(coalesce(p_reason, ''));
begin
  -- Revocation is School Admin / Platform Admin only (§11)
  if v_tenant_id is null or not private.is_tenant_admin(v_tenant_id) then
    raise exception 'PAR_FORBIDDEN: Only school administrators can revoke guardian access';
  end if;

  if length(v_clean_reason) = 0 then
    raise exception 'PAR_FORBIDDEN: A reason is required when revoking guardian access';
  end if;

  select * into v_link
  from public.guardian_students gs
  where gs.tenant_id = v_tenant_id
    and gs.student_id = p_student_id
    and gs.guardian_id = p_parent_id
    and gs.access_revoked_at is null
  for update;

  if not found then
    raise exception 'PAR_LINK_REVOKED: Active guardian link not found';
  end if;

  if v_link.is_primary_fee_payer then
    raise exception 'PAR_PRIMARY_FEE_PAYER_MUST_TRANSFER: Transfer the fee payer role before revoking';
  end if;

  if v_link.is_primary_communication then
    raise exception 'PAR_PRIMARY_COMM_MUST_TRANSFER: Transfer the primary contact role before revoking';
  end if;

  update public.guardian_students
  set access_revoked_at = v_now,
      revoked_reason = v_clean_reason,
      is_primary = false
  where id = v_link.id;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, old_values, new_values
  )
  values (
    v_tenant_id, v_actor_id, 'UPDATE', 'StudentParent', v_link.id::text,
    jsonb_build_object('access_revoked_at', null),
    jsonb_build_object('access_revoked_at', v_now, 'reason', v_clean_reason, 'student_id', p_student_id, 'guardian_id', p_parent_id)
  );
end;
$function$;

create or replace function public.unlink_guardian(
  p_student_id uuid,
  p_parent_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_actor_id uuid := (select auth.uid());
  v_link public.guardian_students%rowtype;
begin
  -- Hard unlink is platform admin only (§4.5 & §11)
  if not private.is_platform_admin() or v_tenant_id is null then
    raise exception 'PAR_FORBIDDEN: Only platform administrators can hard-unlink guardians';
  end if;

  select * into v_link
  from public.guardian_students gs
  where gs.tenant_id = v_tenant_id
    and gs.student_id = p_student_id
    and gs.guardian_id = p_parent_id
  order by gs.created_at desc
  limit 1;

  if not found then
    raise exception 'PAR_FORBIDDEN: Guardian link not found';
  end if;

  if exists (
    select 1 from public.invoices i
    where i.tenant_id = v_tenant_id
      and i.student_id = p_student_id
      and i.status <> 'VOID'
  ) or exists (
    select 1 from public.wallet_transactions wt
    where wt.tenant_id = v_tenant_id
      and wt.guardian_id = p_parent_id
  ) then
    raise exception 'PAR_HARD_UNLINK_FORBIDDEN: Records exist — revoke access instead of unlinking';
  end if;

  delete from public.guardian_students where id = v_link.id;

  insert into public.audit_logs (
    tenant_id, actor_id, action, entity_type, entity_id, old_values
  )
  values (
    v_tenant_id, v_actor_id, 'PARENT_UNLINKED', 'StudentParent', v_link.id::text,
    jsonb_build_object('student_id', p_student_id, 'guardian_id', p_parent_id)
  );
end;
$function$;

create or replace function public.get_my_parent_profile()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_guardian public.guardians%rowtype;
begin
  if v_user_id is null or v_tenant_id is null then
    raise exception 'PAR_FORBIDDEN: Authentication required';
  end if;

  select * into v_guardian
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.user_id = v_user_id
  limit 1;

  if not found then
    return null;
  end if;

  return row_to_json(v_guardian)::jsonb;
end;
$function$;

create or replace function public.list_my_children()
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
    raise exception 'PAR_FORBIDDEN: Authentication required';
  end if;

  select g.id into v_guardian_id
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.user_id = v_user_id
  limit 1;

  if not found then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(row_item), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id as student_id,
      s.admission_number,
      s.first_name,
      s.last_name,
      s.status,
      s.branch_id,
      b.name as branch_name,
      gs.relationship::text as relationship,
      gs.is_primary_communication,
      gs.is_primary_fee_payer,
      gs.can_view_grades,
      gs.can_view_attendance,
      gs.can_view_finance,
      gs.can_view_behavior,
      gs.is_financial_guardian,
      case
        when gs.can_view_finance then (
          select coalesce(sum(greatest(0, i.total_amount - i.paid_amount)), 0)
          from public.invoices i
          where i.tenant_id = v_tenant_id
            and i.student_id = s.id
            and i.status <> 'VOID'
        )
        else null
      end as outstanding_balance,
      case
        when gs.can_view_finance then b.currency
        else null
      end as currency
    from public.guardian_students gs
    join public.students s
      on s.tenant_id = gs.tenant_id
     and s.id = gs.student_id
    join public.branches b
      on b.tenant_id = s.tenant_id
     and b.id = s.branch_id
    where gs.tenant_id = v_tenant_id
      and gs.guardian_id = v_guardian_id
      and gs.access_revoked_at is null
    order by s.first_name asc, s.last_name asc
  ) row_item;

  return v_rows;
end;
$function$;

create or replace function public.get_my_child_detail(p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_user_id uuid := (select auth.uid());
  v_guardian_id uuid;
  v_link public.guardian_students%rowtype;
  v_student record;
  v_invoices jsonb := '[]'::jsonb;
  v_enrollments jsonb := '[]'::jsonb;
begin
  if v_user_id is null or v_tenant_id is null then
    raise exception 'PAR_FORBIDDEN: Authentication required';
  end if;

  select g.id into v_guardian_id
  from public.guardians g
  where g.tenant_id = v_tenant_id
    and g.user_id = v_user_id
  limit 1;

  if not found then
    raise exception 'PAR_FORBIDDEN: Guardian profile not found';
  end if;

  select * into v_link
  from public.guardian_students gs
  where gs.tenant_id = v_tenant_id
    and gs.guardian_id = v_guardian_id
    and gs.student_id = p_student_id
    and gs.access_revoked_at is null
  limit 1;

  if not found then
    raise exception 'PAR_FORBIDDEN: You do not have active access to this student';
  end if;

  select s.id, s.admission_number, s.first_name, s.last_name, s.date_of_birth, s.gender, s.status, b.name as branch_name, b.currency
  into v_student
  from public.students s
  join public.branches b
    on b.tenant_id = s.tenant_id
   and b.id = s.branch_id
  where s.tenant_id = v_tenant_id
    and s.id = p_student_id;

  select coalesce(jsonb_agg(row_to_json(enr)), '[]'::jsonb)
  into v_enrollments
  from (
    select
      e.id,
      ay.name as academic_year,
      gl.name as grade_level,
      c.name as classroom,
      e.enrolled_at,
      e.is_active
    from public.enrollments e
    join public.academic_years ay on ay.id = e.academic_year_id
    join public.grade_levels gl on gl.id = e.grade_level_id
    left join public.classrooms c on c.id = e.classroom_id
    where e.tenant_id = v_tenant_id
      and e.student_id = p_student_id
    order by e.enrolled_at desc
  ) enr;

  if v_link.can_view_finance then
    select coalesce(jsonb_agg(row_to_json(inv)), '[]'::jsonb)
    into v_invoices
    from (
      select id, invoice_number, currency, total_amount, paid_amount, status, due_date, created_at
      from public.invoices i
      where i.tenant_id = v_tenant_id
        and i.student_id = p_student_id
      order by i.created_at desc
    ) inv;
  end if;

  return jsonb_build_object(
    'student', row_to_json(v_student)::jsonb,
    'link', jsonb_build_object(
      'relationship', v_link.relationship::text,
      'is_primary_communication', v_link.is_primary_communication,
      'is_primary_fee_payer', v_link.is_primary_fee_payer,
      'can_view_grades', v_link.can_view_grades,
      'can_view_attendance', v_link.can_view_attendance,
      'can_view_finance', v_link.can_view_finance,
      'can_view_behavior', v_link.can_view_behavior,
      'is_financial_guardian', v_link.is_financial_guardian
    ),
    'enrollments', v_enrollments,
    'invoices', v_invoices
  );
end;
$function$;

create or replace function public.reconcile_guardians()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid := private.current_tenant_id();
  v_missing_fee_payer jsonb;
  v_missing_primary_comm jsonb;
begin
  if not private.is_platform_admin() and (v_tenant_id is null or not private.is_tenant_admin(v_tenant_id)) then
    raise exception 'PAR_FORBIDDEN: Guardian reconciliation requires administrator privileges';
  end if;

  select coalesce(jsonb_agg(row_to_json(s)), '[]'::jsonb)
  into v_missing_fee_payer
  from (
    select st.id as student_id, st.admission_number, st.first_name || ' ' || st.last_name as student_name
    from public.students st
    where (v_tenant_id is null or st.tenant_id = v_tenant_id)
      and st.status = 'ACTIVE'
      and not exists (
        select 1
        from public.guardian_students gs
        where gs.tenant_id = st.tenant_id
          and gs.student_id = st.id
          and gs.is_primary_fee_payer = true
          and gs.access_revoked_at is null
      )
    order by st.admission_number asc
  ) s;

  select coalesce(jsonb_agg(row_to_json(s)), '[]'::jsonb)
  into v_missing_primary_comm
  from (
    select st.id as student_id, st.admission_number, st.first_name || ' ' || st.last_name as student_name
    from public.students st
    where (v_tenant_id is null or st.tenant_id = v_tenant_id)
      and st.status = 'ACTIVE'
      and not exists (
        select 1
        from public.guardian_students gs
        where gs.tenant_id = st.tenant_id
          and gs.student_id = st.id
          and gs.is_primary_communication = true
          and gs.access_revoked_at is null
      )
    order by st.admission_number asc
  ) s;

  return jsonb_build_object(
    'checked_at', now(),
    'missing_primary_fee_payer', v_missing_fee_payer,
    'missing_primary_communication', v_missing_primary_comm
  );
end;
$function$;

revoke all on function public.get_primary_fee_payer(uuid) from public, anon;
revoke all on function public.list_guardians_for_student(uuid) from public, anon;
revoke all on function public.list_admin_parents(text, integer, integer) from public, anon;
revoke all on function public.get_admin_parent_detail(uuid) from public, anon;
revoke all on function public.create_guardian_profile(text, text, text, text, text, text, text, uuid) from public, anon;
revoke all on function public.update_guardian_profile(uuid, text, text, text, text, text, text, text) from public, anon;
revoke all on function public.link_guardian(uuid, uuid, text, boolean, boolean, boolean, boolean, boolean, boolean, boolean) from public, anon;
revoke all on function public.update_guardian_flags(uuid, uuid, boolean, boolean, boolean, boolean, boolean) from public, anon;
revoke all on function public.transfer_primary_role(uuid, text, uuid) from public, anon;
revoke all on function public.revoke_guardian_access(uuid, uuid, text) from public, anon;
revoke all on function public.unlink_guardian(uuid, uuid) from public, anon;
revoke all on function public.get_my_parent_profile() from public, anon;
revoke all on function public.list_my_children() from public, anon;
revoke all on function public.get_my_child_detail(uuid) from public, anon;
revoke all on function public.reconcile_guardians() from public, anon;

grant execute on function public.get_primary_fee_payer(uuid) to authenticated, service_role;
grant execute on function public.list_guardians_for_student(uuid) to authenticated, service_role;
grant execute on function public.list_admin_parents(text, integer, integer) to authenticated, service_role;
grant execute on function public.get_admin_parent_detail(uuid) to authenticated, service_role;
grant execute on function public.create_guardian_profile(text, text, text, text, text, text, text, uuid) to authenticated, service_role;
grant execute on function public.update_guardian_profile(uuid, text, text, text, text, text, text, text) to authenticated, service_role;
grant execute on function public.link_guardian(uuid, uuid, text, boolean, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated, service_role;
grant execute on function public.update_guardian_flags(uuid, uuid, boolean, boolean, boolean, boolean, boolean) to authenticated, service_role;
grant execute on function public.transfer_primary_role(uuid, text, uuid) to authenticated, service_role;
grant execute on function public.revoke_guardian_access(uuid, uuid, text) to authenticated, service_role;
grant execute on function public.unlink_guardian(uuid, uuid) to authenticated, service_role;
grant execute on function public.get_my_parent_profile() to authenticated, service_role;
grant execute on function public.list_my_children() to authenticated, service_role;
grant execute on function public.get_my_child_detail(uuid) to authenticated, service_role;
grant execute on function public.reconcile_guardians() to authenticated, service_role;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';
