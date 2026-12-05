import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarClock,
  Download,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { downloadCsv } from '@/lib/export';
import { formatDate } from '@/lib/format';
import { getLibraryReportSnapshot } from '@/lib/libraryApi';

const numberFormatter = new Intl.NumberFormat('en-US');

export default function LibraryReportsPage() {
  const { tenant, currentBranchId } = useWorkspace();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const reportQuery = useQuery({
    queryKey: ['library', 'reports', schoolId, branchId],
    queryFn: () => getLibraryReportSnapshot({ schoolId, branchId }),
    enabled: Boolean(schoolId),
  });

  const snapshot = reportQuery.data;

  const handleExportOverdue = () => {
    if (!snapshot) return;
    downloadCsv(
      `library-overdue-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { header: 'Accession No', value: (r) => r.accessionNumber },
        { header: 'Title', value: (r) => r.bookTitle },
        { header: 'Borrower', value: (r) => r.borrowerName },
        { header: 'Role', value: (r) => r.borrowerType },
        { header: 'Identifier', value: (r) => r.borrowerIdentifier },
        { header: 'Due Date', value: (r) => r.dueDate },
        { header: 'Days Overdue', value: (r) => r.daysOverdue },
        { header: 'Estimated Fine (KSh)', value: (r) => r.estimatedFine },
      ],
      snapshot.overdueLoans
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library analytics"
        title="Library reports"
        description="Collection holdings by category and source, overdue lists, popular titles, borrowing by role, and fine summaries."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportOverdue}
            disabled={!snapshot || snapshot.overdueLoans.length === 0}
          >
            <Download className="size-4" />
            Export overdue CSV
          </Button>
        }
      />

      {reportQuery.isLoading || !snapshot ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Generating library reports…</p>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="paper-surface">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Collection size</p>
                    <p className="mt-2 text-2xl font-semibold text-foreground tabular-nums">
                      {numberFormatter.format(snapshot.collectionSize.totalCopies)} copies
                    </p>
                  </div>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-mint-soft text-forest">
                    <BookOpen className="size-4" />
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                  {snapshot.collectionSize.totalTitles} titles · {snapshot.collectionSize.availableCopies} available
                </p>
              </CardContent>
            </Card>

            <Card className="paper-surface">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Overdue items</p>
                    <p className="mt-2 text-2xl font-semibold text-error tabular-nums">
                      {numberFormatter.format(snapshot.overdueLoans.length)}
                    </p>
                  </div>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-error-soft text-error">
                    <CalendarClock className="size-4" />
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                  {snapshot.collectionSize.issuedCopies} currently checked out
                </p>
              </CardContent>
            </Card>

            <Card className="paper-surface">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Fines collected</p>
                    <p className="mt-2 text-2xl font-semibold text-forest tabular-nums">
                      KSh {numberFormatter.format(snapshot.finesSummary.collected)}
                    </p>
                  </div>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-mint-soft text-forest">
                    <Receipt className="size-4" />
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                  KSh {numberFormatter.format(snapshot.finesSummary.pending)} pending · KSh{' '}
                  {numberFormatter.format(snapshot.finesSummary.waived)} waived
                </p>
              </CardContent>
            </Card>

            <Card className="paper-surface">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Lost / damaged / withdrawn</p>
                    <p className="mt-2 text-2xl font-semibold text-foreground tabular-nums">
                      {numberFormatter.format(snapshot.collectionSize.lostOrDamagedCopies)}
                    </p>
                  </div>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-soft text-muted-foreground">
                    <AlertTriangle className="size-4" />
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">Requires stocktake or repair follow-up</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="paper-surface">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="size-4 text-forest" />
                  Holdings by category &amp; acquisition source
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2.5">
                  {snapshot.collectionSize.byCategory.map((cat) => (
                    <div key={cat.name} className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{cat.name}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {cat.titles} {cat.titles === 1 ? 'title' : 'titles'} · {cat.copies} copies
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-border/70 pt-4">
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">Acquisition source</p>
                  <div className="flex flex-wrap gap-2">
                    {snapshot.collectionSize.bySource.map((src) => (
                      <span
                        key={src.source}
                        className="rounded-lg border border-border bg-soft/60 px-3 py-1.5 text-xs font-medium text-foreground tabular-nums"
                      >
                        {src.source.replace(/_/g, ' ')}: {src.copies}
                      </span>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="paper-surface">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="size-4 text-forest" />
                  Most borrowed titles &amp; role breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2.5">
                  {snapshot.popularTitles.slice(0, 6).map((item) => (
                    <div key={item.bookId} className="flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{item.title}</p>
                        <p className="text-muted-foreground">{item.author}</p>
                      </div>
                      <span className="shrink-0 font-semibold text-forest tabular-nums">
                        {item.loanCount} {item.loanCount === 1 ? 'loan' : 'loans'}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-border/70 pt-4 text-xs">
                  {snapshot.borrowingByType.map((row) => (
                    <div key={row.type} className="rounded-xl border border-border bg-soft/40 p-3">
                      <p className="font-semibold text-foreground">
                        {row.type.charAt(0) + row.type.slice(1).toLowerCase()}
                      </p>
                      <p className="mt-1 text-muted-foreground tabular-nums">
                        {row.active} active / {row.total} total
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="paper-surface">
              <CardHeader>
                <CardTitle className="text-base">Overdue loans list</CardTitle>
              </CardHeader>
              <CardContent>
                {snapshot.overdueLoans.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No overdue loans at the moment.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-border/70 font-semibold text-muted-foreground">
                          <th className="py-2 pr-3">Title &amp; copy</th>
                          <th className="py-2 px-3">Borrower</th>
                          <th className="py-2 px-3">Due</th>
                          <th className="py-2 pl-3 text-right">Est. fine</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {snapshot.overdueLoans.map((loan) => (
                          <tr key={loan.id}>
                            <td className="py-2.5 pr-3">
                              <p className="font-semibold text-foreground">{loan.bookTitle}</p>
                              <p className="font-mono text-muted-foreground">{loan.accessionNumber}</p>
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-foreground">{loan.borrowerName}</p>
                              <p className="text-muted-foreground">{loan.borrowerIdentifier}</p>
                            </td>
                            <td className="px-3 py-2.5 text-error tabular-nums">
                              {formatDate(loan.dueDate)} ({loan.daysOverdue}d)
                            </td>
                            <td className="py-2.5 pl-3 text-right font-semibold text-error tabular-nums">
                              KSh {numberFormatter.format(loan.estimatedFine)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="paper-surface">
              <CardHeader>
                <CardTitle className="text-base">Lost, damaged &amp; repair copies</CardTitle>
              </CardHeader>
              <CardContent>
                {snapshot.lostAndDamagedCopies.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No copies flagged as lost, damaged, or withdrawn.</p>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {snapshot.lostAndDamagedCopies.map((copy) => (
                      <li key={copy.copyId} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground">{copy.bookTitle}</p>
                          <p className="text-muted-foreground">
                            <span className="font-mono">{copy.accessionNumber}</span>
                            {copy.conditionNote ? ` · ${copy.conditionNote}` : ''}
                          </p>
                        </div>
                        <StatusBadge
                          label={copy.status.replace(/_/g, ' ')}
                          tone={copy.status === 'LOST' ? 'critical' : 'caution'}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
