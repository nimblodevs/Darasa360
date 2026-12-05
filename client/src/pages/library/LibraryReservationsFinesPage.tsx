import {
  BookmarkPlus,
  Check,
  CreditCard,
  FileSpreadsheet,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { Button } from '@/components/ui/button';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { formatDate } from '@/lib/format';
import {
  createLibraryReservation,
  listLibraryBooks,
  listLibraryBorrowers,
  listLibraryFines,
  listLibraryReservations,
  postLibraryFineToFees,
  updateLibraryFineStatus,
  updateLibraryReservationStatus,
  waiveLibraryFine,
} from '@/lib/libraryApi';
import { cn } from '@/lib/utils';
import type {
  LibraryBorrowerType,
  LibraryFine,
  LibraryFineStatus,
  LibraryReservationStatus,
} from '@/types/types';

const selectClass =
  'h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground outline-none transition focus:border-forest focus:ring-2 focus:ring-mint/50';

const numberFormatter = new Intl.NumberFormat('en-US');

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const RESERVATION_TONE: Record<LibraryReservationStatus, 'caution' | 'positive' | 'ink' | 'neutral' | 'critical'> = {
  WAITING: 'caution',
  READY: 'positive',
  FULFILLED: 'ink',
  CANCELLED: 'neutral',
  EXPIRED: 'critical',
};

const FINE_TONE: Record<LibraryFineStatus, 'caution' | 'info' | 'positive' | 'neutral'> = {
  PENDING: 'caution',
  INVOICED: 'info',
  PAID: 'positive',
  WAIVED: 'neutral',
};

export default function LibraryReservationsFinesPage() {
  const { profile } = useAuth();
  const { tenant, currentBranchId } = useWorkspace();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const initialTab = searchParams.get('tab') === 'fines' ? 'fines' : 'reservations';
  const [activeTab, setActiveTab] = useState<'reservations' | 'fines'>(initialTab);
  const [resSearch, setResSearch] = useState('');
  const [fineSearch, setFineSearch] = useState('');
  const [resStatusFilter, setResStatusFilter] = useState<'all' | LibraryReservationStatus>('all');
  const [fineStatusFilter, setFineStatusFilter] = useState<'all' | LibraryFineStatus>('all');

  const [newResOpen, setNewResOpen] = useState(false);
  const [resBookId, setResBookId] = useState('');
  const [resBorrowerType, setResBorrowerType] = useState<LibraryBorrowerType>('STUDENT');
  const [resMemberId, setResMemberId] = useState('');
  const [resNotes, setResNotes] = useState('');

  const [waivingFine, setWaivingFine] = useState<LibraryFine | null>(null);
  const [waiverReason, setWaiverReason] = useState('');
  const [payingFine, setPayingFine] = useState<LibraryFine | null>(null);

  const reservationsQuery = useQuery({
    queryKey: ['library', 'reservations', schoolId, resStatusFilter],
    queryFn: () => listLibraryReservations({ schoolId, status: resStatusFilter }),
    enabled: Boolean(schoolId),
  });

  const finesQuery = useQuery({
    queryKey: ['library', 'fines', schoolId, fineStatusFilter],
    queryFn: () => listLibraryFines({ schoolId, status: fineStatusFilter }),
    enabled: Boolean(schoolId),
  });

  const booksQuery = useQuery({
    queryKey: ['library', 'books-for-res', schoolId, branchId],
    queryFn: () => listLibraryBooks({ schoolId, branchId, page: 1, pageSize: 100 }),
    enabled: Boolean(schoolId && newResOpen),
  });

  const borrowersQuery = useQuery({
    queryKey: ['library', 'borrowers-for-res', schoolId, resBorrowerType],
    queryFn: () => listLibraryBorrowers({ schoolId, type: resBorrowerType, limit: 100 }),
    enabled: Boolean(schoolId && newResOpen),
  });

  const createReservationMutation = useMutation({
    mutationFn: () => {
      const borrower = borrowersQuery.data?.borrowers.find((b) => b.id === resMemberId);
      if (!borrower) throw new Error('Select a valid library member.');
      return createLibraryReservation(
        {
          bookId: resBookId,
          memberId: borrower.id,
          memberName: borrower.fullName,
          memberIdentifier: borrower.identifier,
          memberType: borrower.type,
          notes: resNotes.trim() || undefined,
        },
        { schoolId }
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success('Reservation added to queue.');
      setNewResOpen(false);
      setResBookId('');
      setResMemberId('');
      setResNotes('');
    },
    onError: (err) => toast.error(errorText(err, 'Unable to place reservation.')),
  });

  const updateResMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LibraryReservationStatus }) =>
      updateLibraryReservationStatus(id, status, { schoolId }),
    onSuccess: async (_data, vars) => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success(`Reservation marked ${vars.status.toLowerCase()}.`);
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update reservation.')),
  });

  const waiveMutation = useMutation({
    mutationFn: () => {
      if (!waivingFine) throw new Error('No fine selected.');
      return waiveLibraryFine(waivingFine.id, {
        reason: waiverReason,
        waivedBy: `${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.trim() || profile?.email || 'Library Admin',
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success('Library fine waived with audit reason recorded.');
      setWaivingFine(null);
      setWaiverReason('');
    },
    onError: (err) => toast.error(errorText(err, 'Unable to waive fine.')),
  });

  const postToFeesMutation = useMutation({
    mutationFn: (fine: LibraryFine) => postLibraryFineToFees(fine.id, { schoolId }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success(
        res.mode === 'ADDED'
          ? `Fine of KSh ${numberFormatter.format(res.fine.amount)} added to existing invoice ${res.invoice.invoice_number}.`
          : `Fine posted to new student invoice ${res.invoice.invoice_number}.`
      );
    },
    onError: (err) => toast.error(errorText(err, 'Unable to post fine to student Fees ledger.')),
  });

  const fineStatusMutation = useMutation({
    mutationFn: ({ fine, status }: { fine: LibraryFine; status: LibraryFineStatus }) =>
      updateLibraryFineStatus(fine.id, status, {
        loanId: fine.loanId,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success('Fine marked as settled.');
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update fine status.')),
  });

  const filteredReservations = useMemo(() => {
    const items = reservationsQuery.data?.reservations ?? [];
    const q = resSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter((res) =>
      `${res.bookTitle} ${res.memberName} ${res.memberIdentifier} ${res.accessionNumber ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [resSearch, reservationsQuery.data?.reservations]);

  const filteredFines = useMemo(() => {
    const items = finesQuery.data?.fines ?? [];
    const q = fineSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter((fine) =>
      `${fine.memberName} ${fine.memberIdentifier} ${fine.bookTitle ?? ''} ${fine.type} ${fine.feeInvoiceLineId ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [fineSearch, finesQuery.data?.fines]);

  const handleTabChange = (nextTab: string) => {
    const resolved = nextTab === 'fines' ? 'fines' : 'reservations';
    setActiveTab(resolved);
    const nextParams = new URLSearchParams(searchParams);
    if (resolved === 'fines') {
      nextParams.set('tab', 'fines');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library holds & billing"
        title="Reservations & fines"
        description="Manage title hold queues when copies return and track overdue, damaged, or lost item charges."
        actions={
          <Button size="sm" onClick={() => setNewResOpen(true)}>
            <BookmarkPlus className="size-4" />
            New reservation
          </Button>
        }
      />

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList className="h-10 rounded-xl bg-soft p-1">
          <TabsTrigger value="reservations" className="rounded-lg px-4 text-xs font-semibold">
            Reservations ({filteredReservations.length})
          </TabsTrigger>
          <TabsTrigger value="fines" className="rounded-lg px-4 text-xs font-semibold">
            Fines ({filteredFines.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="reservations" className="mt-0">
          <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">Hold &amp; reservation queue</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Waiting holds auto-promote to Ready for 3 days when a good copy is returned.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search reservations"
                    value={resSearch}
                    onChange={(e) => setResSearch(e.target.value)}
                    placeholder="Search title, member, copy…"
                    className="h-9 w-full pl-9 sm:w-60"
                  />
                </div>
                <select
                  aria-label="Filter reservations by status"
                  value={resStatusFilter}
                  onChange={(e) => setResStatusFilter(e.target.value as 'all' | LibraryReservationStatus)}
                  className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground outline-none focus:border-forest"
                >
                  <option value="all">All holds</option>
                  <option value="WAITING">Waiting</option>
                  <option value="READY">Ready for pickup</option>
                  <option value="FULFILLED">Fulfilled</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="EXPIRED">Expired</option>
                </select>
              </div>
            </div>

            {reservationsQuery.isLoading ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Loading reservations…</p>
            ) : filteredReservations.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No reservations match this status filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                      <th className="py-2.5 pr-4">Book &amp; copy</th>
                      <th className="py-2.5 px-4">Member</th>
                      <th className="py-2.5 px-4">Requested</th>
                      <th className="py-2.5 px-4">Hold expires</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 pl-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredReservations.map((res) => (
                      <tr key={res.id} className="align-middle">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-foreground">{res.bookTitle}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {res.accessionNumber ? `Copy ${res.accessionNumber}` : 'Next available copy'}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-foreground">{res.memberName}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {res.memberIdentifier} · {res.memberType}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(res.requestedAt)}
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                          {res.holdExpiresAt ? formatDate(res.holdExpiresAt) : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge label={res.status} tone={RESERVATION_TONE[res.status]} />
                        </td>
                        <td className="py-3 pl-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {res.status === 'WAITING' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={updateResMutation.isPending}
                                onClick={() => updateResMutation.mutate({ id: res.id, status: 'READY' })}
                              >
                                <Check className="size-3.5" />
                                Mark ready
                              </Button>
                            ) : null}
                            {res.status === 'READY' ? (
                              <Button size="sm" asChild>
                                <Link
                                  to={`/library/issue?bookId=${encodeURIComponent(res.bookId)}${
                                    res.copyId ? `&copyId=${encodeURIComponent(res.copyId)}` : ''
                                  }`}
                                >
                                  Issue hold
                                </Link>
                              </Button>
                            ) : null}
                            {res.status === 'WAITING' || res.status === 'READY' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={updateResMutation.isPending}
                                onClick={() => updateResMutation.mutate({ id: res.id, status: 'CANCELLED' })}
                              >
                                <X className="size-3.5" />
                                Cancel
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </TabsContent>

        <TabsContent value="fines" className="mt-0">
          <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">Library fines ledger</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Post unpaid fines to the school Fees ledger, record cash/bank settlement, or waive with a reason.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search fines"
                    value={fineSearch}
                    onChange={(e) => setFineSearch(e.target.value)}
                    placeholder="Search member, book, ref…"
                    className="h-9 w-full pl-9 sm:w-60"
                  />
                </div>
                <select
                  aria-label="Filter fines by status"
                  value={fineStatusFilter}
                  onChange={(e) => setFineStatusFilter(e.target.value as 'all' | LibraryFineStatus)}
                  className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground outline-none focus:border-forest"
                >
                  <option value="all">All fines</option>
                  <option value="PENDING">Pending</option>
                  <option value="INVOICED">Posted to Fees</option>
                  <option value="PAID">Paid</option>
                  <option value="WAIVED">Waived</option>
                </select>
              </div>
            </div>

            {finesQuery.isLoading ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Loading fines…</p>
            ) : filteredFines.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No fine records in this view.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                      <th className="py-2.5 pr-4">Member</th>
                      <th className="py-2.5 px-4">Book &amp; reason</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 pl-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredFines.map((fine) => {
                      const isOpen = fine.status === 'PENDING' || fine.status === 'INVOICED';
                      return (
                        <tr key={fine.id} className="align-middle">
                          <td className="py-3 pr-4">
                            {fine.studentId ? (
                              <Link
                                to={`/students/${fine.studentId}`}
                                className="font-medium text-foreground underline-offset-4 hover:text-forest hover:underline"
                              >
                                {fine.memberName}
                              </Link>
                            ) : (
                              <p className="font-medium text-foreground">{fine.memberName}</p>
                            )}
                            <p className="mt-0.5 text-xs text-muted-foreground">{fine.memberIdentifier}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-foreground">
                              {fine.bookTitle ?? 'Library fine'}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {fine.accruedDays > 0 ? `${fine.accruedDays}d overdue · ` : ''}
                              {formatDate(fine.createdAt)}
                            </p>
                            {fine.waiverReason ? (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Waived by {fine.waivedBy}: {fine.waiverReason}
                              </p>
                            ) : null}
                            {fine.feeInvoiceLineId ? (
                              <p className="mt-0.5 text-xs">
                                <Link
                                  to={`/invoices?invoice=${encodeURIComponent(fine.feeInvoiceLineId)}`}
                                  className="font-mono font-medium text-forest underline-offset-4 hover:underline"
                                >
                                  Invoice {fine.feeInvoiceNumber ?? fine.feeInvoiceLineId}
                                </Link>
                                {fine.feeInvoiceStatus === 'DRAFT' ? (
                                  <span className="ml-1.5 text-muted-foreground">(Draft)</span>
                                ) : null}
                              </p>
                            ) : null}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-muted-foreground whitespace-nowrap">
                            {fine.type}
                          </td>
                          <td className="py-3 px-4 font-semibold text-foreground tabular-nums whitespace-nowrap">
                            KSh {numberFormatter.format(fine.amount)}
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge label={fine.status} tone={FINE_TONE[fine.status]} />
                          </td>
                          <td className="py-3 pl-4 text-right">
                            {isOpen ? (
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {fine.status === 'PENDING' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={postToFeesMutation.isPending || fineStatusMutation.isPending}
                                    onClick={() => postToFeesMutation.mutate(fine)}
                                  >
                                    <FileSpreadsheet className="size-3.5" />
                                    Post to Fees
                                  </Button>
                                ) : null}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={fine.status === 'INVOICED' && fine.feeInvoiceStatus === 'DRAFT'}
                                  title={
                                    fine.status === 'INVOICED' && fine.feeInvoiceStatus === 'DRAFT'
                                      ? 'Issue the draft student invoice in Fees before collecting online payment'
                                      : undefined
                                  }
                                  onClick={() => setPayingFine(fine)}
                                >
                                  <CreditCard className="size-3.5" />
                                  Pay now
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setWaivingFine(fine);
                                    setWaiverReason('');
                                  }}
                                >
                                  <ShieldCheck className="size-3.5" />
                                  Waive
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </TabsContent>
      </Tabs>

      <Dialog open={newResOpen} onOpenChange={setNewResOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg">
          <DialogHeader>
            <DialogTitle>Place book reservation</DialogTitle>
            <DialogDescription>
              Reserve a title for a student or staff member. They will be prioritized when a copy is returned.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createReservationMutation.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="res-book">Book title</Label>
              <select
                id="res-book"
                className={selectClass}
                required
                value={resBookId}
                onChange={(e) => setResBookId(e.target.value)}
              >
                <option value="">Select a book title…</option>
                {(booksQuery.data?.items ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} — {b.author} ({b.availableCopies}/{b.totalCopies} available)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Member role</Label>
              <div className="inline-flex w-full gap-1 rounded-xl bg-soft p-1">
                {(['STUDENT', 'TEACHER', 'STAFF'] as LibraryBorrowerType[]).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      setResBorrowerType(role);
                      setResMemberId('');
                    }}
                    className={cn(
                      'h-8 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors',
                      resBorrowerType === role
                        ? 'bg-surface text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {role.charAt(0) + role.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="res-member">Member</Label>
              <select
                id="res-member"
                className={selectClass}
                required
                value={resMemberId}
                onChange={(e) => setResMemberId(e.target.value)}
              >
                <option value="">Select member…</option>
                {(borrowersQuery.data?.borrowers ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.fullName} · {b.identifier}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="res-notes">Notes (optional)</Label>
              <Input
                id="res-notes"
                value={resNotes}
                onChange={(e) => setResNotes(e.target.value)}
                placeholder="e.g. Needed for term assignment"
                maxLength={200}
              />
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setNewResOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={createReservationMutation.isPending || !resBookId || !resMemberId}
              >
                {createReservationMutation.isPending ? 'Saving…' : 'Place reservation'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {waivingFine ? (
        <Dialog open onOpenChange={(open) => !open && setWaivingFine(null)}>
          <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
            <DialogHeader>
              <DialogTitle>Waive library fine</DialogTitle>
              <DialogDescription>
                KSh {numberFormatter.format(waivingFine.amount)} for {waivingFine.memberName}. A waiver reason is required for the audit log.
              </DialogDescription>
            </DialogHeader>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                waiveMutation.mutate();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="waiver-reason">Waiver reason</Label>
                <Input
                  id="waiver-reason"
                  required
                  value={waiverReason}
                  onChange={(e) => setWaiverReason(e.target.value)}
                  placeholder="e.g. Damaged binding was pre-existing"
                  maxLength={250}
                />
              </div>
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setWaivingFine(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={waiveMutation.isPending || !waiverReason.trim()}
                >
                  {waiveMutation.isPending ? 'Waiving…' : 'Confirm waiver'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {payingFine && schoolId ? (
        <StripeCheckoutDialog
          open={Boolean(payingFine)}
          onOpenChange={(open) => {
            if (!open) setPayingFine(null);
          }}
          tenantId={schoolId}
          purpose={payingFine.status === 'INVOICED' && payingFine.feeInvoiceLineId ? 'INVOICE' : 'LIBRARY_FINE'}
          invoiceId={
            payingFine.status === 'INVOICED' && payingFine.feeInvoiceLineId
              ? payingFine.feeInvoiceLineId
              : undefined
          }
          loanId={
            payingFine.status === 'INVOICED' && payingFine.feeInvoiceLineId
              ? undefined
              : (payingFine.loanId ?? payingFine.id)
          }
          amountCents={Math.round(payingFine.amount * 100)}
          email={profile?.email ?? undefined}
          title={
            payingFine.feeInvoiceNumber
              ? `Pay library fine (${payingFine.feeInvoiceNumber})`
              : 'Pay library fine'
          }
          description={`${payingFine.bookTitle ?? 'Library fine'} · ${payingFine.memberName} (${payingFine.memberIdentifier})`}
          onSuccess={() => {
            fineStatusMutation.mutate({ fine: payingFine, status: 'PAID' });
            setPayingFine(null);
          }}
        />
      ) : null}
    </div>
  );
}
