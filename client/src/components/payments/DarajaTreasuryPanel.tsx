import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Link2,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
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
  fetchDarajaMerchantConfig,
  fetchDarajaTreasuryState,
  queryDarajaStkStatus,
  queryDarajaTransactionStatus,
  registerDarajaC2BUrls,
  requestDarajaReversal,
  runDarajaB2CHakikisha,
  saveDarajaMerchantConfig,
  sendDarajaB2CPayout,
  simulateDarajaC2BPayment,
  validateDarajaMobileNumber,
} from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type {
  DarajaB2CCommandId,
  DarajaB2CPurposeCategory,
  DarajaC2BResponseType,
  DarajaMobileValidationResult,
  DarajaShortcodeType,
} from '@/types/types';

function toneForStatus(status: string): 'positive' | 'caution' | 'critical' | 'neutral' {
  if (['SUCCEEDED', 'CONFIRMED', 'COMPLETED', 'ACCEPTED'].includes(status)) return 'positive';
  if (['PENDING', 'ACKNOWLEDGED', 'VALIDATED'].includes(status)) return 'caution';
  if (['FAILED', 'REJECTED', 'REVERSED', 'TIMEOUT'].includes(status)) return 'critical';
  return 'neutral';
}

export function DarajaTreasuryPanel({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'setup-stk' | 'c2b' | 'b2c' | 'ops' | 'mobile'>('setup-stk');

  // Config state
  const [shortcode, setShortcode] = useState('174379');
  const [shortcodeType, setShortcodeType] = useState<DarajaShortcodeType>('PAYBILL');
  const [accountName, setAccountName] = useState('');
  const [c2bHakikishaEnabled, setC2bHakikishaEnabled] = useState(true);
  const [b2cHakikishaEnabled, setB2cHakikishaEnabled] = useState(true);
  const [c2bResponseType, setC2bResponseType] = useState<DarajaC2BResponseType>('Completed');
  const [isEnabled, setIsEnabled] = useState(true);

  // C2B sandbox simulator state
  const [c2bPhone, setC2bPhone] = useState('0712345678');
  const [c2bBillRef, setC2bBillRef] = useState('ADM-2026-001');
  const [c2bAmount, setC2bAmount] = useState('2500');
  const [c2bPayerName, setC2bPayerName] = useState('Grace Wanjiku');
  const [c2bLastResult, setC2bLastResult] = useState<string | null>(null);

  // B2C + Hakikisha state
  const [b2cPhone, setB2cPhone] = useState('');
  const [b2cRecipientName, setB2cRecipientName] = useState('');
  const [b2cCommandId, setB2cCommandId] = useState<DarajaB2CCommandId>('BusinessPayment');
  const [b2cCategory, setB2cCategory] = useState<DarajaB2CPurposeCategory>('SUPPLIER_PAYOUT');
  const [b2cAmount, setB2cAmount] = useState('');
  const [b2cRemarks, setB2cRemarks] = useState('');
  const [b2cOccasion, setB2cOccasion] = useState('');
  const [hakikishaName, setHakikishaName] = useState<string | null>(null);
  const [hakikishaVerifiedForPhone, setHakikishaVerifiedForPhone] = useState<string | null>(null);

  // Transaction Status & Reversal state
  const [statusTxId, setStatusTxId] = useState('');
  const [statusRemarks, setStatusRemarks] = useState('Fee payment verification');
  const [revTxId, setRevTxId] = useState('');
  const [revAmount, setRevAmount] = useState('');
  const [revRemarks, setRevRemarks] = useState('Duplicate Paybill payment reversal');

  // Mobile Validation state
  const [valPhone, setValPhone] = useState('');
  const [valNationalId, setValNationalId] = useState('');
  const [valResult, setValResult] = useState<DarajaMobileValidationResult | null>(null);

  const configQuery = useQuery({
    queryKey: ['daraja-merchant-config', tenantId],
    queryFn: () => fetchDarajaMerchantConfig(tenantId),
    enabled: Boolean(tenantId),
  });

  const treasuryQuery = useQuery({
    queryKey: ['daraja-treasury-state', tenantId],
    queryFn: () => fetchDarajaTreasuryState(tenantId),
    enabled: Boolean(tenantId),
  });

  useEffect(() => {
    const cfg = configQuery.data?.config;
    if (!cfg) return;
    setShortcode(cfg.shortcode);
    setShortcodeType(cfg.shortcode_type);
    setAccountName(cfg.account_name);
    setC2bHakikishaEnabled(cfg.c2b_hakikisha_enabled);
    setB2cHakikishaEnabled(cfg.b2c_hakikisha_enabled);
    setC2bResponseType(cfg.c2b_response_type);
    setIsEnabled(cfg.is_enabled);
  }, [configQuery.data]);

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['daraja-merchant-config', tenantId] });
    void queryClient.invalidateQueries({ queryKey: ['daraja-treasury-state', tenantId] });
  };

  const saveConfigMutation = useMutation({
    mutationFn: () =>
      saveDarajaMerchantConfig({
        tenantId,
        shortcode: shortcode.trim(),
        shortcodeType,
        accountName: accountName.trim(),
        c2bHakikishaEnabled,
        b2cHakikishaEnabled,
        c2bResponseType,
        isEnabled,
      }),
    onSuccess: () => {
      toast.success('Safaricom Daraja Paybill / Till settings saved.');
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to save Daraja settings.');
    },
  });

  const registerUrlsMutation = useMutation({
    mutationFn: () => registerDarajaC2BUrls(tenantId),
    onSuccess: () => {
      toast.success('C2B Validation (Hakikisha) and Confirmation URLs registered with Safaricom.');
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to register C2B URLs.');
    },
  });

  const stkQueryMutation = useMutation({
    mutationFn: (stkRequestId: string) => queryDarajaStkStatus({ stkRequestId }),
    onSuccess: (res) => {
      toast.success(
        res.recovered
          ? 'Pending M-Pesa STK payment recovered and posted to ledger.'
          : `STK Push status: ${res.stkRequest.status}`
      );
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'STK Push query failed.');
    },
  });

  const simulateC2BMutation = useMutation({
    mutationFn: () =>
      simulateDarajaC2BPayment({
        tenantId,
        phoneNumber: c2bPhone.trim(),
        billRefNumber: c2bBillRef.trim(),
        amount: Number(c2bAmount),
        payerName: c2bPayerName.trim(),
      }),
    onSuccess: (res) => {
      setC2bLastResult(`${res.validationResultCode}: ${res.validationResultDesc}`);
      if (res.validationResultCode === '0') {
        toast.success('C2B Paybill receipt accepted by Hakikisha and posted to ledger.');
      } else {
        toast.error(`C2B Hakikisha rejected deposit (${res.validationResultCode}): ${res.validationResultDesc}`);
      }
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'C2B simulation failed.');
    },
  });

  const hakikishaMutation = useMutation({
    mutationFn: () =>
      runDarajaB2CHakikisha({
        tenantId,
        phoneNumber: b2cPhone.trim(),
        remarks: `Verify ${b2cRecipientName.trim() || 'recipient'}`,
      }),
    onSuccess: ({ operation }) => {
      const verified = operation.verified_customer_name ?? operation.result_desc ?? 'Verified';
      setHakikishaName(verified);
      setHakikishaVerifiedForPhone(b2cPhone.trim());
      if (!b2cRecipientName.trim() && operation.verified_customer_name) {
        setB2cRecipientName(operation.verified_customer_name);
      }
      toast.success(`B2C Hakikisha verified subscriber: ${verified}`);
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'B2C Hakikisha verification failed.');
    },
  });

  const sendB2CMutation = useMutation({
    mutationFn: () =>
      sendDarajaB2CPayout({
        tenantId,
        phoneNumber: b2cPhone.trim(),
        recipientName: b2cRecipientName.trim(),
        commandId: b2cCommandId,
        amountCents: Math.round(Number(b2cAmount) * 100),
        remarks: b2cRemarks.trim() || 'School disbursement',
        occasion: b2cOccasion.trim() || undefined,
        purposeCategory: b2cCategory,
        hakikishaVerified: Boolean(hakikishaName && hakikishaVerifiedForPhone === b2cPhone.trim()),
        hakikishaCustomerName: hakikishaName,
      }),
    onSuccess: ({ payout }) => {
      toast.success(
        `B2C ${payout.command_id} sent (${payout.status}) for ${formatCurrency(
          payout.amount_cents / 100,
          payout.currency
        )}.`
      );
      setB2cAmount('');
      setB2cRemarks('');
      setB2cOccasion('');
      setHakikishaName(null);
      setHakikishaVerifiedForPhone(null);
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'B2C disbursement failed.');
    },
  });

  const txStatusMutation = useMutation({
    mutationFn: () =>
      queryDarajaTransactionStatus({
        tenantId,
        transactionId: statusTxId.trim(),
        remarks: statusRemarks.trim(),
      }),
    onSuccess: ({ operation }) => {
      toast.success(operation.result_desc ?? 'Transaction status query submitted.');
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Transaction status query failed.');
    },
  });

  const reversalMutation = useMutation({
    mutationFn: () =>
      requestDarajaReversal({
        tenantId,
        transactionId: revTxId.trim(),
        amount: Number(revAmount),
        remarks: revRemarks.trim(),
      }),
    onSuccess: ({ operation }) => {
      toast.success(operation.result_desc ?? 'Transaction reversal submitted.');
      setRevTxId('');
      setRevAmount('');
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Transaction reversal failed.');
    },
  });

  const validateMobileMutation = useMutation({
    mutationFn: () =>
      validateDarajaMobileNumber({
        tenantId,
        phoneNumber: valPhone.trim(),
        nationalId: valNationalId.trim() || undefined,
      }),
    onSuccess: (res) => {
      setValResult(res);
      toast.success(res.validation.message);
      refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Mobile number validation failed.');
    },
  });

  const state = treasuryQuery.data;
  const stkRequests = state?.stkRequests ?? [];
  const c2bTransactions = state?.c2bTransactions ?? [];
  const b2cPayouts = state?.b2cPayouts ?? [];
  const ops = state?.transactionOps ?? [];

  return (
    <Tabs
      value={subTab}
      onValueChange={(v) => setSubTab(v as 'setup-stk' | 'c2b' | 'b2c' | 'ops' | 'mobile')}
      className="space-y-4"
    >
      <TabsList className="flex-wrap">
        <TabsTrigger value="setup-stk">Setup &amp; STK Push</TabsTrigger>
        <TabsTrigger value="c2b">C2B &amp; Hakikisha</TabsTrigger>
        <TabsTrigger value="b2c">B2C &amp; Hakikisha</TabsTrigger>
        <TabsTrigger value="ops">Status Query &amp; Reversal</TabsTrigger>
        <TabsTrigger value="mobile">Mobile &amp; KYC Validation</TabsTrigger>
      </TabsList>

      {/* 1. Setup & STK Push */}
      <TabsContent value="setup-stk" className="space-y-6">
        <Card className="paper-surface">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Smartphone className="h-5 w-5 text-primary" />
                  Safaricom Daraja · Paybill / Till &amp; STK Push
                </CardTitle>
                <StatusBadge
                  label={isEnabled ? 'Enabled' : 'Disabled'}
                  tone={isEnabled ? 'positive' : 'neutral'}
                />
              </div>
              <CardDescription className="mt-1">
                Configure your school&apos;s Safaricom M-Pesa Paybill or Buy Goods Till shortcode for STK Push, C2B Paybill validation (Hakikisha), and B2C disbursements.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refreshAll}
              disabled={configQuery.isFetching || treasuryQuery.isFetching}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="daraja-shortcode">Safaricom Paybill / Till shortcode</Label>
                <Input
                  id="daraja-shortcode"
                  value={shortcode}
                  onChange={(e) => setShortcode(e.target.value)}
                  placeholder="e.g. 174379"
                  maxLength={12}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="daraja-account-name">Merchant display name</Label>
                <Input
                  id="daraja-account-name"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="e.g. Acacia Ridge Academy"
                  maxLength={120}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="daraja-shortcode-type">Shortcode type</Label>
                <Select
                  value={shortcodeType}
                  onValueChange={(v) => setShortcodeType(v as DarajaShortcodeType)}
                >
                  <SelectTrigger id="daraja-shortcode-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PAYBILL">Paybill (CustomerPayBillOnline)</SelectItem>
                    <SelectItem value="TILL">Buy Goods Till (CustomerBuyGoodsOnline)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="daraja-c2b-response">C2B Validation timeout fallback</Label>
                <Select
                  value={c2bResponseType}
                  onValueChange={(v) => setC2bResponseType(v as DarajaC2BResponseType)}
                >
                  <SelectTrigger id="daraja-c2b-response">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Completed">Completed (Accept if validation times out)</SelectItem>
                    <SelectItem value="Cancelled">Cancelled (Reject if validation times out)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-3">
                <div>
                  <Label htmlFor="daraja-enabled-switch" className="text-sm font-medium">
                    Enable Daraja STK
                  </Label>
                  <p className="text-xs text-muted-foreground">Accept direct M-Pesa Express checkout</p>
                </div>
                <Switch
                  id="daraja-enabled-switch"
                  checked={isEnabled}
                  onCheckedChange={setIsEnabled}
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-3">
                <div>
                  <Label htmlFor="daraja-c2b-hakikisha-switch" className="text-sm font-medium">
                    C2B Hakikisha
                  </Label>
                  <p className="text-xs text-muted-foreground">Reject unknown Admission / Invoice refs</p>
                </div>
                <Switch
                  id="daraja-c2b-hakikisha-switch"
                  checked={c2bHakikishaEnabled}
                  onCheckedChange={setC2bHakikishaEnabled}
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-3">
                <div>
                  <Label htmlFor="daraja-b2c-hakikisha-switch" className="text-sm font-medium">
                    B2C Hakikisha
                  </Label>
                  <p className="text-xs text-muted-foreground">Verify payee name before payout</p>
                </div>
                <Switch
                  id="daraja-b2c-hakikisha-switch"
                  checked={b2cHakikishaEnabled}
                  onCheckedChange={setB2cHakikishaEnabled}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Consumer keys, passkey, initiator password, and callback tokens remain strictly inside server-side Edge Function secrets.
                {configQuery.data?.config?.c2b_registered_at
                  ? ` C2B URLs registered: ${formatDateTime(configQuery.data.config.c2b_registered_at)}.`
                  : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => registerUrlsMutation.mutate()}
                  disabled={registerUrlsMutation.isPending}
                >
                  <Link2 className="h-4 w-4" />
                  {registerUrlsMutation.isPending ? 'Registering URLs…' : 'Register C2B URLs'}
                </Button>
                <Button
                  type="button"
                  onClick={() => saveConfigMutation.mutate()}
                  disabled={saveConfigMutation.isPending}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {saveConfigMutation.isPending ? 'Saving…' : 'Save Daraja settings'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Safaricom STK Push Requests</CardTitle>
            <CardDescription>
              Direct M-Pesa Express requests with synchronous STK Push Query recovery for delayed callbacks.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {stkRequests.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">
                No Safaricom Daraja STK Push requests recorded yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="px-4 py-3 font-medium">Ref</th>
                      <th className="px-4 py-3 font-medium">Purpose</th>
                      <th className="px-4 py-3 font-medium">Phone</th>
                      <th className="px-4 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">M-Pesa receipt</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Query</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stkRequests.map((reqItem) => (
                      <tr key={reqItem.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-3 font-mono text-xs text-foreground">
                          {reqItem.account_reference}
                        </td>
                        <td className="px-4 py-3 text-foreground">{reqItem.purpose}</td>
                        <td className="px-4 py-3 text-muted-foreground">{reqItem.phone_number}</td>
                        <td className="tabular px-4 py-3 text-right font-medium text-foreground">
                          {formatCurrency(reqItem.amount_cents / 100, reqItem.currency)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                          {reqItem.mpesa_receipt_number ?? reqItem.checkout_request_id ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge label={reqItem.status} tone={toneForStatus(reqItem.status)} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={stkQueryMutation.isPending}
                            onClick={() => stkQueryMutation.mutate(reqItem.id)}
                          >
                            <Search className="h-3.5 w-3.5" />
                            STK Query
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* 2. C2B & Hakikisha */}
      <TabsContent value="c2b" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" />
              C2B Hakikisha Validation &amp; Paybill Deposit Simulator
            </CardTitle>
            <CardDescription>
              Incoming Safaricom Paybill deposits pass through ValidationURL first to verify the parent&apos;s Account Reference matches an active student Admission Number or open Invoice before settlement.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="c2b-sim-phone">Payer phone</Label>
                <Input
                  id="c2b-sim-phone"
                  value={c2bPhone}
                  onChange={(e) => setC2bPhone(e.target.value)}
                  placeholder="0712345678"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c2b-sim-ref">Paybill Account / Ref</Label>
                <Input
                  id="c2b-sim-ref"
                  value={c2bBillRef}
                  onChange={(e) => setC2bBillRef(e.target.value)}
                  placeholder="ADM-2026-001 or INV-..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c2b-sim-amount">Amount (KES)</Label>
                <Input
                  id="c2b-sim-amount"
                  type="number"
                  min={1}
                  value={c2bAmount}
                  onChange={(e) => setC2bAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c2b-sim-name">Payer KYC name</Label>
                <Input
                  id="c2b-sim-name"
                  value={c2bPayerName}
                  onChange={(e) => setC2bPayerName(e.target.value)}
                />
              </div>
            </div>

            {c2bLastResult ? (
              <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-foreground">
                Last C2B Hakikisha Validation Response: <span className="font-mono font-medium">{c2bLastResult}</span>
              </div>
            ) : null}

            <Button
              type="button"
              onClick={() => simulateC2BMutation.mutate()}
              disabled={simulateC2BMutation.isPending}
            >
              <Send className="h-4 w-4" />
              {simulateC2BMutation.isPending ? 'Validating C2B Paybill…' : 'Simulate C2B Hakikisha & Confirmation'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">C2B Paybill Receipts &amp; Hakikisha Decisions</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {c2bTransactions.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">
                No C2B Paybill transactions received yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="px-4 py-3 font-medium">TransID</th>
                      <th className="px-4 py-3 font-medium">Bill Ref</th>
                      <th className="px-4 py-3 font-medium">Payer</th>
                      <th className="px-4 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Hakikisha</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c2bTransactions.map((tx) => (
                      <tr key={tx.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-3 font-mono text-xs font-medium text-foreground">
                          {tx.trans_id}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-foreground">
                          {tx.bill_ref_number || '—'}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {[tx.payer_first_name, tx.payer_last_name].filter(Boolean).join(' ') || tx.msisdn}
                        </td>
                        <td className="tabular px-4 py-3 text-right font-medium text-foreground">
                          {formatCurrency(Number(tx.trans_amount), 'KES')}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <StatusBadge
                            label={`${tx.validation_status}${tx.validation_code ? ` (${tx.validation_code})` : ''}`}
                            tone={toneForStatus(tx.validation_status)}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge label={tx.status} tone={toneForStatus(tx.status)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* 3. B2C Disbursements & B2C Hakikisha */}
      <TabsContent value="b2c" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Send className="h-4 w-4 text-primary" />
              M-Pesa B2C v3 Disbursement &amp; B2C Hakikisha Verification
            </CardTitle>
            <CardDescription>
              Verify the subscriber&apos;s KYC name via B2C Hakikisha before sending supplier payments, staff reimbursements, parent refunds, or bursaries. Live B2C Hakikisha requires Safaricom enterprise approval.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="b2c-phone">Recipient M-Pesa mobile</Label>
                <Input
                  id="b2c-phone"
                  value={b2cPhone}
                  onChange={(e) => setB2cPhone(e.target.value)}
                  placeholder="0712345678"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b2c-recipient-name">Recipient name</Label>
                <Input
                  id="b2c-recipient-name"
                  value={b2cRecipientName}
                  onChange={(e) => setB2cRecipientName(e.target.value)}
                  placeholder="e.g. Elimu Stationery Ltd"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b2c-command">B2C CommandID</Label>
                <Select
                  value={b2cCommandId}
                  onValueChange={(v) => setB2cCommandId(v as DarajaB2CCommandId)}
                >
                  <SelectTrigger id="b2c-command">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BusinessPayment">BusinessPayment (Suppliers / Fees refund)</SelectItem>
                    <SelectItem value="SalaryPayment">SalaryPayment (Staff payroll / stipend)</SelectItem>
                    <SelectItem value="PromotionPayment">PromotionPayment (Bursaries / Awards)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b2c-category">Ledger category</Label>
                <Select
                  value={b2cCategory}
                  onValueChange={(v) => setB2cCategory(v as DarajaB2CPurposeCategory)}
                >
                  <SelectTrigger id="b2c-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SUPPLIER_PAYOUT">Supplier payout (5000 Expenses)</SelectItem>
                    <SelectItem value="STAFF_REIMBURSEMENT">Staff reimbursement (5000 Expenses)</SelectItem>
                    <SelectItem value="BURSARY">Bursary grant (5000 Expenses)</SelectItem>
                    <SelectItem value="REFUND">Parent fee refund (4000 Fee Income)</SelectItem>
                    <SelectItem value="OTHER">Other disbursement</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b2c-amount">Amount (KES)</Label>
                <Input
                  id="b2c-amount"
                  type="number"
                  min={10}
                  value={b2cAmount}
                  onChange={(e) => setB2cAmount(e.target.value)}
                  placeholder="1500"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b2c-remarks">Remarks</Label>
                <Input
                  id="b2c-remarks"
                  value={b2cRemarks}
                  onChange={(e) => setB2cRemarks(e.target.value)}
                  placeholder="Science lab supplies"
                  maxLength={100}
                />
              </div>
            </div>

            {hakikishaName ? (
              <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>
                  B2C Hakikisha Confirmed Name: <strong>{hakikishaName}</strong>
                </span>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={hakikishaMutation.isPending || !b2cPhone.trim()}
                onClick={() => hakikishaMutation.mutate()}
              >
                <ShieldCheck className="h-4 w-4" />
                {hakikishaMutation.isPending ? 'Checking Safaricom KYC…' : 'Verify Name (B2C Hakikisha)'}
              </Button>
              <Button
                type="button"
                disabled={
                  sendB2CMutation.isPending ||
                  !b2cPhone.trim() ||
                  !b2cRecipientName.trim() ||
                  !b2cAmount
                }
                onClick={() => sendB2CMutation.mutate()}
              >
                <Send className="h-4 w-4" />
                {sendB2CMutation.isPending ? 'Sending B2C payout…' : 'Send M-Pesa B2C Payout'}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent M-Pesa B2C Disbursements</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {b2cPayouts.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">
                No Safaricom B2C disbursements sent yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="px-4 py-3 font-medium">Conversation ID</th>
                      <th className="px-4 py-3 font-medium">Recipient</th>
                      <th className="px-4 py-3 font-medium">Hakikisha</th>
                      <th className="px-4 py-3 font-medium">Command</th>
                      <th className="px-4 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">M-Pesa Receipt</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b2cPayouts.map((p) => (
                      <tr key={p.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-3 font-mono text-xs text-foreground">
                          {p.originator_conversation_id}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {p.recipient_name}{' '}
                          <span className="text-xs text-muted-foreground">({p.party_b})</span>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            label={p.hakikisha_verified ? 'Verified' : 'Unchecked'}
                            tone={p.hakikisha_verified ? 'positive' : 'neutral'}
                          />
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{p.command_id}</td>
                        <td className="tabular px-4 py-3 text-right font-medium text-foreground">
                          {formatCurrency(p.amount_cents / 100, p.currency)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                          {p.transaction_id ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge label={p.status} tone={toneForStatus(p.status)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* 4. Transaction Status Query & Reversal */}
      <TabsContent value="ops" className="space-y-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Search className="h-4 w-4 text-primary" />
                Transaction Status Query
              </CardTitle>
              <CardDescription>
                Verify the authentic status of any M-Pesa receipt ID (C2B, B2C, or STK) directly on Safaricom Daraja.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="daraja-tx-status-id">M-Pesa Transaction ID / Receipt</Label>
                <Input
                  id="daraja-tx-status-id"
                  value={statusTxId}
                  onChange={(e) => setStatusTxId(e.target.value)}
                  placeholder="e.g. RKL5102938 or C2B0000001"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="daraja-tx-status-remarks">Audit remarks</Label>
                <Input
                  id="daraja-tx-status-remarks"
                  value={statusRemarks}
                  onChange={(e) => setStatusRemarks(e.target.value)}
                />
              </div>
              <Button
                type="button"
                disabled={txStatusMutation.isPending || !statusTxId.trim()}
                onClick={() => txStatusMutation.mutate()}
              >
                <Search className="h-4 w-4" />
                {txStatusMutation.isPending ? 'Querying Daraja…' : 'Query Transaction Status'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <RotateCcw className="h-4 w-4 text-destructive" />
                M-Pesa Transaction Reversal
              </CardTitle>
              <CardDescription>
                Reverse an erroneous or duplicate C2B/STK deposit and automatically post a balanced reversal journal adjustment.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="daraja-rev-id">Receipt ID to reverse</Label>
                  <Input
                    id="daraja-rev-id"
                    value={revTxId}
                    onChange={(e) => setRevTxId(e.target.value)}
                    placeholder="e.g. C2B0000001"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="daraja-rev-amount">Reversal amount (KES)</Label>
                  <Input
                    id="daraja-rev-amount"
                    type="number"
                    min={1}
                    value={revAmount}
                    onChange={(e) => setRevAmount(e.target.value)}
                    placeholder="2500"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="daraja-rev-remarks">Reversal reason</Label>
                <Input
                  id="daraja-rev-remarks"
                  value={revRemarks}
                  onChange={(e) => setRevRemarks(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="destructive"
                disabled={reversalMutation.isPending || !revTxId.trim() || !revAmount}
                onClick={() => reversalMutation.mutate()}
              >
                <ShieldAlert className="h-4 w-4" />
                {reversalMutation.isPending ? 'Submitting Reversal…' : 'Request M-Pesa Reversal'}
              </Button>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daraja Operational Queries &amp; Reversal Log</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {ops.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">
                No Transaction Status, Reversal, or Validation operations recorded yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="px-4 py-3 font-medium">Operation</th>
                      <th className="px-4 py-3 font-medium">Target</th>
                      <th className="px-4 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Result</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ops.map((op) => (
                      <tr key={op.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-3 font-mono text-xs font-medium text-foreground">
                          {op.operation_type}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                          {op.target_transaction_id ?? op.target_msisdn ?? '—'}
                        </td>
                        <td className="tabular px-4 py-3 text-right text-foreground">
                          {op.amount != null ? formatCurrency(Number(op.amount), 'KES') : '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {op.verified_customer_name ?? op.result_desc ?? 'Pending'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge label={op.status} tone={toneForStatus(op.status)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* 5. Mobile & KYC Validation */}
      <TabsContent value="mobile" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PhoneCall className="h-4 w-4 text-primary" />
              Kenyan Mobile Number &amp; Safaricom KYC ID Validation
            </CardTitle>
            <CardDescription>
              Normalize phone numbers into E.164 254 format, identify the carrier prefix, and optionally match a guardian or supplier National ID against Safaricom KYC records (restricted enterprise Daraja permission).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="daraja-val-phone">Mobile number to validate</Label>
                <Input
                  id="daraja-val-phone"
                  value={valPhone}
                  onChange={(e) => setValPhone(e.target.value)}
                  placeholder="0712345678 or 254712345678"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="daraja-val-id">National ID (optional KYC match)</Label>
                <Input
                  id="daraja-val-id"
                  value={valNationalId}
                  onChange={(e) => setValNationalId(e.target.value)}
                  placeholder="e.g. 29481023"
                />
              </div>
            </div>

            {valResult ? (
              <div className="rounded-lg border border-border bg-muted/20 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={valResult.validation.carrierName}
                    tone={valResult.validation.carrierName === 'Safaricom' ? 'positive' : 'caution'}
                  />
                  <span className="font-mono text-xs text-foreground">
                    {valResult.validation.normalizedMsisdn}
                  </span>
                  {valResult.validation.kycMatched !== null ? (
                    <StatusBadge
                      label={valResult.validation.kycMatched ? 'ID Matched' : 'ID Mismatch'}
                      tone={valResult.validation.kycMatched ? 'positive' : 'critical'}
                    />
                  ) : null}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{valResult.validation.message}</p>
              </div>
            ) : null}

            <Button
              type="button"
              disabled={validateMobileMutation.isPending || !valPhone.trim()}
              onClick={() => validateMobileMutation.mutate()}
            >
              <PhoneCall className="h-4 w-4" />
              {validateMobileMutation.isPending ? 'Validating number…' : 'Validate Mobile Number'}
            </Button>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
