import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { CurrencyInput } from '@/components/wallets/CurrencyInput';
import { MoneyDisplay } from '@/components/wallets/MoneyDisplay';
import { StatusBadge, INVOICE_STATUS_TONE } from '@/components/common/StatusBadge';
import { formatDate, INVOICE_STATUS_LABEL } from '@/lib/format';
import type { SettleableInvoice } from '@/types/types';

export interface InvoiceSettleRowProps {
  invoice: SettleableInvoice;
  selected: boolean;
  amountCents: number | null;
  maxSelectableCents: number;
  onToggle: (checked: boolean) => void;
  onAmountChange: (cents: number | null) => void;
  error?: string | null;
  onErrorChange?: (error: string | null) => void;
  disabled?: boolean;
}

export function InvoiceSettleRow({
  invoice,
  selected,
  amountCents,
  maxSelectableCents,
  onToggle,
  onAmountChange,
  error,
  onErrorChange,
  disabled = false,
}: InvoiceSettleRowProps) {
  const inputId = useId();
  const checkboxId = `${inputId}-check`;
  const effectiveMax = Math.min(invoice.outstanding_cents, Math.max(0, maxSelectableCents));

  return (
    <fieldset
      disabled={disabled}
      className="rounded-xl border border-border/80 bg-card p-4 transition-colors data-[selected=true]:border-primary/40 data-[selected=true]:bg-primary/[0.02]"
      data-selected={selected}
    >
      <legend className="px-1.5 text-xs font-semibold tracking-wide text-foreground">
        {invoice.invoice_number}
      </legend>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Checkbox
            id={checkboxId}
            checked={selected}
            onCheckedChange={(checked) => onToggle(checked === true)}
            aria-label={`Select invoice ${invoice.invoice_number}`}
            className="mt-1"
          />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={checkboxId}
                className="cursor-pointer text-sm font-medium text-foreground"
              >
                {invoice.invoice_number}
              </label>
              <StatusBadge
                label={INVOICE_STATUS_LABEL[invoice.status]}
                tone={INVOICE_STATUS_TONE[invoice.status]}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Due {formatDate(invoice.due_date)} · Outstanding{' '}
              <MoneyDisplay
                cents={invoice.outstanding_cents}
                className="font-semibold text-foreground"
              />
            </p>
          </div>
        </div>

        <div className="w-full sm:w-52">
          <CurrencyInput
            id={inputId}
            valueCents={selected ? amountCents : null}
            onChangeCents={onAmountChange}
            maxCents={effectiveMax}
            disabled={disabled || !selected}
            error={selected ? error : null}
            onErrorChange={onErrorChange}
            ariaLabel={`Payment amount for ${invoice.invoice_number}`}
          />
        </div>
      </div>
    </fieldset>
  );
}
