-- Allow recording payments on invoices even if they predate ledger posting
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

notify pgrst, 'reload schema';
