import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileSearch, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { queryJengaTransactionDetails } from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { JengaTransactionQueryResult } from '@/types/types';

const REF_REGEX = /^[A-Za-z0-9_.-]{3,64}$/;

interface JengaTransactionLookupPanelProps {
  tenantId: string;
  initialReference?: string;
  autoQueryOnMount?: boolean;
  compact?: boolean;
  onRecovered?: () => void;
}

export function JengaTransactionLookupPanel({
  tenantId,
  initialReference = '',
  autoQueryOnMount = false,
  compact = false,
  onRecovered,
}: JengaTransactionLookupPanelProps) {
  const [referenceInput, setReferenceInput] = useState(initialReference);
  const [isPending, setIsPending] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [result, setResult] = useState<JengaTransactionQueryResult | null>(null);

  useEffect(() => {
    setReferenceInput(initialReference);
    setValidationError(null);
    setResult(null);
  }, [initialReference]);

  const runLookup = useCallback(
    async (rawRef: string) => {
      const trimmed = rawRef.trim();
      if (!REF_REGEX.test(trimmed)) {
        setValidationError('Enter a valid transaction reference (3–64 letters, digits, or - . _).');
        return;
      }
      if (!tenantId) {
        setValidationError('Select a school tenant first.');
        return;
      }
      setValidationError(null);
      setIsPending(true);
      try {
        const data = await queryJengaTransactionDetails(tenantId, trimmed);
        setResult(data);
        if (data.autoReconciled) {
          toast.success('Pending M-Pesa STK payment verified and settled to the ledger.');
          onRecovered?.();
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to query Jenga transaction details.';
        setValidationError(msg);
      } finally {
        setIsPending(false);
      }
    },
    [tenantId, onRecovered]
  );

  useEffect(() => {
    if (autoQueryOnMount && tenantId && REF_REGEX.test(initialReference.trim())) {
      void runLookup(initialReference);
    }
    // Intentionally trigger only when dialog/mount target changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoQueryOnMount, initialReference, tenantId]);

  const gateway = result?.gateway;
  const isGatewaySuccess =
    Boolean(gateway) &&
    (Number(gateway?.stateCode) === 2 || String(gateway?.state ?? '').toLowerCase() === 'success');

  const content = (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runLookup(referenceInput);
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="jenga-tx-ref-input">Transaction or M-Pesa reference</Label>
          <Input
            id="jenga-tx-ref-input"
            value={referenceInput}
            onChange={(e) => {
              setReferenceInput(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="e.g. MPESA-9041K, 707700000001, or STK..."
            maxLength={64}
          />
        </div>
        <Button type="submit" disabled={isPending || !tenantId}>
          {isPending ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          {isPending ? 'Querying…' : 'Query Jenga'}
        </Button>
      </form>

      {validationError ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {validationError}
        </div>
      ) : null}

      {result ? (
        <div className="space-y-4">
          {result.autoReconciled ? (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Auto-reconciled pending payment</p>
                <p>
                  Jenga confirmed this transaction succeeded. The pending STK push has been marked settled and posted to the general ledger.
                </p>
              </div>
            </div>
          ) : null}

          <div className="rounded-lg border border-border bg-muted/20 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                  Live Jenga Gateway Response
                </p>
                <p className="font-mono text-sm font-semibold text-foreground">
                  {gateway?.transactionReference || result.reference}
                </p>
              </div>
              <StatusBadge
                label={gateway?.state || (isGatewaySuccess ? 'Success' : 'Failed')}
                tone={isGatewaySuccess ? 'positive' : 'critical'}
              />
            </div>

            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Amount</dt>
                <dd className="tabular font-medium text-foreground">
                  {gateway?.amount !== undefined
                    ? formatCurrency(Number(gateway.amount), 'KES')
                    : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Gateway Charge</dt>
                <dd className="tabular font-medium text-foreground">
                  {gateway?.charge !== undefined
                    ? formatCurrency(Number(gateway.charge), 'KES')
                    : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Service / Biller</dt>
                <dd className="text-foreground">
                  {gateway?.serviceName || '—'}
                  {gateway?.biller ? ` · ${gateway.biller}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">State / Code</dt>
                <dd className="font-mono text-xs text-foreground">
                  stateCode {gateway?.stateCode ?? '—'} · code {gateway?.code ?? '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Gateway Message</dt>
                <dd className="text-foreground">{gateway?.message || '—'}</dd>
              </div>
              {gateway?.dateCreated ? (
                <div className="sm:col-span-3">
                  <dt className="text-xs text-muted-foreground">Gateway Timestamp</dt>
                  <dd className="text-xs text-muted-foreground">
                    {formatDateTime(gateway.dateCreated)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="rounded-lg border border-border p-4">
            <p className="mb-2 text-xs uppercase tracking-[0.14em] text-muted-foreground">
              Darasa360° Ledger Correlation
            </p>
            {!result.matchedStkRequest &&
            !result.matchedPesaLinkTransfer &&
            !result.matchedFeePayment ? (
              <p className="text-sm text-muted-foreground">
                No matching local STK request, PesaLink transfer, or fee receipt was found for reference{' '}
                <span className="font-mono text-foreground">{result.reference}</span>.
              </p>
            ) : (
              <div className="space-y-3 text-sm">
                {result.matchedStkRequest ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/30 px-3 py-2">
                    <div>
                      <p className="font-medium text-foreground">
                        M-Pesa STK/USSD Push · {result.matchedStkRequest.purpose}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {result.matchedStkRequest.payment_ref} · {result.matchedStkRequest.mobile_number}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular font-medium">
                        {formatCurrency(
                          result.matchedStkRequest.amount_cents / 100,
                          result.matchedStkRequest.currency
                        )}
                      </span>
                      <StatusBadge
                        label={result.matchedStkRequest.status}
                        tone={
                          result.matchedStkRequest.status === 'SUCCEEDED'
                            ? 'positive'
                            : result.matchedStkRequest.status === 'FAILED'
                              ? 'critical'
                              : 'caution'
                        }
                      />
                    </div>
                  </div>
                ) : null}

                {result.matchedPesaLinkTransfer ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/30 px-3 py-2">
                    <div>
                      <p className="font-medium text-foreground">
                        PesaLink ({result.matchedPesaLinkTransfer.destination_type}) ·{' '}
                        {result.matchedPesaLinkTransfer.destination_name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {result.matchedPesaLinkTransfer.transfer_reference}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular font-medium">
                        {formatCurrency(
                          result.matchedPesaLinkTransfer.amount_cents / 100,
                          result.matchedPesaLinkTransfer.currency
                        )}
                      </span>
                      <StatusBadge
                        label={result.matchedPesaLinkTransfer.status}
                        tone={
                          result.matchedPesaLinkTransfer.status === 'SUCCEEDED'
                            ? 'positive'
                            : result.matchedPesaLinkTransfer.status === 'FAILED'
                              ? 'critical'
                              : 'caution'
                        }
                      />
                    </div>
                  </div>
                ) : null}

                {result.matchedFeePayment ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/30 px-3 py-2">
                    <div>
                      <p className="font-medium text-foreground">
                        Fee Receipt · {result.matchedFeePayment.method}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        Ref: {result.matchedFeePayment.reference ?? '—'} · Paid{' '}
                        {formatDateTime(result.matchedFeePayment.paid_at)}
                      </p>
                    </div>
                    <span className="tabular font-medium">
                      {formatCurrency(result.matchedFeePayment.amount, 'KES')}
                    </span>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );

  if (compact) return content;

  return (
    <Card className="paper-surface">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <FileSearch className="h-5 w-5 text-primary" />
          Jenga Transaction Status Lookup
        </CardTitle>
        <CardDescription>
          Query Equity Jenga API v3 in real time by transaction, M-Pesa, or PesaLink reference and automatically recover pending STK settlements.
        </CardDescription>
      </CardHeader>
      <CardContent>{content}</CardContent>
    </Card>
  );
}

interface JengaTransactionQueryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  initialReference?: string;
  onRecovered?: () => void;
}

export function JengaTransactionQueryDialog({
  open,
  onOpenChange,
  tenantId,
  initialReference = '',
  onRecovered,
}: JengaTransactionQueryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSearch className="h-5 w-5 text-primary" />
            Verify Transaction on Jenga
          </DialogTitle>
          <DialogDescription>
            Live gateway verification and local Darasa360° ledger matching.
          </DialogDescription>
        </DialogHeader>
        <JengaTransactionLookupPanel
          tenantId={tenantId}
          initialReference={initialReference}
          autoQueryOnMount={open && Boolean(initialReference)}
          compact
          onRecovered={onRecovered}
        />
      </DialogContent>
    </Dialog>
  );
}
