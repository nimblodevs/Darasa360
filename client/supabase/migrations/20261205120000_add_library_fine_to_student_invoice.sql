-- Support adding library fines onto an open student invoice (ISSUED, DRAFT, PARTIALLY_PAID, OVERDUE)
-- or creating a new invoice when the student only has PAID or VOID invoices (or none).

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
    and (new.currency, new.student_id, new.branch_id)
      is distinct from
       (old.currency, old.student_id, old.branch_id)
  then
    raise exception 'Issued invoice financial details cannot be edited';
  end if;

  if old.status <> 'DRAFT'
    and new.total_amount is distinct from old.total_amount
    and current_setting('darasa360.allow_invoice_adjustment', true) is distinct from 'on'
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

create or replace function private.reverse_voided_fee_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  original_entry_id uuid;
  adj_entry record;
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

  for adj_entry in
    select entry.id
    from public.journal_entries entry
    join public.library_fines fine
      on fine.tenant_id = entry.tenant_id
     and fine.id = entry.source_id
    where entry.tenant_id = new.tenant_id
      and entry.source_type = 'ADJUSTMENT'
      and entry.status = 'POSTED'
      and fine.fee_invoice_line_id = new.id
  loop
    perform private.reverse_journal_entry(
      new.tenant_id,
      adj_entry.id,
      current_date,
      'Void library fine adjustment on invoice ' || new.invoice_number
    );
  end loop;

  update public.library_fines
  set status = 'PENDING',
      fee_invoice_line_id = null,
      updated_at = now()
  where tenant_id = new.tenant_id
    and fee_invoice_line_id = new.id
    and status = 'INVOICED';

  return new;
end;
$function$;

create or replace function public.post_library_fine_to_student_invoice(p_fine_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_fine public.library_fines%rowtype;
  target_loan public.library_loans%rowtype;
  target_member public.library_members%rowtype;
  target_student public.students%rowtype;
  target_invoice public.invoices%rowtype;
  target_branch_id uuid;
  target_currency text;
  target_period_id uuid;
  receivable_account_id uuid;
  income_account_id uuid;
  fine_amount numeric(12, 2);
  target_year integer := extract(year from current_date)::integer;
  next_inv_seq integer;
  new_invoice_number text;
  action_mode text;
  previous_total numeric(12, 2);
begin
  select * into target_fine
  from public.library_fines fine
  where fine.id = p_fine_id
  for update;

  if not found then
    raise exception 'Library fine record not found.';
  end if;

  if not (
    private.can_access_tenant(target_fine.tenant_id, 'library', null)
    or private.can_access_tenant(target_fine.tenant_id, 'invoices', null)
  ) then
    raise exception 'Access denied for posting library fines.';
  end if;

  if target_fine.status = 'PAID' then
    raise exception 'This fine has already been paid.';
  end if;

  if target_fine.status = 'WAIVED' then
    raise exception 'Waived fines cannot be posted to the Fees ledger.';
  end if;

  fine_amount := round(coalesce(target_fine.amount, 0), 2);
  if fine_amount <= 0 then
    raise exception 'Fine amount must be greater than zero before posting to Fees.';
  end if;

  -- Idempotent return when already linked to a live non-VOID invoice
  if target_fine.fee_invoice_line_id is not null then
    select * into target_invoice
    from public.invoices inv
    where inv.tenant_id = target_fine.tenant_id
      and inv.id = target_fine.fee_invoice_line_id;

    if found and target_invoice.status <> 'VOID' then
      if target_fine.status <> 'INVOICED' then
        update public.library_fines
        set status = 'INVOICED',
            updated_at = now()
        where id = target_fine.id
        returning * into target_fine;
      end if;

      return jsonb_build_object(
        'fine', to_jsonb(target_fine),
        'invoice', to_jsonb(target_invoice),
        'mode', 'ADDED'
      );
    end if;
  end if;

  if target_fine.loan_id is not null then
    select * into target_loan
    from public.library_loans loan
    where loan.tenant_id = target_fine.tenant_id
      and loan.id = target_fine.loan_id;

    if found and target_loan.borrower_type <> 'STUDENT' then
      raise exception 'Only student library fines can be posted to student fee invoices.';
    end if;
  end if;

  select * into target_member
  from public.library_members member
  where member.tenant_id = target_fine.tenant_id
    and (
      member.id = target_fine.member_id
      or member.student_id = target_fine.member_id
      or member.staff_id = target_fine.member_id
    )
  limit 1;

  if found and target_member.member_type <> 'STUDENT' then
    raise exception 'Only student library fines can be posted to student fee invoices.';
  end if;

  select * into target_student
  from public.students student
  where student.tenant_id = target_fine.tenant_id
    and (
      student.id = target_fine.member_id
      or (target_member.student_id is not null and student.id = target_member.student_id)
      or (target_loan.borrower_type = 'STUDENT' and student.id = target_loan.borrower_id)
      or (
        length(trim(coalesce(target_fine.member_identifier, ''))) > 0
        and student.admission_number = trim(target_fine.member_identifier)
      )
    )
  order by case when student.id = target_fine.member_id then 0 else 1 end
  limit 1;

  if not found then
    raise exception 'Only student library fines can be posted to student fee invoices.';
  end if;

  target_branch_id := coalesce(target_student.branch_id, target_loan.branch_id, target_member.branch_id);
  if target_branch_id is null then
    raise exception 'Student does not have an assigned campus branch for fee invoicing.';
  end if;

  if not (
    private.can_access_tenant(target_fine.tenant_id, 'library', target_branch_id)
    or private.can_access_tenant(target_fine.tenant_id, 'invoices', target_branch_id)
  ) then
    raise exception 'Access denied for this student branch.';
  end if;

  select coalesce(
    (select fs.base_currency from public.finance_settings fs where fs.tenant_id = target_fine.tenant_id),
    (select b.currency from public.branches b where b.id = target_branch_id),
    'KES'
  ) into target_currency;

  -- Check for an existing invoice in ISSUED, DRAFT, PARTIALLY_PAID, or OVERDUE status
  select * into target_invoice
  from public.invoices inv
  where inv.tenant_id = target_fine.tenant_id
    and inv.student_id = target_student.id
    and inv.status in ('ISSUED', 'DRAFT', 'PARTIALLY_PAID', 'OVERDUE')
  order by coalesce(inv.issued_at, inv.created_at) desc, inv.created_at desc, inv.id desc
  limit 1
  for update;

  if found then
    previous_total := target_invoice.total_amount;

    perform set_config('darasa360.allow_invoice_adjustment', 'on', true);
    update public.invoices
    set total_amount = total_amount + fine_amount
    where id = target_invoice.id
    returning * into target_invoice;
    perform set_config('darasa360.allow_invoice_adjustment', 'off', true);

    if target_invoice.status <> 'DRAFT' then
      select period.id into target_period_id
      from public.fiscal_periods period
      where period.tenant_id = target_fine.tenant_id
        and period.status = 'OPEN'
        and current_date between period.start_date and period.end_date
      order by period.start_date desc
      limit 1;

      if target_period_id is null then
        raise exception 'No open fiscal period exists for posting this library fine';
      end if;

      select mapping.account_id into receivable_account_id
      from public.finance_account_mappings mapping
      where mapping.tenant_id = target_fine.tenant_id
        and mapping.mapping_key = 'FEE_RECEIVABLE';

      select mapping.account_id into income_account_id
      from public.finance_account_mappings mapping
      where mapping.tenant_id = target_fine.tenant_id
        and mapping.mapping_key = 'FEE_INCOME';

      if receivable_account_id is null or income_account_id is null then
        raise exception 'Default fee ledger accounts are not configured';
      end if;

      perform private.post_journal_entry(
        target_fine.tenant_id,
        target_invoice.branch_id,
        current_date,
        target_period_id,
        'ADJUSTMENT',
        target_fine.id,
        'Library fine (' || target_fine.type || ') added to invoice ' || target_invoice.invoice_number,
        jsonb_build_array(
          jsonb_build_object(
            'account_id', receivable_account_id,
            'debit', fine_amount,
            'credit', 0,
            'memo', 'Student fees receivable (library fine)'
          ),
          jsonb_build_object(
            'account_id', income_account_id,
            'debit', 0,
            'credit', fine_amount,
            'memo', 'Fees income (library fine)'
          )
        )
      );
    end if;

    update public.library_fines
    set status = 'INVOICED',
        fee_invoice_line_id = target_invoice.id,
        updated_at = now()
    where id = target_fine.id
    returning * into target_fine;

    insert into public.audit_logs (
      tenant_id, branch_id, actor_id, action, entity_type, entity_id, old_values, new_values
    )
    values (
      target_fine.tenant_id,
      target_invoice.branch_id,
      (select auth.uid()),
      'UPDATE',
      'Invoice',
      target_invoice.id::text,
      jsonb_build_object(
        'total_amount', previous_total,
        'status', target_invoice.status
      ),
      jsonb_build_object(
        'invoice_number', target_invoice.invoice_number,
        'source', 'LIBRARY_FINE_ADDITION',
        'library_fine_id', target_fine.id,
        'added_amount', fine_amount,
        'total_amount', target_invoice.total_amount,
        'status', target_invoice.status
      )
    );

    action_mode := 'ADDED';
  else
    -- Only PAID, VOID, or no existing invoices: create a fresh ISSUED invoice
    insert into public.invoice_counters (tenant_id, invoice_year, last_value)
    values (target_fine.tenant_id, target_year, 1)
    on conflict (tenant_id, invoice_year)
    do update set last_value = public.invoice_counters.last_value + 1
    returning last_value into next_inv_seq;

    new_invoice_number := 'INV-' || target_year::text || '-' || lpad(next_inv_seq::text, 5, '0');

    insert into public.invoices (
      tenant_id,
      branch_id,
      student_id,
      invoice_number,
      currency,
      total_amount,
      paid_amount,
      status,
      due_date
    )
    values (
      target_fine.tenant_id,
      target_branch_id,
      target_student.id,
      new_invoice_number,
      target_currency,
      fine_amount,
      0,
      'ISSUED',
      current_date + 7
    )
    returning * into target_invoice;

    update public.library_fines
    set status = 'INVOICED',
        fee_invoice_line_id = target_invoice.id,
        updated_at = now()
    where id = target_fine.id
    returning * into target_fine;

    insert into public.audit_logs (
      tenant_id, branch_id, actor_id, action, entity_type, entity_id, new_values
    )
    values (
      target_fine.tenant_id,
      target_branch_id,
      (select auth.uid()),
      'CREATE',
      'Invoice',
      target_invoice.id::text,
      jsonb_build_object(
        'invoice_number', target_invoice.invoice_number,
        'source', 'LIBRARY_FINE',
        'library_fine_id', target_fine.id,
        'student_id', target_student.id,
        'total_amount', fine_amount,
        'currency', target_currency,
        'status', 'ISSUED'
      )
    );

    action_mode := 'CREATED';
  end if;

  return jsonb_build_object(
    'fine', to_jsonb(target_fine),
    'invoice', to_jsonb(target_invoice),
    'mode', action_mode
  );
end;
$function$;

create or replace function public.waive_library_fine(
  p_fine_id uuid,
  p_reason text,
  p_waived_by text
)
returns public.library_fines
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_fine public.library_fines%rowtype;
  target_invoice public.invoices%rowtype;
  adj_entry_id uuid;
  fine_amount numeric(12, 2);
  next_total numeric(12, 2);
  trimmed_reason text := trim(coalesce(p_reason, ''));
begin
  if length(trimmed_reason) = 0 then
    raise exception 'A waiver reason is required.';
  end if;

  select * into target_fine
  from public.library_fines fine
  where fine.id = p_fine_id
  for update;

  if not found then
    raise exception 'Library fine record not found.';
  end if;

  if not private.can_access_tenant(target_fine.tenant_id, 'library', null) then
    raise exception 'Access denied for waiving library fines.';
  end if;

  fine_amount := round(coalesce(target_fine.amount, 0), 2);

  if target_fine.fee_invoice_line_id is not null then
    select * into target_invoice
    from public.invoices inv
    where inv.tenant_id = target_fine.tenant_id
      and inv.id = target_fine.fee_invoice_line_id
    for update;

    if found and target_invoice.status <> 'VOID' then
      if target_invoice.total_amount > fine_amount then
        next_total := target_invoice.total_amount - fine_amount;
        if next_total < target_invoice.paid_amount then
          raise exception 'Cannot waive a library fine after payments have covered its balance.';
        end if;

        -- Update fine to WAIVED first so void/adjustment hooks do not reset it
        update public.library_fines
        set status = 'WAIVED',
            waiver_reason = trimmed_reason,
            waived_by = nullif(trim(coalesce(p_waived_by, '')), ''),
            fee_invoice_line_id = null,
            updated_at = now()
        where id = target_fine.id
        returning * into target_fine;

        perform set_config('darasa360.allow_invoice_adjustment', 'on', true);
        update public.invoices
        set total_amount = next_total,
            status = case
              when target_invoice.paid_amount > 0 and next_total = target_invoice.paid_amount
                then 'PAID'::public.invoice_status
              else target_invoice.status
            end
        where id = target_invoice.id;
        perform set_config('darasa360.allow_invoice_adjustment', 'off', true);

        if target_invoice.status <> 'DRAFT' then
          select entry.id into adj_entry_id
          from public.journal_entries entry
          where entry.tenant_id = target_fine.tenant_id
            and entry.source_type = 'ADJUSTMENT'
            and entry.source_id = target_fine.id
            and entry.status = 'POSTED'
          limit 1;

          if adj_entry_id is not null then
            perform private.reverse_journal_entry(
              target_fine.tenant_id,
              adj_entry_id,
              current_date,
              'Waive library fine on invoice ' || target_invoice.invoice_number
            );
          end if;
        end if;

        return target_fine;
      else
        if target_invoice.paid_amount > 0 then
          raise exception 'Cannot waive a library fine after payment has been recorded on its Fees invoice.';
        end if;

        update public.library_fines
        set status = 'WAIVED',
            waiver_reason = trimmed_reason,
            waived_by = nullif(trim(coalesce(p_waived_by, '')), ''),
            fee_invoice_line_id = null,
            updated_at = now()
        where id = target_fine.id
        returning * into target_fine;

        update public.invoices
        set status = 'VOID'
        where id = target_invoice.id;

        return target_fine;
      end if;
    end if;
  end if;

  update public.library_fines
  set status = 'WAIVED',
      waiver_reason = trimmed_reason,
      waived_by = nullif(trim(coalesce(p_waived_by, '')), ''),
      updated_at = now()
  where id = target_fine.id
  returning * into target_fine;

  return target_fine;
end;
$function$;

revoke all on function private.guard_invoice_accounting_fields() from public, anon, authenticated;
revoke all on function private.reverse_voided_fee_invoice() from public, anon, authenticated;
revoke all on function public.post_library_fine_to_student_invoice(uuid) from public, anon;
revoke all on function public.waive_library_fine(uuid, text, text) from public, anon;
grant execute on function public.post_library_fine_to_student_invoice(uuid) to authenticated, service_role;
grant execute on function public.waive_library_fine(uuid, text, text) to authenticated, service_role;

notify pgrst, 'reload schema';
