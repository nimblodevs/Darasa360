import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw, Search, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { JengaEodReconciliationPanel } from '@/components/payments/JengaEodReconciliationPanel';
import { JengaPesaLinkPanel } from '@/components/payments/JengaPesaLinkPanel';
import {
  JengaTransactionLookupPanel,
  JengaTransactionQueryDialog,
} from '@/components/payments/JengaTransactionQueryDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  fetchJengaMerchantConfig,
  fetchJengaPaymentRequests,
  saveJengaMerchantConfig,
} from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { JengaPaymentStatus, JengaTelco } from '@/types/types';

const STATUS_BADGE_MAP: Record<
  JengaPaymentStatus,
  { label: string; tone: 'neutral' | 'caution' | 'positive' | 'critical' }
> = {
  PENDING: { label: 'Pending', tone: 'neutral' },
  ACKNOWLEDGED: { label: 'Awaiting PIN', tone: 'caution' },
  SUCCEEDED: { label: 'Settled', tone: 'positive' },
  FAILED: { label: 'Failed', tone: 'critical' },
  CANCELED: { label: 'Canceled', tone: 'neutral' },
};

export function JengaConfigPanel({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'stk-setup' | 'pesalink' | 'reconciliation' | 'lookup'>(
    'stk-setup'
  );
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [countryCode, setCountryCode] = useState('KE');
  const [defaultTelco, setDefaultTelco] = useState<JengaTelco>('Safaricom');
  const [isEnabled, setIsEnabled] = useState(true);
  const [verifyRef, setVerifyRef] = useState<string | null>(null);

  const configQuery = useQuery({
    queryKey: ['jenga-merchant-config', tenantId],
    queryFn: () => fetchJengaMerchantConfig(tenantId),
    enabled: Boolean(tenantId),
  });

  const requestsQuery = useQuery({
    queryKey: ['jenga-payment-requests', tenantId],
    queryFn: () => fetchJengaPaymentRequests(tenantId),
    enabled: Boolean(tenantId),
  });

  useEffect(() => {
    const cfg = configQuery.data?.config;
    if (!cfg) return;
    setAccountNumber(cfg.account_number);
    setAccountName(cfg.account_name);
    setCountryCode(cfg.country_code);
    setDefaultTelco(cfg.default_telco);
    setIsEnabled(cfg.is_enabled);
  }, [configQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      saveJengaMerchantConfig({
        tenantId,
        accountNumber: accountNumber.trim(),
        accountName: accountName.trim(),
        countryCode: countryCode.trim().toUpperCase() || 'KE',
        defaultTelco,
        isEnabled,
      }),
    onSuccess: () => {
      toast.success('Jenga M-Pesa settlement configuration saved.');
      void queryClient.invalidateQueries({ queryKey: ['jenga-merchant-config', tenantId] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to save Jenga configuration.');
    },
  });

  const requests = requestsQuery.data ?? [];

  if (configQuery.isLoading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Loading Jenga M-Pesa settlement configuration…
        </CardContent>
      </Card>
    );
  }

  return (
    <Tabs
      value={subTab}
      onValueChange={(value) =>
        setSubTab(value as 'stk-setup' | 'pesalink' | 'reconciliation' | 'lookup')
      }
      className="space-y-4"
    >
      <TabsList>
        <TabsTrigger value="stk-setup">STK/USSD Setup</TabsTrigger>
        <TabsTrigger value="pesalink">PesaLink Payouts</TabsTrigger>
        <TabsTrigger value="reconciliation">EOD Reconciliation</TabsTrigger>
        <TabsTrigger value="lookup">Transaction Lookup</TabsTrigger>
      </TabsList>

      <TabsContent value="stk-setup" className="space-y-6">
        <Card className="paper-surface">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Smartphone className="h-5 w-5 text-primary" />
                  Jenga API · M-Pesa STK &amp; USSD Settlement
                </CardTitle>
                <StatusBadge
                  label={isEnabled ? 'Enabled' : 'Disabled'}
                  tone={isEnabled ? 'positive' : 'neutral'}
                />
              </div>
              <CardDescription className="mt-1">
                Configure the Equity Bank settlement account for Jenga API v3 account-based M-Pesa STK and USSD push collections.
              </CardDescription>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void configQuery.refetch();
                void requestsQuery.refetch();
              }}
              disabled={configQuery.isFetching || requestsQuery.isFetching}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="jenga-account-number">Equity settlement account number</Label>
                <Input
                  id="jenga-account-number"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="e.g. 0170194290581"
                  maxLength={32}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jenga-account-name">Merchant display name</Label>
                <Input
                  id="jenga-account-name"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="e.g. Acacia Ridge Academy"
                  maxLength={120}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jenga-country-code">Country code</Label>
                <Input
                  id="jenga-country-code"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                  placeholder="KE"
                  maxLength={2}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jenga-default-telco">Default mobile network</Label>
                <Select
                  value={defaultTelco}
                  onValueChange={(value) => setDefaultTelco(value as JengaTelco)}
                >
                  <SelectTrigger id="jenga-default-telco">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Safaricom">Safaricom (M-Pesa)</SelectItem>
                    <SelectItem value="Airtel">Airtel Money</SelectItem>
                    <SelectItem value="Equitel">Equitel</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="jenga-enabled-switch" className="text-sm font-medium text-foreground">
                  Accept M-Pesa STK/USSD payments
                </Label>
                <p className="text-xs text-muted-foreground">
                  Parents can settle invoices, prepaid wallets, trip fees, and library fines from their phone.
                </p>
              </div>
              <Switch
                id="jenga-enabled-switch"
                checked={isEnabled}
                onCheckedChange={setIsEnabled}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Jenga API key, merchant code, consumer secret, and RSA signing key are managed exclusively in server-side Edge Function secrets.
              </p>
              <Button
                type="button"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
              >
                <CheckCircle2 className="h-4 w-4" />
                {saveMutation.isPending ? 'Saving…' : 'Save Jenga settings'}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent M-Pesa STK &amp; USSD collections</CardTitle>
            <CardDescription>
              Real-time Jenga webhook settlement status, telco confirmation references, and live gateway verification.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {requests.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">
                No Jenga M-Pesa payment requests recorded for this school yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="px-4 py-3 font-medium">Ref</th>
                      <th className="px-4 py-3 font-medium">Purpose</th>
                      <th className="px-4 py-3 font-medium">Mobile / Telco</th>
                      <th className="px-4 py-3 font-medium text-right">Amount</th>
                      <th className="px-4 py-3 font-medium">M-Pesa receipt</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Created</th>
                      <th className="px-4 py-3 text-right font-medium">Verify</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((reqItem) => {
                      const badge = STATUS_BADGE_MAP[reqItem.status] ?? {
                        label: reqItem.status,
                        tone: 'neutral' as const,
                      };
                      const lookupRef = reqItem.telco_reference ?? reqItem.payment_ref;
                      return (
                        <tr key={reqItem.id} className="border-b border-border/60 last:border-0">
                          <td className="px-4 py-3 font-mono text-xs font-medium text-foreground">
                            {reqItem.payment_ref}
                          </td>
                          <td className="px-4 py-3 text-foreground">{reqItem.purpose}</td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {reqItem.mobile_number} · {reqItem.telco} ({reqItem.push_type})
                          </td>
                          <td className="tabular px-4 py-3 text-right font-medium text-foreground">
                            {formatCurrency(reqItem.amount_cents / 100, reqItem.currency)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                            {reqItem.telco_reference ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={badge.label} tone={badge.tone} />
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {formatDateTime(reqItem.created_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setVerifyRef(lookupRef)}
                            >
                              <Search className="h-3.5 w-3.5" />
                              Verify
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="pesalink">
        <JengaPesaLinkPanel tenantId={tenantId} />
      </TabsContent>

      <TabsContent value="reconciliation">
        <JengaEodReconciliationPanel tenantId={tenantId} />
      </TabsContent>

      <TabsContent value="lookup">
        <JengaTransactionLookupPanel
          tenantId={tenantId}
          onRecovered={() => {
            void queryClient.invalidateQueries({ queryKey: ['jenga-payment-requests', tenantId] });
            void queryClient.invalidateQueries({
              queryKey: ['jenga-reconciliation-runs', tenantId],
            });
          }}
        />
      </TabsContent>

      <JengaTransactionQueryDialog
        open={Boolean(verifyRef)}
        onOpenChange={(open) => {
          if (!open) setVerifyRef(null);
        }}
        tenantId={tenantId}
        initialReference={verifyRef ?? ''}
        onRecovered={() => {
          void queryClient.invalidateQueries({ queryKey: ['jenga-payment-requests', tenantId] });
        }}
      />
    </Tabs>
  );
}
