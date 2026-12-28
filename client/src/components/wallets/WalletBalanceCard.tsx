import { CreditCard, RefreshCw, Wallet as WalletIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { MoneyDisplay } from '@/components/wallets/MoneyDisplay';
import {
  DEFAULT_LOW_BALANCE_THRESHOLD_CENTS,
  useSchoolSettings,
} from '@/hooks/use-school-settings';

export interface WalletBalanceCardProps {
  balanceCents: number;
  updatedAt: string;
  lowBalanceThresholdCents?: number;
  onSettleClick?: () => void;
  onTopUpClick?: () => void;
  onRefreshClick?: () => void;
  showSettleCta?: boolean;
  showTopUpCta?: boolean;
  isRefreshing?: boolean;
  title?: string;
}

function formatUpdatedTime(iso: string, timezone: string): { label: string; isStale: boolean } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { label: '—', isStale: false };
  }
  const timeText = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: timezone,
  }).format(parsed);
  const ageMs = Date.now() - parsed.getTime();
  return {
    label: timeText,
    isStale: ageMs > 60_000,
  };
}

export function WalletBalanceCard({
  balanceCents,
  updatedAt,
  lowBalanceThresholdCents,
  onSettleClick,
  onTopUpClick,
  onRefreshClick,
  showSettleCta = true,
  showTopUpCta = false,
  isRefreshing = false,
  title = 'Available balance',
}: WalletBalanceCardProps) {
  const { timezone, lowBalanceThresholdCents: defaultThreshold } = useSchoolSettings();
  const threshold = lowBalanceThresholdCents ?? defaultThreshold ?? DEFAULT_LOW_BALANCE_THRESHOLD_CENTS;
  const isZero = balanceCents === 0;
  const isLow = balanceCents > 0 && balanceCents < threshold;
  const { label: updatedTime, isStale } = formatUpdatedTime(updatedAt, timezone);
  const canShowSettle = showSettleCta && !isZero && Boolean(onSettleClick);
  const canShowTopUp = showTopUpCta && Boolean(onTopUpClick);

  return (
    <Card className="overflow-hidden rounded-2xl border-border/80 bg-card shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <WalletIcon className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        </div>
        {isLow ? (
          <Badge
            variant="outline"
            className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          >
            Low balance
          </Badge>
        ) : null}
      </CardHeader>

      <CardContent className="pt-2 pb-4">
        {isZero ? (
          <p className="text-2xl font-semibold tracking-tight text-muted-foreground">No balance</p>
        ) : (
          <div className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            <MoneyDisplay cents={balanceCents} />
          </div>
        )}
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-6 py-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            Updated {updatedTime}
            {isStale ? ' (stale — refresh)' : ''}
          </span>
          {onRefreshClick ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={onRefreshClick}
              disabled={isRefreshing}
              aria-label="Refresh wallet balance"
            >
              <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canShowTopUp ? (
            <Button type="button" variant="outline" size="sm" onClick={onTopUpClick}>
              <CreditCard className="h-3.5 w-3.5" />
              Top up wallet
            </Button>
          ) : null}
          {canShowSettle ? (
            <Button type="button" size="sm" onClick={onSettleClick}>
              Settle invoices
            </Button>
          ) : null}
        </div>
      </CardFooter>
    </Card>
  );
}
