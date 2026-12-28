import { useSchoolSettings } from '@/hooks/use-school-settings';
import { cn } from '@/lib/utils';
import { formatMoneyCents } from '@/lib/wallet-format';

export interface MoneyDisplayProps {
  cents: number;
  showSign?: 'CREDIT' | 'DEBIT';
  className?: string;
}

export function MoneyDisplay({ cents, showSign, className }: MoneyDisplayProps) {
  const { currency, locale } = useSchoolSettings();
  const formatted = formatMoneyCents(cents, currency, locale);

  if (showSign === 'CREDIT') {
    return (
      <span className={cn('tabular font-medium text-emerald-600 dark:text-emerald-400', className)}>
        <span className="sr-only">Credit </span>+{formatted}
      </span>
    );
  }

  if (showSign === 'DEBIT') {
    return (
      <span className={cn('tabular font-medium text-rose-600 dark:text-rose-400', className)}>
        <span className="sr-only">Debit </span>−{formatted}
      </span>
    );
  }

  return <span className={cn('tabular', className)}>{formatted}</span>;
}
