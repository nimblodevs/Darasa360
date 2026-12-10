import type { LucideIcon } from 'lucide-react';
import { X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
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
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  JOURNAL_SOURCE_LABEL,
} from '@/lib/format';
import type { Account, CostCentre, FiscalPeriod, JournalEntry, JournalLine } from '@/types/types';

export function FinanceAccessDenied({ title }: { title: string }) {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title={title}
        description="Accounting records require the Finance module permission."
      />
      <div
        role="alert"
        className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground"
      >
        Ask a tenant administrator to grant the Finance permission in{' '}
        <Link className="font-medium text-primary underline underline-offset-4" to="/roles">
          Roles &amp; permissions
        </Link>
        .
      </div>
    </div>
  );
}

export function FinanceErrorCard({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: string;
  onRetry: () => void;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3 p-6">
        <p className="text-sm font-medium text-destructive">{title}</p>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </CardContent>
    </Card>
  );
}

export function FinanceSummaryCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
}) {
  return (
    <Card className="paper-surface h-full">
      <CardContent className="flex h-full items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="tabular mt-2 text-2xl font-semibold leading-none text-foreground">
            {value}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
        </div>
        <Icon className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.5} />
      </CardContent>
    </Card>
  );
}

export interface JournalEntryDetailProps {
  entry: JournalEntry | null;
  lines: JournalLine[];
  accountMap: Map<string, Account>;
  costCentreMap: Map<string, CostCentre>;
  periodMap: Map<string, FiscalPeriod>;
  branchName: (branchId: string | null | undefined) => string;
  currency: string;
  reversalEntry?: JournalEntry | null;
  headerActions?: React.ReactNode;
  onClose?: () => void;
}

export function JournalEntryDetailContent({
  entry,
  lines,
  accountMap,
  costCentreMap,
  periodMap,
  branchName,
  currency,
  reversalEntry,
}: Omit<JournalEntryDetailProps, 'onClose' | 'headerActions'>) {
  const linesPagination = usePagination(lines);
  const debitTotal = lines.reduce((sum, line) => sum + Number(line.debit ?? 0), 0);
  const creditTotal = lines.reduce((sum, line) => sum + Number(line.credit ?? 0), 0);
  const period = entry ? periodMap.get(entry.period_id) : undefined;

  if (!entry) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusBadge
          label={entry.status === 'POSTED' ? 'Posted' : 'Reversed'}
          tone={entry.status === 'POSTED' ? 'positive' : 'caution'}
        />
        <span className="text-xs text-muted-foreground">
          Entry date {formatDate(entry.entry_date)} · Posted {formatDateTime(entry.posted_at)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-lg border border-border bg-page/40 p-4 text-sm md:grid-cols-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Source</p>
          <p className="mt-1 text-foreground">{JOURNAL_SOURCE_LABEL[entry.source_type]}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Branch</p>
          <p className="mt-1 text-foreground">
            {entry.branch_id ? branchName(entry.branch_id) : 'Tenant-wide'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Fiscal period</p>
          <p className="mt-1 text-foreground">{period?.name ?? '—'}</p>
        </div>
        {entry.reference ? (
          <div>
            <p className="text-xs font-medium text-muted-foreground">Reference</p>
            <p className="mt-1 font-mono text-xs text-foreground">{entry.reference}</p>
          </div>
        ) : null}
        {reversalEntry ? (
          <div className="md:col-span-3">
            <p className="text-xs font-medium text-muted-foreground">Reversed by</p>
            <p className="mt-1 font-mono text-sm text-foreground">
              {reversalEntry.entry_no} ({formatDate(reversalEntry.entry_date)})
            </p>
          </div>
        ) : null}
      </div>

      <div className="w-full overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-border bg-page/60 text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">Account</th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">Cost centre</th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">Memo</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">Debit</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">Credit</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No journal lines recorded for this entry.
                </td>
              </tr>
            ) : (
              linesPagination.pageItems.map((line) => {
                const account = accountMap.get(line.account_id);
                const costCentre = line.cost_centre_id
                  ? costCentreMap.get(line.cost_centre_id)
                  : undefined;
                return (
                  <tr key={line.id} className="border-b border-border/60 last:border-0">
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span className="font-mono text-xs text-muted-foreground">
                        {account?.code ?? '—'}
                      </span>{' '}
                      <span className="font-medium text-foreground">
                        {account?.name ?? 'Unknown account'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                      {costCentre?.name ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{line.memo ?? '—'}</td>
                    <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-foreground">
                      {Number(line.debit) > 0 ? formatCurrency(line.debit, currency) : '—'}
                    </td>
                    <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-foreground">
                      {Number(line.credit) > 0 ? formatCurrency(line.credit, currency) : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {lines.length > 0 ? (
            <tfoot>
              <tr className="border-t border-border bg-page/60 font-semibold">
                <td
                  colSpan={3}
                  className="px-3 py-2.5 text-xs uppercase tracking-[0.14em] text-muted-foreground"
                >
                  Totals
                </td>
                <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-foreground">
                  {formatCurrency(debitTotal, currency)}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-foreground">
                  {formatCurrency(creditTotal, currency)}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      <TablePagination
        page={linesPagination.page}
        pageSize={linesPagination.pageSize}
        totalItems={linesPagination.totalItems}
        onPageChange={linesPagination.setPage}
        onPageSizeChange={linesPagination.setPageSize}
        itemLabel="lines"
        className="rounded-lg border border-border px-3"
      />
    </div>
  );
}

export function JournalEntryDetailPanel(props: JournalEntryDetailProps) {
  const { entry, headerActions, onClose } = props;
  if (!entry) return null;

  return (
    <Card
      role="region"
      aria-label={`Journal entry ${entry.entry_no}`}
      className="border-border bg-card"
    >
      <CardHeader className="border-b border-border bg-page/40 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Journal entry inspector
            </p>
            <CardTitle className="mt-0.5 font-mono text-base font-semibold text-foreground">
              {entry.entry_no}
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">{entry.description}</p>
          </div>
          <div className="flex items-center gap-2">
            {headerActions}
            {onClose ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label={`Close ${entry.entry_no} inspector`}
                className="h-8 w-8 shrink-0"
              >
                <X className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4">
        <JournalEntryDetailContent {...props} />
      </CardContent>
    </Card>
  );
}

export function JournalEntryDetailDialog({
  entry,
  lines,
  accountMap,
  costCentreMap,
  periodMap,
  branchName,
  currency,
  reversalEntry,
  onClose,
}: JournalEntryDetailProps & { onClose: () => void }) {
  return (
    <Dialog open={Boolean(entry)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono">
            {entry ? entry.entry_no : 'Journal entry'}
          </DialogTitle>
          <DialogDescription>
            {entry ? entry.description : 'Double-entry ledger posting lines.'}
          </DialogDescription>
        </DialogHeader>

        <JournalEntryDetailContent
          entry={entry}
          lines={lines}
          accountMap={accountMap}
          costCentreMap={costCentreMap}
          periodMap={periodMap}
          branchName={branchName}
          currency={currency}
          reversalEntry={reversalEntry}
        />

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
