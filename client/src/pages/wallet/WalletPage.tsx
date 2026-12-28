import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CreditCard, History, Info } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TransactionRow } from '@/components/wallets/TransactionRow';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { WalletBalanceCard } from '@/components/wallets/WalletBalanceCard';
import { WalletPaymentDialog } from '@/components/wallets/WalletPaymentDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchMyWalletOverview } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { getWalletErrorMessage } from '@/lib/wallet-errors';
import { walletKeys } from '@/lib/wallet-keys';

export default function WalletPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile } = useAuth();
  const { guardian, canWallet, isPlatformAdmin } = useWorkspace();
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const [topUpAmountDialogOpen, setTopUpAmountDialogOpen] = useState(false);
  const [topUpMajorInput, setTopUpMajorInput] = useState('2500');
  const [checkoutTopUpCents, setCheckoutTopUpCents] = useState<number | null>(null);
  const [noBalanceNotice] = useState(() => searchParams.get('toast') === 'no-balance');

  const canReadOwn = canWallet('WALLET_READ_OWN');
  const canSettleOwn = canWallet('WALLET_SETTLE_OWN');
  const canReadAll = canWallet('WALLET_READ_ALL');
  const parentId = guardian?.id ?? 'none';

  useEffect(() => {
    if (searchParams.get('toast') === 'no-balance') {
      toast.info('Your wallet has no available balance to settle invoices.');
      const next = new URLSearchParams(searchParams);
      next.delete('toast');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const {
    data: overview,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: walletKeys.overview(parentId),
    queryFn: fetchMyWalletOverview,
    enabled: canReadOwn && Boolean(guardian),
    staleTime: 0,
    gcTime: 0,
  });

  if (!canReadOwn) {
    if (canReadAll) {
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow="Wallets"
            title="Guardian wallet"
            description="Your account is configured for staff wallet administration."
          />
          <EmptyState
            title="No personal guardian wallet linked"
            description="Use the Student Wallets directory to inspect guardian balances, credit wallets, or review transaction history."
            action={
              <Button asChild size="sm">
                <Link to="/admin/wallets">Open Student Wallets</Link>
              </Button>
            }
          />
        </div>
      );
    }
    return (
      <WalletAccessDenied
        message="You need a linked guardian wallet to view this page."
        fallbackTo="/"
        fallbackLabel="Back to dashboard"
      />
    );
  }

  if (!guardian && isPlatformAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Guardian Wallet"
          title="My wallet"
          description="Super administrator development preview — no guardian record is attached to this login."
        />
        <EmptyState
          title="No personal guardian wallet linked"
          description="You are signed in as a super administrator. Inspect any family wallet from Student Wallets or check ledger consistency in Wallet Reconciliation."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild size="sm">
                <Link to="/admin/wallets">Open Student Wallets</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/admin/wallets/reconcile">Wallet Reconciliation</Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  if (!guardian) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Guardian Wallet"
          title="My wallet"
          description="Prepaid school fee balance and ledger."
        />
        <EmptyState
          title="No personal guardian wallet linked"
          description="Your super administrator account is not linked to a guardian profile. Open Student Wallets to inspect and manage school guardian balances."
          action={
            <Button asChild size="sm">
              <Link to="/admin/wallets">Open Student Wallets</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Wallet" title="My wallet" description="Loading your balance and recent activity." />
        <LoadingBlock label="Loading wallet overview" />
      </div>
    );
  }

  if (isError || !overview) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Wallet" title="My wallet" description="Prepaid school fee balance and ledger." />
        <Card className="rounded-2xl border-border/80 bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">
              {isError ? getWalletErrorMessage(error) : 'No wallet record was found for your guardian account.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { wallet, guardian: walletGuardian, recent_transactions: recentTransactions } = overview;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Guardian Wallet"
        title="My wallet"
        description={`Prepaid school fee account for ${walletGuardian.first_name} ${walletGuardian.last_name}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => setTopUpAmountDialogOpen(true)}>
              <CreditCard className="h-4 w-4" />
              Top up wallet
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/wallet/transactions">
                <History className="h-4 w-4" />
                All transactions
              </Link>
            </Button>
          </div>
        }
      />

      {noBalanceNotice ? (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>No balance available</AlertTitle>
          <AlertDescription>
            Add funds online via Stripe &amp; Link or through the school bursar before settling invoices from your wallet.
          </AlertDescription>
        </Alert>
      ) : null}

      <WalletBalanceCard
        balanceCents={wallet.balance_cents}
        updatedAt={wallet.updated_at}
        lowBalanceThresholdCents={wallet.low_balance_threshold_cents}
        showSettleCta={canSettleOwn}
        showTopUpCta
        onTopUpClick={() => setTopUpAmountDialogOpen(true)}
        onSettleClick={() => navigate('/wallet/settle')}
        onRefreshClick={() => void refetch()}
        isRefreshing={isFetching}
      />

      <Card className="overflow-hidden rounded-2xl border-border/80 bg-card shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
          <div>
            <CardTitle className="text-base">Recent transactions</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Latest 10 append-only credits and invoice settlements.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/wallet/transactions">
              Full ledger
              <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {recentTransactions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No transactions yet"
                description="Credits and invoice settlements applied to your wallet will appear here."
              />
            </div>
          ) : (
            <div>
              {recentTransactions.slice(0, 10).map((tx) => (
                <TransactionRow
                  key={tx.id}
                  id={tx.id}
                  type={tx.type}
                  amountCents={tx.amount_cents}
                  balanceAfterCents={tx.balance_after_cents}
                  description={tx.description}
                  relatedPaymentId={tx.related_payment_id}
                  createdAt={tx.created_at}
                  onPaymentClick={setSelectedPaymentId}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <WalletPaymentDialog
        paymentId={selectedPaymentId}
        onClose={() => setSelectedPaymentId(null)}
      />

      <Dialog open={topUpAmountDialogOpen} onOpenChange={setTopUpAmountDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Top up family wallet</DialogTitle>
            <DialogDescription>
              Choose or enter an amount in {wallet.currency} to credit your prepaid fee wallet via Link or card.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const major = Number(topUpMajorInput);
              if (!Number.isFinite(major) || major < 1) {
                toast.error('Enter an amount of at least 1.');
                return;
              }
              setTopUpAmountDialogOpen(false);
              setCheckoutTopUpCents(Math.round(major * 100));
            }}
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[1000, 2500, 5000, 10000].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={Number(topUpMajorInput) === preset ? 'default' : 'outline'}
                  onClick={() => setTopUpMajorInput(String(preset))}
                >
                  {formatCurrency(preset, wallet.currency)}
                </Button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wallet-topup-amount">Amount ({wallet.currency})</Label>
              <Input
                id="wallet-topup-amount"
                type="number"
                min={1}
                step="0.01"
                inputMode="decimal"
                value={topUpMajorInput}
                onChange={(event) => setTopUpMajorInput(event.target.value)}
                required
              />
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setTopUpAmountDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                <CreditCard className="h-4 w-4" />
                Continue to checkout
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {checkoutTopUpCents && checkoutTopUpCents > 0 ? (
        <StripeCheckoutDialog
          open={Boolean(checkoutTopUpCents)}
          onOpenChange={(open) => {
            if (!open) setCheckoutTopUpCents(null);
          }}
          tenantId={wallet.tenant_id}
          purpose="WALLET_TOPUP"
          guardianId={wallet.guardian_id}
          amountCents={checkoutTopUpCents}
          email={profile?.email ?? undefined}
          title="Wallet top-up"
          description={`Prepaid credit of ${formatCurrency(checkoutTopUpCents / 100, wallet.currency)} for ${walletGuardian.first_name} ${walletGuardian.last_name}.`}
          onSuccess={() => {
            void queryClient.invalidateQueries({ queryKey: ['wallet'] });
            void refetch();
          }}
        />
      ) : null}
    </div>
  );
}
