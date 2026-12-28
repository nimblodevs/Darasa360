import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Building2, RefreshCw, Search, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { JengaTransactionQueryDialog } from '@/components/payments/JengaTransactionQueryDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  fetchJengaPesaLinkTransfers,
  sendJengaPesaLinkToBank,
  sendJengaPesaLinkToMobile,
} from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { formatJengaBankLabel, JENGA_PESALINK_BANKS } from '@/lib/jenga-banks';
import type {
  JengaPesaLinkDestinationType,
  JengaPesaLinkPurposeCategory,
  JengaPesaLinkStatus,
} from '@/types/types';

const STATUS_BADGE: Record<
  JengaPesaLinkStatus,
  { label: string; tone: 'neutral' | 'caution' | 'positive' | 'critical' }
> = {
  PENDING: { label: 'Pending', tone: 'caution' },
  SUCCEEDED: { label: 'Settled', tone: 'positive' },
  FAILED: { label: 'Failed', tone: 'critical' },
};

const PURPOSE_LABELS: Record<JengaPesaLinkPurposeCategory, string> = {
  SUPPLIER_PAYOUT: 'Supplier payout',
  REFUND: 'Parent / student refund',
  STAFF_REIMBURSEMENT: 'Staff reimbursement',
  INTERNAL_SWEEP: 'Internal bank sweep',
  OTHER: 'Other disbursement',
};

function isValidKenyanMobile(raw: string): boolean {
  const cleaned = raw.replace(/[\s\-()+]/g, '');
  return (
    /^0[17]\d{8}$/.test(cleaned) ||
    /^254[17]\d{8}$/.test(cleaned) ||
    /^[17]\d{8}$/.test(cleaned)
  );
}

export function JengaPesaLinkPanel({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const [destinationType, setDestinationType] = useState<JengaPesaLinkDestinationType>('BANK');
  const [destinationName, setDestinationName] = useState('');
  const [destinationBankCode, setDestinationBankCode] = useState('01');
  const [destinationAccountNumber, setDestinationAccountNumber] = useState('');
  const [destinationMobileNumber, setDestinationMobileNumber] = useState('');
  const [amountKes, setAmountKes] = useState('');
  const [purposeCategory, setPurposeCategory] =
    useState<JengaPesaLinkPurposeCategory>('SUPPLIER_PAYOUT');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [verifyRef, setVerifyRef] = useState<string | null>(null);

  const transfersQuery = useQuery({
    queryKey: ['jenga-pesalink-transfers', tenantId],
    queryFn: () => fetchJengaPesaLinkTransfers(tenantId),
    enabled: Boolean(tenantId),
  });

  const sendMutation = useMutation({
    mutationFn: async () => {
      const parsedAmount = Number(amountKes);
      const amountCents = Math.round(parsedAmount * 100);
      if (!Number.isFinite(parsedAmount) || amountCents < 100) {
        throw new Error('Enter a valid transfer amount of at least KES 1.00.');
      }
      if (destinationName.trim().length < 2) {
        throw new Error('Enter a valid recipient name (at least 2 characters).');
      }
      if (!/^[A-Za-z0-9]{2,16}$/.test(destinationBankCode.trim())) {
        throw new Error('Destination bank code must be 2–16 alphanumeric characters.');
      }
      if (description.trim().length < 2) {
        throw new Error('Enter a clear payment narration.');
      }

      if (destinationType === 'BANK') {
        const acct = destinationAccountNumber.trim();
        if (!/^[A-Za-z0-9]{4,32}$/.test(acct)) {
          throw new Error('Recipient bank account number must be 4–32 alphanumeric characters.');
        }
        return sendJengaPesaLinkToBank({
          tenantId,
          destinationName: destinationName.trim(),
          destinationBankCode: destinationBankCode.trim(),
          destinationAccountNumber: acct,
          amountCents,
          description: description.trim(),
          purposeCategory,
          idempotencyKey,
        });
      }

      if (!isValidKenyanMobile(destinationMobileNumber)) {
        throw new Error(
          'Enter a valid Kenyan mobile number for PesaLink (for example 0722000000 or 254722000000).'
        );
      }

      return sendJengaPesaLinkToMobile({
        tenantId,
        destinationName: destinationName.trim(),
        destinationBankCode: destinationBankCode.trim(),
        destinationMobileNumber: destinationMobileNumber.trim(),
        amountCents,
        description: description.trim(),
        purposeCategory,
        idempotencyKey,
      });
    },
    onSuccess: (transfer) => {
      setFormError(null);
      toast.success(
        `PesaLink transfer ${transfer.transfer_reference} sent and posted to the general ledger.`
      );
      setDestinationName('');
      setDestinationAccountNumber('');
      setDestinationMobileNumber('');
      setAmountKes('');
      setDescription('');
      setIdempotencyKey(crypto.randomUUID());
      void queryClient.invalidateQueries({ queryKey: ['jenga-pesalink-transfers', tenantId] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Unable to send PesaLink transfer.';
      setFormError(msg);
      toast.error(msg);
    },
  });

  const transfers = transfersQuery.data ?? [];
  const selectedPresetMatch = JENGA_PESALINK_BANKS.some(
    (b) => b.code === destinationBankCode || b.altCode === destinationBankCode
  );

  return (
    <div className="space-y-6">
      <Card className="paper-surface">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ArrowUpRight className="h-5 w-5 text-primary" />
              Jenga API · PesaLink Outbound Payouts &amp; Sweeps
            </CardTitle>
            <CardDescription className="mt-1">
              Disburse supplier payments, parent refunds, staff reimbursements, or internal bank sweeps directly from the school&apos;s Equity settlement account.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/30 p-1">
            <Button
              type="button"
              size="sm"
              variant={destinationType === 'BANK' ? 'default' : 'ghost'}
              onClick={() => {
                setDestinationType('BANK');
                setFormError(null);
              }}
            >
              <Building2 className="h-4 w-4" />
              PesaLink to Bank
            </Button>
            <Button
              type="button"
              size="sm"
              variant={destinationType === 'MOBILE' ? 'default' : 'ghost'}
              onClick={() => {
                setDestinationType('MOBILE');
                setFormError(null);
              }}
            >
              <Smartphone className="h-4 w-4" />
              PesaLink to Mobile
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError(null);
              sendMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pesalink-recipient-name">Recipient name</Label>
                <Input
                  id="pesalink-recipient-name"
                  value={destinationName}
                  onChange={(e) => setDestinationName(e.target.value)}
                  placeholder="e.g. TextBook Centre Ltd or Amina Hassan"
                  maxLength={120}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pesalink-bank-select">Destination bank</Label>
                <select
                  id="pesalink-bank-select"
                  value={selectedPresetMatch ? destinationBankCode : 'CUSTOM'}
                  onChange={(e) => {
                    if (e.target.value !== 'CUSTOM') {
                      setDestinationBankCode(e.target.value);
                    }
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {JENGA_PESALINK_BANKS.map((bank) => (
                    <option key={bank.code} value={bank.code}>
                      {bank.name} ({bank.code})
                    </option>
                  ))}
                  {!selectedPresetMatch ? <option value="CUSTOM">Custom bank code</option> : null}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pesalink-bank-code">PesaLink bank code</Label>
                <Input
                  id="pesalink-bank-code"
                  value={destinationBankCode}
                  onChange={(e) => setDestinationBankCode(e.target.value.trim())}
                  placeholder="e.g. 01 or 40401000"
                  maxLength={16}
                />
              </div>

              {destinationType === 'BANK' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="pesalink-account-number">Recipient bank account number</Label>
                  <Input
                    id="pesalink-account-number"
                    value={destinationAccountNumber}
                    onChange={(e) => setDestinationAccountNumber(e.target.value)}
                    placeholder="e.g. 1102938475610"
                    maxLength={32}
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="pesalink-mobile-number">Recipient mobile number</Label>
                  <Input
                    id="pesalink-mobile-number"
                    value={destinationMobileNumber}
                    onChange={(e) => setDestinationMobileNumber(e.target.value)}
                    placeholder="e.g. 0722000000"
                    maxLength={20}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="pesalink-amount-kes">Amount (KES)</Label>
                <Input
                  id="pesalink-amount-kes"
                  type="number"
                  step="0.01"
                  min="1"
                  max="999999"
                  value={amountKes}
                  onChange={(e) => setAmountKes(e.target.value)}
                  placeholder="e.g. 1500"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pesalink-purpose">Ledger posting category</Label>
                <select
                  id="pesalink-purpose"
                  value={purposeCategory}
                  onChange={(e) => setPurposeCategory(e.target.value as JengaPesaLinkPurposeCategory)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {(Object.keys(PURPOSE_LABELS) as JengaPesaLinkPurposeCategory[]).map((key) => (
                    <option key={key} value={key}>
                      {PURPOSE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="pesalink-description">Description / narration</Label>
                <Input
                  id="pesalink-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Term 2 science laboratory supplies settlement"
                  maxLength={240}
                />
              </div>
            </div>

            {formError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {formError}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Successful PesaLink disbursements automatically post a balanced double-entry journal crediting M-Pesa/Equity Clearing (1020).
              </p>
              <Button type="submit" disabled={sendMutation.isPending}>
                <ArrowUpRight className="h-4 w-4" />
                {sendMutation.isPending
                  ? 'Sending PesaLink…'
                  : destinationType === 'BANK'
                    ? 'Send PesaLink to Bank'
                    : 'Send PesaLink to Mobile'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Recent PesaLink remittances</CardTitle>
            <CardDescription>
              Outbound bank &amp; mobile transfers with RSA-SHA256 verification and automatic ledger journal links.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void transfersQuery.refetch()}
            disabled={transfersQuery.isFetching}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {transfers.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No PesaLink outbound transfers have been initiated yet.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Transfer ref</th>
                    <th className="px-4 py-3 font-medium">Recipient &amp; destination</th>
                    <th className="px-4 py-3 font-medium">Purpose</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Verify</th>
                  </tr>
                </thead>
                <tbody>
                  {transfers.map((tr) => {
                    const badge = STATUS_BADGE[tr.status] ?? {
                      label: tr.status,
                      tone: 'neutral' as const,
                    };
                    const target =
                      tr.destination_type === 'BANK'
                        ? tr.destination_account_number
                        : tr.destination_mobile_number;
                    return (
                      <tr key={tr.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-3 font-mono text-xs font-medium text-foreground">
                          <div>{tr.transfer_reference}</div>
                          {tr.jenga_transaction_id ? (
                            <div className="text-[11px] text-muted-foreground">
                              Tx {tr.jenga_transaction_id}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">{tr.destination_name}</div>
                          <div className="text-xs text-muted-foreground">
                            {tr.destination_type} · {formatJengaBankLabel(tr.destination_bank_code)} ·{' '}
                            <span className="font-mono">{target ?? '—'}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          <div>{PURPOSE_LABELS[tr.purpose_category] ?? tr.purpose_category}</div>
                          <div className="max-w-xs truncate text-foreground">{tr.description}</div>
                        </td>
                        <td className="tabular px-4 py-3 text-right font-medium text-foreground">
                          {formatCurrency(tr.amount_cents / 100, tr.currency)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge label={badge.label} tone={badge.tone} />
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {formatDateTime(tr.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setVerifyRef(tr.transfer_reference)}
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

      <JengaTransactionQueryDialog
        open={Boolean(verifyRef)}
        onOpenChange={(open) => {
          if (!open) setVerifyRef(null);
        }}
        tenantId={tenantId}
        initialReference={verifyRef ?? ''}
      />
    </div>
  );
}
