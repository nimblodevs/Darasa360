import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { MoneyDisplay } from '@/components/wallets/MoneyDisplay';
import { useSchoolSettings } from '@/hooks/use-school-settings';

export interface TransactionRowProps {
  id: string;
  type: 'CREDIT' | 'DEBIT';
  amountCents: number;
  balanceAfterCents: number;
  description: string;
  relatedPaymentId?: string | null;
  createdAt: string;
  onPaymentClick?: (paymentId: string) => void;
}

function formatNairobiDateTime(iso: string, timezone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: timezone,
  }).format(date);
  return parts;
}

export function TransactionRow({
  id,
  type,
  amountCents,
  balanceAfterCents,
  description,
  relatedPaymentId,
  createdAt,
  onPaymentClick,
}: TransactionRowProps) {
  const { timezone } = useSchoolSettings();

  return (
    <div
      data-transaction-id={id}
      className="flex flex-col gap-2.5 border-b border-border/60 px-4 py-3.5 last:border-b-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <p className="line-clamp-2 text-sm font-medium text-foreground">
                {description}
              </p>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-xs">{description}</TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{formatNairobiDateTime(createdAt, timezone)}</span>
          {relatedPaymentId ? (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs font-medium text-primary"
              onClick={() => onPaymentClick?.(relatedPaymentId)}
            >
              View payment
              <ExternalLink className="ml-1 h-3 w-3" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-baseline justify-between gap-4 sm:flex-col sm:items-end sm:gap-0.5">
        <div className="text-sm font-semibold">
          <MoneyDisplay cents={amountCents} showSign={type} />
        </div>
        <p className="text-xs text-muted-foreground">
          Balance after <MoneyDisplay cents={balanceAfterCents} className="font-medium text-foreground" />
        </p>
      </div>
    </div>
  );
}
