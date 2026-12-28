import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/wallets/MoneyDisplay';
import { fetchFeePaymentById } from '@/lib/api';
import { FEE_PAYMENT_METHOD_LABEL, formatDateTime } from '@/lib/format';

export function WalletPaymentDialog({
  paymentId,
  onClose,
}: {
  paymentId: string | null;
  onClose: () => void;
}) {
  const { data: payment, isLoading } = useQuery({
    queryKey: ['fee-payment', paymentId ?? 'none'],
    queryFn: () => fetchFeePaymentById(paymentId!),
    enabled: Boolean(paymentId),
  });

  return (
    <Dialog open={Boolean(paymentId)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Related payment record</DialogTitle>
          <DialogDescription>
            Payment receipt details linked to this wallet transaction.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Loading payment details…
          </div>
        ) : !payment ? (
          <p className="py-4 text-sm text-muted-foreground">
            Payment reference <span className="font-mono text-xs">{paymentId}</span> could not be
            loaded.
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border/70 bg-muted/20 p-4 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Method</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {FEE_PAYMENT_METHOD_LABEL[payment.method] ?? payment.method}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Amount</dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                <MoneyDisplay cents={Math.round(Number(payment.amount) * 100)} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Reference</dt>
              <dd className="mt-0.5 font-mono text-xs text-foreground">
                {payment.reference || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Paid at</dt>
              <dd className="mt-0.5 text-foreground">{formatDateTime(payment.paid_at)}</dd>
            </div>
          </dl>
        )}
      </DialogContent>
    </Dialog>
  );
}
