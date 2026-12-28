import { useCallback, useEffect, useState } from 'react';
import { loadConnectAndInitialize, type StripeConnectInstance } from '@stripe/connect-js';
import {
  ConnectAccountManagement,
  ConnectAccountOnboarding,
  ConnectComponentsProvider,
  ConnectNotificationBanner,
  ConnectPayments,
  ConnectPayouts,
} from '@stripe/react-connect-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  createStripeConnectAccountSession,
  fetchStripeConnectedAccount,
  fetchStripePaymentOrders,
  provisionStripeConnectedAccount,
  refundStripePaymentOrder,
  syncStripeConnectedAccount,
} from '@/lib/api';
import { formatCurrency, formatDateTime, STRIPE_ORDER_STATUS_LABEL } from '@/lib/format';
import { getStripePublishableKey, hasLiveStripeConfig } from '@/lib/stripe';

const COUNTRY_OPTIONS = [
  { code: 'US', label: 'United States (USD)' },
  { code: 'GB', label: 'United Kingdom (GBP)' },
  { code: 'EU', label: 'European Union (EUR)' },
  { code: 'KE', label: 'Kenya Cross-Border (KES)' },
];

export function ConnectPayoutsPanel({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const [country, setCountry] = useState('US');
  const [connectInstance, setConnectInstance] = useState<StripeConnectInstance | null>(null);
  const [embeddedError, setEmbeddedError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'overview' | 'payments' | 'payouts' | 'settings'>(
    'overview'
  );

  const accountQuery = useQuery({
    queryKey: ['stripe-connect-account', tenantId],
    queryFn: () => fetchStripeConnectedAccount(tenantId),
    enabled: Boolean(tenantId),
  });

  const ordersQuery = useQuery({
    queryKey: ['stripe-payment-orders', tenantId],
    queryFn: () => fetchStripePaymentOrders(tenantId),
    enabled: Boolean(tenantId),
  });

  const provisionMutation = useMutation({
    mutationFn: () => provisionStripeConnectedAccount(tenantId, country),
    onSuccess: () => {
      toast.success('School payout account provisioned.');
      void queryClient.invalidateQueries({ queryKey: ['stripe-connect-account', tenantId] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to provision Stripe Connect account.');
    },
  });

  const syncMutation = useMutation({
    mutationFn: () => syncStripeConnectedAccount(tenantId),
    onSuccess: () => {
      toast.success('Stripe Connect capabilities synchronized.');
      void queryClient.invalidateQueries({ queryKey: ['stripe-connect-account', tenantId] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to sync capabilities.');
    },
  });

  const refundMutation = useMutation({
    mutationFn: (orderId: string) => refundStripePaymentOrder(tenantId, orderId),
    onSuccess: () => {
      toast.success('Refund issued and destination transfer reversed.');
      void queryClient.invalidateQueries({ queryKey: ['stripe-payment-orders', tenantId] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Refund failed.');
    },
  });

  const account = accountQuery.data;
  const orders = ordersQuery.data ?? [];
  const isTransfersActive = account?.transfers_capability_status === 'active';

  const initEmbeddedConnect = useCallback(async () => {
    if (!account || !hasLiveStripeConfig()) return;
    try {
      setEmbeddedError(null);
      const instance = loadConnectAndInitialize({
        publishableKey: getStripePublishableKey(),
        fetchClientSecret: async () => {
          const res = await createStripeConnectAccountSession(tenantId);
          return res.clientSecret;
        },
        appearance: {
          overlays: 'dialog',
          variables: {
            colorPrimary: '#146343',
            fontFamily: 'Outfit, system-ui, sans-serif',
          },
        },
      });
      setConnectInstance(instance);
    } catch (err) {
      setEmbeddedError(err instanceof Error ? err.message : 'Failed to load Connect components.');
    }
  }, [account, tenantId]);

  useEffect(() => {
    if (account && hasLiveStripeConfig() && !connectInstance) {
      void initEmbeddedConnect();
    }
  }, [account, connectInstance, initEmbeddedConnect]);

  if (accountQuery.isLoading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Loading school payout configuration…
        </CardContent>
      </Card>
    );
  }

  if (!account) {
    return (
      <Card className="paper-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="h-5 w-5 text-primary" />
            Activate school payouts with Stripe Connect
          </CardTitle>
          <CardDescription>
            Receive online school fee invoices, wallet top-ups, activity trip payments, and library fines directly into your school bank account.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-xs space-y-1.5">
            <label htmlFor="connect-country" className="text-xs font-medium text-muted-foreground">
              Settlement jurisdiction
            </label>
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger id="connect-country">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COUNTRY_OPTIONS.map((item) => (
                  <SelectItem key={item.code} value={item.code}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            onClick={() => provisionMutation.mutate()}
            disabled={provisionMutation.isPending}
          >
            {provisionMutation.isPending ? 'Creating payout account…' : 'Set up school payouts'}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="paper-surface">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-lg">Stripe Connect Payout Account</CardTitle>
              <StatusBadge
                label={isTransfersActive ? 'Transfers active' : 'Onboarding action required'}
                tone={isTransfersActive ? 'positive' : 'caution'}
              />
            </div>
            <CardDescription className="mt-1">
              Account <span className="font-mono text-xs">{account.stripe_account_id}</span> ·{' '}
              Platform fee {(account.platform_fee_bps / 100).toFixed(2)}% · Currency {account.default_currency}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
          >
            <RefreshCw className={`h-4 w-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
            Sync readiness
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Recipient transfers</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
              {isTransfersActive ? (
                <CheckCircle2 className="h-4 w-4 text-primary" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              )}
              {account.transfers_capability_status}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Verification requirements</p>
            <p className="mt-1 text-sm font-medium text-foreground">{account.requirements_status}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Last synced</p>
            <p className="mt-1 text-sm text-foreground">
              {account.last_synced_at ? formatDateTime(account.last_synced_at) : '—'}
            </p>
          </div>
        </CardContent>
      </Card>

      {connectInstance && hasLiveStripeConfig() ? (
        <ConnectComponentsProvider connectInstance={connectInstance}>
          <div className="space-y-4">
            <ConnectNotificationBanner />

            <div className="flex flex-wrap gap-2">
              {(['overview', 'payments', 'payouts', 'settings'] as const).map((tab) => (
                <Button
                  key={tab}
                  type="button"
                  size="sm"
                  variant={activeSection === tab ? 'default' : 'outline'}
                  onClick={() => setActiveSection(tab)}
                >
                  {tab === 'overview'
                    ? 'Onboarding'
                    : tab === 'payments'
                      ? 'Payments'
                      : tab === 'payouts'
                        ? 'Payouts'
                        : 'Account settings'}
                </Button>
              ))}
            </div>

            <Card>
              <CardContent className="p-4">
                {activeSection === 'overview' ? (
                  <ConnectAccountOnboarding onExit={() => void syncMutation.mutate()} />
                ) : null}
                {activeSection === 'payments' ? <ConnectPayments /> : null}
                {activeSection === 'payouts' ? <ConnectPayouts /> : null}
                {activeSection === 'settings' ? <ConnectAccountManagement /> : null}
              </CardContent>
            </Card>
          </div>
        </ConnectComponentsProvider>
      ) : embeddedError ? (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {embeddedError}
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="h-4 w-4 text-primary" />
              Recent Online Destination Charges & Refunds
            </CardTitle>
            <CardDescription>
              Destination charge receipts settled through Stripe &amp; Link, with reverse-transfer refund support.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {orders.length === 0 ? (
              <p className="px-6 py-8 text-sm text-muted-foreground">
                No online Stripe orders recorded for this school yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y border-border bg-muted/40 text-left text-xs uppercase tracking-[0.12em] text-muted-foreground">
                      <th className="px-4 py-2.5 font-medium">Purpose</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Method</th>
                      <th className="px-4 py-2.5 text-right font-medium">Gross</th>
                      <th className="px-4 py-2.5 text-right font-medium">Platform fee</th>
                      <th className="px-4 py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((ord) => (
                      <tr key={ord.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-3 font-medium text-foreground">{ord.purpose}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            label={STRIPE_ORDER_STATUS_LABEL[ord.status] ?? ord.status}
                            tone={
                              ord.status === 'SUCCEEDED'
                                ? 'positive'
                                : ord.status === 'FAILED' || ord.status === 'DISPUTED'
                                  ? 'critical'
                                  : 'neutral'
                            }
                          />
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {ord.payment_method_type === 'link' ? 'Link' : ord.payment_method_type ?? '—'}
                        </td>
                        <td className="tabular px-4 py-3 text-right font-medium text-foreground">
                          {formatCurrency(ord.gross_amount_cents / 100, ord.currency)}
                        </td>
                        <td className="tabular px-4 py-3 text-right text-muted-foreground">
                          {formatCurrency(ord.application_fee_cents / 100, ord.currency)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {ord.status === 'SUCCEEDED' ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => refundMutation.mutate(ord.id)}
                              disabled={refundMutation.isPending}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Refund
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
