import {
  AlertCircle,
  BookPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  RotateCcw,
  Search,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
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
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { downloadCsv } from '@/lib/export';
import { formatDate } from '@/lib/format';
import {
  listLibraryLoans,
  markLibraryFinePaid,
  renewLibraryLoan,
  returnLibraryLoan,
} from '@/lib/libraryApi';
import { cn } from '@/lib/utils';
import type {
  LibraryBorrowerType,
  LibraryLoan,
  LibraryLoanStatus,
  LibraryReturnCondition,
} from '@/types/types';

const selectClass =
  'h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground outline-none transition focus:border-forest focus:ring-2 focus:ring-mint/50';

const numberFormatter = new Intl.NumberFormat('en-US');

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  return new Date(base.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function ReturnLoanDialog({
  loan,
  schoolId,
  onClose,
}: {
  loan: LibraryLoan;
  schoolId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [condition, setCondition] = useState<LibraryReturnCondition>('GOOD');
  const [fineAmountOverride, setFineAmountOverride] = useState(String(loan.estimatedFine ?? 0));
  const [finePaid, setFinePaid] = useState(Number(loan.estimatedFine ?? 0) === 0);
  const [notes, setNotes] = useState('');

  const returnMutation = useMutation({
    mutationFn: () =>
      returnLibraryLoan(
        loan.id,
        {
          condition,
          fineAmountOverride: Number(fineAmountOverride || 0),
          finePaid: Number(fineAmountOverride || 0) === 0 ? true : finePaid,
          notes: notes.trim() || undefined,
        },
        { schoolId }
      ),
    onSuccess: async () => {
      toast.success('Book return recorded.');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      onClose();
    },
    onError: (err) => toast.error(errorText(err, 'Unable to record return.')),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg">
        <DialogHeader>
          <DialogTitle>Return library book</DialogTitle>
          <DialogDescription>
            {loan.bookTitle} ({loan.accessionNumber}) · Borrowed by {loan.borrowerName}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            returnMutation.mutate();
          }}
        >
          {loan.daysOverdue > 0 ? (
            <div className="rounded-xl border border-error-border bg-error-soft px-3.5 py-2.5 text-xs text-error">
              Overdue by <span className="font-semibold tabular-nums">{loan.daysOverdue}</span>{' '}
              {loan.daysOverdue === 1 ? 'day' : 'days'} · Suggested fine:{' '}
              <span className="font-semibold tabular-nums">
                KSh {numberFormatter.format(loan.estimatedFine)}
              </span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="return-condition">Returned copy condition</Label>
            <select
              id="return-condition"
              className={selectClass}
              value={condition}
              onChange={(event) => setCondition(event.target.value as LibraryReturnCondition)}
            >
              <option value="GOOD">Good condition (return to shelf / hold queue)</option>
              <option value="DAMAGED">Damaged (mark damaged &amp; assess charge)</option>
              <option value="LOST">Lost (mark copy lost &amp; assess replacement)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="return-fine">Fine / replacement amount (KSh)</Label>
            <Input
              id="return-fine"
              type="number"
              min={0}
              step={1}
              value={fineAmountOverride}
              onChange={(event) => setFineAmountOverride(event.target.value)}
            />
          </div>

          {Number(fineAmountOverride || 0) > 0 ? (
            <label className="flex min-h-9 items-center gap-2.5 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={finePaid}
                onChange={(event) => setFinePaid(event.target.checked)}
                className="size-4 rounded border-border accent-forest"
              />
              Fine settled upon return
            </label>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="return-notes">Condition / return note (optional)</Label>
            <Input
              id="return-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={300}
            />
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={returnMutation.isPending}>
              {returnMutation.isPending ? 'Saving…' : 'Complete return'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RenewLoanDialog({
  loan,
  schoolId,
  todayIso,
  onClose,
}: {
  loan: LibraryLoan;
  schoolId: string;
  todayIso: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const baseDate = loan.dueDate >= todayIso ? loan.dueDate : todayIso;
  const [dueDate, setDueDate] = useState(() => addDaysIso(baseDate, 7));

  const renewMutation = useMutation({
    mutationFn: () => renewLibraryLoan(loan.id, { dueDate }, { schoolId }),
    onSuccess: async () => {
      toast.success('Loan due date extended.');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      onClose();
    },
    onError: (err) => toast.error(errorText(err, 'Unable to renew loan.')),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
        <DialogHeader>
          <DialogTitle>Renew book loan</DialogTitle>
          <DialogDescription>
            {loan.bookTitle} ({loan.accessionNumber}) · Due {formatDate(loan.dueDate)} · Renewals used:{' '}
            {loan.renewalCount ?? 0}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            renewMutation.mutate();
          }}
        >
          <DatePicker
            label="New due date"
            name="renewLoanDueDate"
            value={dueDate}
            minDate={todayIso}
            onChange={(nextDate) => setDueDate(nextDate)}
            required
          />
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={renewMutation.isPending || !dueDate}>
              {renewMutation.isPending ? 'Renewing…' : 'Save new due date'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function LibraryLoansPage() {
  const { profile, user } = useAuth();
  const { tenant, currentBranchId, isAdmin, isPlatformAdmin, canAction } = useWorkspace();
  const queryClient = useQueryClient();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const canManageLibrary =
    isAdmin || isPlatformAdmin || canAction('library', 'add') || canAction('library', 'edit');
  const scopedBorrowerId = canManageLibrary ? undefined : (profile?.id ?? user?.id);

  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [loanSearch, setLoanSearch] = useState('');
  const [loanStatus, setLoanStatus] = useState<'ACTIVE' | LibraryLoanStatus | 'all'>('ACTIVE');
  const [loanBorrowerType, setLoanBorrowerType] = useState<'all' | LibraryBorrowerType>('all');
  const [loanPage, setLoanPage] = useState(1);

  const [returningLoan, setReturningLoan] = useState<LibraryLoan | null>(null);
  const [renewingLoan, setRenewingLoan] = useState<LibraryLoan | null>(null);
  const [payingFineLoan, setPayingFineLoan] = useState<{ loan: LibraryLoan; amountMajor: number } | null>(null);

  const loansQuery = useQuery({
    queryKey: [
      'library',
      'loans',
      schoolId,
      branchId,
      { page: loanPage, search: loanSearch, status: loanStatus, borrowerType: loanBorrowerType, borrowerId: scopedBorrowerId },
    ],
    queryFn: () =>
      listLibraryLoans({
        schoolId,
        branchId,
        borrowerId: scopedBorrowerId,
        page: loanPage,
        pageSize: 15,
        search: loanSearch,
        status: loanStatus,
        borrowerType: loanBorrowerType,
      }),
    enabled: Boolean(schoolId),
  });

  const markFinePaidMutation = useMutation({
    mutationFn: (loanId: string) => markLibraryFinePaid(loanId, true),
    onSuccess: async () => {
      toast.success('Overdue fine marked as paid.');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to mark fine paid.')),
  });

  const loans = loansQuery.data?.items ?? [];
  const loanPagination = loansQuery.data?.pagination;

  const handleExportLoans = () => {
    downloadCsv(
      `library-loans-${todayIso}.csv`,
      [
        { header: 'Accession No', value: (row) => row.accessionNumber },
        { header: 'Title', value: (row) => row.bookTitle },
        { header: 'Borrower', value: (row) => row.borrowerName },
        { header: 'Borrower Type', value: (row) => row.borrowerType },
        { header: 'Identifier', value: (row) => row.borrowerIdentifier },
        { header: 'Issued Date', value: (row) => row.issuedDate },
        { header: 'Due Date', value: (row) => row.dueDate },
        { header: 'Status', value: (row) => row.status },
        { header: 'Days Overdue', value: (row) => row.daysOverdue },
        { header: 'Fine (KSh)', value: (row) => (row.status === 'ISSUED' || row.status === 'OVERDUE' ? row.estimatedFine : row.fineAmount) },
      ],
      loans
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library circulation"
        title={canManageLibrary ? 'Circulation & loans' : 'My borrowed books'}
        description={
          canManageLibrary
            ? 'Monitor active checkouts, overdue items, returns, renewals, and overdue fines.'
            : 'Review your active library loans, due dates, and any overdue fines.'
        }
        actions={
          canManageLibrary ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleExportLoans} disabled={loans.length === 0}>
                <Download className="size-4" />
                Export CSV
              </Button>
              <Button size="sm" asChild className="whitespace-nowrap">
                <Link to="/library/issue">
                  <UserCheck className="size-4" />
                  Issue book
                </Link>
              </Button>
            </div>
          ) : (
            <Button size="sm" asChild className="whitespace-nowrap">
              <Link to="/library">
                <BookPlus className="size-4" />
                Borrow a book
              </Link>
            </Button>
          )
        }
      />

      <section className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-[1.5fr_1fr]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search loans"
                placeholder="Book title, accession no., or borrower..."
                value={loanSearch}
                onChange={(event) => {
                  setLoanSearch(event.target.value);
                  setLoanPage(1);
                }}
                className="pl-9"
              />
            </div>
            {canManageLibrary ? (
              <select
                aria-label="Filter by borrower type"
                value={loanBorrowerType}
                onChange={(event) => {
                  setLoanBorrowerType(event.target.value as 'all' | LibraryBorrowerType);
                  setLoanPage(1);
                }}
                className={selectClass}
              >
                <option value="all">All borrowers</option>
                <option value="STUDENT">Students</option>
                <option value="TEACHER">Teachers</option>
                <option value="STAFF">Staff</option>
              </select>
            ) : null}
          </div>

          <div
            role="group"
            aria-label="Filter loans by status"
            className="inline-flex w-full shrink-0 flex-wrap items-center gap-1 rounded-xl bg-soft p-1 lg:w-auto"
          >
            {[
              { id: 'ACTIVE' as const, label: 'Active' },
              { id: 'OVERDUE' as const, label: 'Overdue' },
              { id: 'RETURNED' as const, label: 'Returned' },
              { id: 'LOST' as const, label: 'Lost' },
              { id: 'all' as const, label: 'All' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={loanStatus === opt.id}
                onClick={() => {
                  setLoanStatus(opt.id);
                  setLoanPage(1);
                }}
                className={cn(
                  'h-8 flex-1 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors lg:flex-initial',
                  loanStatus === opt.id
                    ? 'bg-surface text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {loansQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading circulation records…</p>
        ) : loansQuery.isError ? (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-4 rounded-xl border border-error-border bg-error-soft p-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2 text-sm text-error">
              <AlertCircle className="size-4 shrink-0" />
              <span>{errorText(loansQuery.error, 'Unable to load circulation records.')}</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => void loansQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : loans.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-4 py-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-foreground">No loan records in this view</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Checked-out books, overdue items, and return history will appear here.
              </p>
            </div>
            {canManageLibrary ? (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" asChild>
                  <Link to="/library/new">
                    <BookPlus className="size-4" />
                    Add book
                  </Link>
                </Button>
                <Button size="sm" asChild>
                  <Link to="/library/issue">
                    <UserCheck className="size-4" />
                    Issue a book
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                    <th className="py-2.5 pr-4">Book &amp; copy</th>
                    <th className="py-2.5 px-4">Borrower</th>
                    <th className="py-2.5 px-4">Issued</th>
                    <th className="py-2.5 px-4">Due date</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Fine</th>
                    <th className="py-2.5 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {loans.map((loan) => {
                    const isOpen = loan.status === 'ISSUED' || loan.status === 'OVERDUE';
                    const fineValue = isOpen ? loan.estimatedFine : loan.fineAmount;

                    return (
                      <tr key={loan.id} className="transition-colors hover:bg-soft/60">
                        <td className="py-3.5 pr-4 align-middle">
                          <p className="font-semibold text-foreground">{loan.bookTitle}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <span className="font-mono tabular-nums">{loan.accessionNumber}</span> ·{' '}
                            <span>{loan.bookAuthor}</span>
                          </p>
                        </td>
                        <td className="px-4 py-3.5 align-middle">
                          <p className="font-medium text-foreground">{loan.borrowerName}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {loan.borrowerType.toLowerCase()} · {loan.borrowerIdentifier}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 align-middle text-xs text-muted-foreground tabular-nums">
                          {formatDate(loan.issuedDate)}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-xs text-foreground tabular-nums">
                          {formatDate(loan.dueDate)}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-xs font-semibold">
                          {loan.status === 'OVERDUE' ? (
                            <span className="text-error tabular-nums">Overdue ({loan.daysOverdue}d)</span>
                          ) : loan.status === 'ISSUED' ? (
                            <span className="text-forest">Issued</span>
                          ) : loan.status === 'LOST' ? (
                            <span className="text-error">Lost</span>
                          ) : (
                            <span className="text-muted-foreground">Returned</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right text-xs tabular-nums">
                          {fineValue > 0 ? (
                            <span className={loan.finePaid ? 'text-muted-foreground' : 'font-semibold text-error'}>
                              KSh {numberFormatter.format(fineValue)}
                              {loan.finePaid ? ' · Paid' : ''}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3.5 pl-4 text-right align-middle">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {fineValue > 0 && !loan.finePaid ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setPayingFineLoan({ loan, amountMajor: fineValue })}
                              >
                                <CreditCard className="size-3" />
                                Pay fine
                              </Button>
                            ) : null}
                            {canManageLibrary ? (
                              isOpen ? (
                                <>
                                  <Button variant="outline" size="sm" onClick={() => setRenewingLoan(loan)}>
                                    <RotateCcw className="size-3" />
                                    Renew
                                  </Button>
                                  <Button size="sm" onClick={() => setReturningLoan(loan)}>
                                    <Check className="size-3" />
                                    Return
                                  </Button>
                                </>
                              ) : loan.fineAmount > 0 && !loan.finePaid ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={markFinePaidMutation.isPending}
                                  onClick={() => markFinePaidMutation.mutate(loan.id)}
                                >
                                  Mark paid
                                </Button>
                              ) : (
                                <span className="text-xs text-muted-foreground">Closed</span>
                              )
                            ) : fineValue <= 0 || loan.finePaid ? (
                              <span className="text-xs text-muted-foreground">
                                {loan.finePaid ? 'Settled' : '—'}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {loanPagination && loanPagination.totalPages > 1 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4 text-xs text-muted-foreground tabular-nums">
                <span>
                  Page {loanPagination.page} of {loanPagination.totalPages} ·{' '}
                  {numberFormatter.format(loanPagination.total)} loans
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={loanPage <= 1}
                    onClick={() => setLoanPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={loanPage >= loanPagination.totalPages}
                    onClick={() => setLoanPage((p) => p + 1)}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>

      {returningLoan ? (
        <ReturnLoanDialog loan={returningLoan} schoolId={schoolId} onClose={() => setReturningLoan(null)} />
      ) : null}

      {renewingLoan ? (
        <RenewLoanDialog
          loan={renewingLoan}
          schoolId={schoolId}
          todayIso={todayIso}
          onClose={() => setRenewingLoan(null)}
        />
      ) : null}

      {payingFineLoan && schoolId ? (
        <StripeCheckoutDialog
          open={Boolean(payingFineLoan)}
          onOpenChange={(open) => {
            if (!open) setPayingFineLoan(null);
          }}
          tenantId={schoolId}
          purpose="LIBRARY_FINE"
          loanId={payingFineLoan.loan.id}
          amountCents={Math.round(payingFineLoan.amountMajor * 100)}
          email={profile?.email ?? undefined}
          title="Pay overdue library fine"
          description={`${payingFineLoan.loan.bookTitle} (${payingFineLoan.loan.accessionNumber}) · Borrower ${payingFineLoan.loan.borrowerName}`}
          onSuccess={() => {
            void queryClient.invalidateQueries({ queryKey: ['library'] });
          }}
        />
      ) : null}
    </div>
  );
}
