import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { useSchoolSettings } from '@/hooks/use-school-settings';
import { cn } from '@/lib/utils';
import { formatMoneyCents } from '@/lib/wallet-format';

export interface CurrencyInputProps {
  id?: string;
  valueCents: number | null;
  onChangeCents: (cents: number | null) => void;
  maxCents?: number;
  disabled?: boolean;
  error?: string | null;
  onErrorChange?: (error: string | null) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

const MAX_SAFE_MAJOR = Math.floor(Number.MAX_SAFE_INTEGER / 100);

function centsToInputString(cents: number | null): string {
  if (cents === null || !Number.isFinite(cents) || cents <= 0) return '';
  return (cents / 100).toFixed(2);
}

function validateCurrencyInput(
  raw: string,
  options: { maxCents?: number; currency: string; locale: string }
): { cents: number | null; error: string | null } {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!trimmed) {
    return { cents: null, error: null };
  }
  if (trimmed.includes('-') || trimmed.toLowerCase() === 'nan') {
    return { cents: null, error: 'Enter a valid positive amount.' };
  }
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return { cents: null, error: 'Enter a valid positive amount.' };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed) || parsed <= 0) {
    return { cents: null, error: 'Amount must be greater than zero.' };
  }
  if (parsed > MAX_SAFE_MAJOR) {
    return { cents: null, error: 'Amount exceeds the maximum supported limit.' };
  }
  const cents = Math.round(parsed * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    return { cents: null, error: 'Enter a valid positive amount.' };
  }
  if (typeof options.maxCents === 'number' && cents > options.maxCents) {
    return {
      cents: null,
      error: `Amount cannot exceed ${formatMoneyCents(options.maxCents, options.currency, options.locale)}.`,
    };
  }
  return { cents, error: null };
}

export function CurrencyInput({
  id,
  valueCents,
  onChangeCents,
  maxCents,
  disabled = false,
  error: externalError,
  onErrorChange,
  placeholder = '0.00',
  ariaLabel = 'Amount',
  className,
}: CurrencyInputProps) {
  const { currency, locale } = useSchoolSettings();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const [rawValue, setRawValue] = useState(() => centsToInputString(valueCents));
  const [prevValueCents, setPrevValueCents] = useState(valueCents);
  const [focused, setFocused] = useState(false);
  const [internalError, setInternalError] = useState<string | null>(null);

  if (valueCents !== prevValueCents) {
    setPrevValueCents(valueCents);
    if (!focused) {
      setRawValue(centsToInputString(valueCents));
    }
  }

  const activeError = externalError ?? internalError;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = e.target.value.replace(/-/g, '');
    setRawValue(cleaned);

    if (!cleaned.trim()) {
      setInternalError(null);
      onErrorChange?.(null);
      onChangeCents(null);
      return;
    }

    const result = validateCurrencyInput(cleaned, { maxCents, currency, locale });
    if (result.error) {
      setInternalError(result.error);
      onErrorChange?.(result.error);
      onChangeCents(null);
    } else {
      setInternalError(null);
      onErrorChange?.(null);
      onChangeCents(result.cents);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setInternalError(null);
      onErrorChange?.(null);
      onChangeCents(null);
      return;
    }
    const result = validateCurrencyInput(trimmed, { maxCents, currency, locale });
    setInternalError(result.error);
    onErrorChange?.(result.error);
    onChangeCents(result.cents);
    if (result.cents !== null) {
      setRawValue(centsToInputString(result.cents));
    }
  };

  return (
    <div className={cn('space-y-1', className)}>
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3 text-xs font-semibold tracking-wide text-muted-foreground">
          {currency}
        </span>
        <Input
          id={inputId}
          type="text"
          inputMode="decimal"
          value={rawValue}
          onChange={handleChange}
          onFocus={() => setFocused(true)}
          onBlur={handleBlur}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-invalid={Boolean(activeError)}
          aria-describedby={activeError ? errorId : undefined}
          className={cn(
            'tabular pl-12 text-right font-medium',
            activeError && 'border-destructive focus-visible:ring-destructive'
          )}
        />
      </div>
      {activeError ? (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {activeError}
        </p>
      ) : null}
    </div>
  );
}
