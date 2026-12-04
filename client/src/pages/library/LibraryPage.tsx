import {
  AlertCircle,
  BookCopy,
  BookMarked,
  BookOpen,
  BookPlus,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
  addLibraryBookCopies,
  createLibraryCategory,
  getLibraryBook,
  getLibrarySummary,
  listLibraryBooks,
  listLibraryCategories,
  listLibraryLoans,
  markLibraryFinePaid,
  renewLibraryLoan,
  returnLibraryLoan,
  updateLibraryCategory,
  updateLibraryCopy,
} from '@/lib/libraryApi';
import { cn } from '@/lib/utils';
import type {
  LibraryBook,
  LibraryBorrowerType,
  LibraryCopy,
  LibraryCopyStatus,
  LibraryLoan,
  LibraryLoanStatus,
  LibraryReturnCondition,
} from '@/types/types';

const libraryQueryKeys = {
  all: ['library'] as const,
  summary: (schoolId: string, branchId: string, borrowerId?: string) =>
    ['library', 'summary', schoolId, branchId, borrowerId ?? 'all'] as const,
  categories: (schoolId: string) => ['library', 'categories', schoolId] as const,
  books: (schoolId: string, branchId: string, filters: Record<string, unknown>) =>
    ['library', 'books', schoolId, branchId, filters] as const,
  bookDetail: (schoolId: string, bookId: string) => ['library', 'book', schoolId, bookId] as const,
  loans: (schoolId: string, branchId: string, filters: Record<string, unknown>) =>
    ['library', 'loans', schoolId, branchId, filters] as const,
};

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

function SummarySkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="rounded-2xl border border-border bg-surface p-5">
          <div className="h-3 w-24 rounded bg-soft animate-pulse motion-reduce:animate-none" />
          <div className="mt-3 h-8 w-20 rounded bg-soft animate-pulse motion-reduce:animate-none" />
          <div className="mt-2 h-3 w-32 rounded bg-soft animate-pulse motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-busy="true" className="divide-y divide-border/60">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 py-3.5">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-4 w-56 rounded bg-soft animate-pulse motion-reduce:animate-none" />
            <div className="h-3 w-40 rounded bg-soft animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="h-8 w-24 shrink-0 rounded-xl bg-soft animate-pulse motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

function BookCopiesDialog({
  bookId,
  schoolId,
  canManage,
  onClose,
  onQuickIssue,
}: {
  bookId: string;
  schoolId: string;
  canManage: boolean;
  onClose: () => void;
  onQuickIssue: (book: LibraryBook, copy: LibraryCopy | null) => void;
}) {
  const queryClient = useQueryClient();
  const [addCount, setAddCount] = useState('1');
  const [addPrefix, setAddPrefix] = useState('LIB');

  const detailQuery = useQuery({
    queryKey: libraryQueryKeys.bookDetail(schoolId, bookId),
    queryFn: () => getLibraryBook(bookId, { schoolId }),
    enabled: Boolean(bookId && schoolId),
  });

  const addCopiesMutation = useMutation({
    mutationFn: () =>
      addLibraryBookCopies(
        bookId,
        {
          count: Math.max(1, Number(addCount || 1)),
          accessionPrefix: addPrefix.trim() || 'LIB',
        },
        { schoolId }
      ),
    onSuccess: async () => {
      toast.success('Book copies added to inventory.');
      await queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to add copies.')),
  });

  const copyStatusMutation = useMutation({
    mutationFn: ({ copyId, status }: { copyId: string; status: LibraryCopyStatus }) =>
      updateLibraryCopy(copyId, { status }),
    onSuccess: async () => {
      toast.success('Copy status updated.');
      await queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update copy status.')),
  });

  const book = detailQuery.data;
  const copies = book?.copies ?? [];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{book?.title || 'Book inventory'}</DialogTitle>
          <DialogDescription>
            {book
              ? `${book.author}${book.shelfLocation ? ` · ${book.shelfLocation}` : ''}${book.isbn ? ` · ISBN ${book.isbn}` : ''}`
              : 'Inspect physical copies and accession numbers.'}
          </DialogDescription>
        </DialogHeader>

        {detailQuery.isLoading ? (
          <TableSkeleton rows={4} />
        ) : detailQuery.isError ? (
          <p role="alert" className="text-sm text-error">
            {errorText(detailQuery.error, 'Unable to load book inventory.')}
          </p>
        ) : (
          <div className="space-y-5">
            {canManage ? (
              <form
                className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-soft/60 p-3.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  addCopiesMutation.mutate();
                }}
              >
                <div className="w-28 space-y-1">
                  <Label htmlFor="copy-add-count">Add copies</Label>
                  <Input
                    id="copy-add-count"
                    type="number"
                    min={1}
                    max={50}
                    value={addCount}
                    onChange={(event) => setAddCount(event.target.value)}
                  />
                </div>
                <div className="w-36 space-y-1">
                  <Label htmlFor="copy-add-prefix">Accession prefix</Label>
                  <Input
                    id="copy-add-prefix"
                    value={addPrefix}
                    onChange={(event) => setAddPrefix(event.target.value)}
                    maxLength={30}
                  />
                </div>
                <Button type="submit" size="sm" disabled={addCopiesMutation.isPending}>
                  <Plus className="h-3.5 w-3.5" />
                  {addCopiesMutation.isPending ? 'Adding…' : 'Add copies'}
                </Button>
              </form>
            ) : null}

            <div className="divide-y divide-border/60">
              {copies.map((copy) => (
                <div
                  key={copy.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-foreground tabular-nums">
                      {copy.accessionNumber}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {copy.status === 'AVAILABLE' ? 'Available' : copy.status.toLowerCase()}
                      {copy.acquiredDate ? ` · Acquired ${formatDate(copy.acquiredDate)}` : ''}
                      {copy.conditionNote ? ` · ${copy.conditionNote}` : ''}
                    </p>
                  </div>

                  {canManage && book ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {copy.status === 'AVAILABLE' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onQuickIssue(book, copy)}
                        >
                          Issue copy
                        </Button>
                      ) : null}
                      {copy.status !== 'ISSUED' ? (
                        <select
                          aria-label={`Status for ${copy.accessionNumber}`}
                          value={copy.status}
                          disabled={copyStatusMutation.isPending}
                          onChange={(event) =>
                            copyStatusMutation.mutate({
                              copyId: copy.id,
                              status: event.target.value as LibraryCopyStatus,
                            })
                          }
                          className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground outline-none focus:border-forest"
                        >
                          <option value="AVAILABLE">Available</option>
                          <option value="RESERVED">Reserved</option>
                          <option value="MAINTENANCE">Maintenance</option>
                          <option value="DAMAGED">Damaged</option>
                          <option value="LOST">Lost</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground">Checked out</span>
                      )}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function BookDetailsDialog({
  initialBook,
  schoolId,
  canManage,
  onClose,
  onEdit,
  onManageCopies,
  onQuickIssue,
}: {
  initialBook: Pick<LibraryBook, 'id' | 'title' | 'author'> & Partial<LibraryBook>;
  schoolId: string;
  canManage: boolean;
  onClose: () => void;
  onEdit: (book: LibraryBook) => void;
  onManageCopies: (bookId: string) => void;
  onQuickIssue: (book: LibraryBook, copy: LibraryCopy | null) => void;
}) {
  const detailQuery = useQuery({
    queryKey: libraryQueryKeys.bookDetail(schoolId, initialBook.id),
    queryFn: () => getLibraryBook(initialBook.id, { schoolId }),
    enabled: Boolean(initialBook.id && schoolId),
  });

  const book = (detailQuery.data ?? initialBook) as LibraryBook;
  const copies = detailQuery.data?.copies ?? [];
  const totalCopies = book.totalCopies ?? copies.length ?? 0;
  const availableCopies =
    book.availableCopies ?? copies.filter((copy) => copy.status === 'AVAILABLE').length;

  const metadataItems: Array<{ label: string; value: string; mono?: boolean; tabular?: boolean }> = [
    { label: 'Author', value: book.author || '—' },
    { label: 'Category', value: book.categoryName || 'Uncategorized' },
    { label: 'Subject area', value: book.subjectArea || '—' },
    { label: 'Grade / class level', value: book.gradeLevel || '—' },
    { label: 'ISBN', value: book.isbn || '—', mono: Boolean(book.isbn) },
    { label: 'Publisher', value: book.publisher || '—' },
    {
      label: 'Publication year',
      value: book.publicationYear ? String(book.publicationYear) : '—',
      tabular: true,
    },
    { label: 'Edition', value: book.edition || '—' },
    ...(book.createdAt
      ? [{ label: 'Cataloged on', value: formatDate(book.createdAt), tabular: true }]
      : []),
  ];

  const subtitle = [book.subtitle, book.author, book.categoryName || book.subjectArea]
    .filter(Boolean)
    .join(' · ');

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-3xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{book.title || 'Book details'}</DialogTitle>
          <DialogDescription>{subtitle || 'Catalog details and copy availability.'}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid gap-4 border-b border-border/70 pb-5 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Availability</p>
              <p className="mt-1 text-base font-semibold text-foreground tabular-nums">
                <span className={availableCopies > 0 ? 'text-forest' : 'text-error'}>
                  {availableCopies}
                </span>{' '}
                <span className="text-sm font-normal text-muted-foreground">
                  / {totalCopies} {totalCopies === 1 ? 'copy' : 'copies'}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {availableCopies > 0 ? 'Available for checkout' : 'All copies checked out'}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">Shelf location</p>
              <p className="mt-1 text-base font-semibold text-foreground">
                {book.shelfLocation || 'Not assigned'}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {book.isActive === false ? 'Archived title' : 'Active catalog title'}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">Daily overdue fine</p>
              <p className="mt-1 text-base font-semibold text-foreground tabular-nums">
                {Number(book.dailyFineAmount || 0) > 0
                  ? `KSh ${numberFormatter.format(Number(book.dailyFineAmount))}`
                  : 'No daily fine'}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Per overdue day</p>
            </div>
          </div>

          <dl className="grid gap-x-6 gap-y-4 border-b border-border/70 pb-5 sm:grid-cols-2 lg:grid-cols-3">
            {metadataItems.map((item) => (
              <div key={item.label} className="min-w-0">
                <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
                <dd
                  className={cn(
                    'mt-1 break-words text-sm font-medium text-foreground',
                    item.mono && 'font-mono text-xs tabular-nums',
                    item.tabular && 'tabular-nums'
                  )}
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="border-b border-border/70 pb-5">
            <h3 className="text-xs font-semibold text-muted-foreground">Description &amp; notes</h3>
            <p className="mt-1.5 text-sm leading-6 text-foreground">
              {book.description || 'No catalog description or notes recorded for this title.'}
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground tabular-nums">
                Physical copies ({copies.length || totalCopies})
              </h3>
              {canManage && book.id ? (
                <Button variant="outline" size="sm" onClick={() => onManageCopies(book.id)}>
                  <BookCopy className="h-3.5 w-3.5" />
                  Manage copies
                </Button>
              ) : null}
            </div>

            {detailQuery.isLoading && copies.length === 0 ? (
              <TableSkeleton rows={3} />
            ) : detailQuery.isError ? (
              <p role="alert" className="text-xs text-error">
                {errorText(detailQuery.error, 'Unable to load copy inventory.')}
              </p>
            ) : copies.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No individual copy records returned for this title.
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {copies.map((copy) => (
                  <li
                    key={copy.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-foreground tabular-nums">
                        {copy.accessionNumber}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        <span>
                          {copy.status === 'AVAILABLE'
                            ? 'Available'
                            : copy.status === 'ISSUED'
                              ? 'Checked out'
                              : copy.status.toLowerCase()}
                        </span>
                        {copy.acquiredDate ? ` · Acquired ${formatDate(copy.acquiredDate)}` : ''}
                        {copy.conditionNote ? ` · ${copy.conditionNote}` : ''}
                      </p>
                    </div>
                    {canManage && copy.status === 'AVAILABLE' ? (
                      <Button size="sm" variant="outline" onClick={() => onQuickIssue(book, copy)}>
                        Issue copy
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter className="flex-wrap justify-between gap-2 pt-2 sm:justify-between">
          {canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => onEdit(book)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit book
              </Button>
              <Button
                size="sm"
                disabled={availableCopies < 1}
                onClick={() => onQuickIssue(book, null)}
              >
                <UserCheck className="h-3.5 w-3.5" />
                Issue book
              </Button>
            </div>
          ) : (
            <span />
          )}
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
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
  const [fineAmountOverride, setFineAmountOverride] = useState(
    String(loan.estimatedFine ?? 0)
  );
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
      await queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all });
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
              <option value="GOOD">Good condition (return to shelf)</option>
              <option value="DAMAGED">Damaged (needs repair)</option>
              <option value="LOST">Lost (mark copy lost)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="return-fine">Fine amount (KSh)</Label>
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
              Fine paid upon return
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
  todayIso,
  onClose,
}: {
  loan: LibraryLoan;
  todayIso: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const baseDate = loan.dueDate >= todayIso ? loan.dueDate : todayIso;
  const [dueDate, setDueDate] = useState(() => addDaysIso(baseDate, 7));

  const renewMutation = useMutation({
    mutationFn: () => renewLibraryLoan(loan.id, { dueDate }),
    onSuccess: async () => {
      toast.success('Loan due date extended.');
      await queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all });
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
            {loan.bookTitle} ({loan.accessionNumber}) · Current due date {formatDate(loan.dueDate)}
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

type LibraryTab = 'catalog' | 'loans' | 'categories';
type BookSearchBy = 'all' | 'title' | 'author' | 'isbn';
type BookAvailabilityFilter = 'all' | 'available' | 'out';
type BookSortOption = 'title_asc' | 'title_desc' | 'author_asc' | 'available_desc' | 'newest';

export default function LibraryPage() {
  const { profile, user } = useAuth();
  const { tenant, currentBranchId, isAdmin, isPlatformAdmin, canAction } = useWorkspace();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const canManageLibrary =
    isAdmin ||
    isPlatformAdmin ||
    canAction('library', 'add') ||
    canAction('library', 'edit');

  const scopedBorrowerId = canManageLibrary ? undefined : profile?.id ?? user?.id;

  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [activeTab, setActiveTab] = useState<LibraryTab>('catalog');

  const [bookSearch, setBookSearch] = useState('');
  const [debouncedBookSearch, setDebouncedBookSearch] = useState('');
  const [bookSearchBy, setBookSearchBy] = useState<BookSearchBy>('all');
  const [bookCategoryId, setBookCategoryId] = useState('');
  const [bookSubjectArea, setBookSubjectArea] = useState('');
  const [bookAvailability, setBookAvailability] = useState<BookAvailabilityFilter>('all');
  const [bookSort, setBookSort] = useState<BookSortOption>('title_asc');
  const [bookPage, setBookPage] = useState(1);
  const catalogSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedBookSearch(bookSearch),
      bookSearch === '' ? 0 : 200
    );
    return () => window.clearTimeout(timer);
  }, [bookSearch]);

  useEffect(() => {
    if (activeTab !== 'catalog') return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      catalogSearchInputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab]);

  const [loanSearch, setLoanSearch] = useState('');
  const [loanStatus, setLoanStatus] = useState<'ACTIVE' | LibraryLoanStatus | 'all'>('ACTIVE');
  const [loanBorrowerType, setLoanBorrowerType] = useState<'all' | LibraryBorrowerType>('all');
  const [loanPage, setLoanPage] = useState(1);

  const [viewingBook, setViewingBook] = useState<
    (Pick<LibraryBook, 'id' | 'title' | 'author'> & Partial<LibraryBook>) | null
  >(null);
  const [inspectingBookId, setInspectingBookId] = useState<string | null>(null);
  const [returningLoan, setReturningLoan] = useState<LibraryLoan | null>(null);
  const [renewingLoan, setRenewingLoan] = useState<LibraryLoan | null>(null);
  const [payingFineLoan, setPayingFineLoan] = useState<{ loan: LibraryLoan; amountMajor: number } | null>(null);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryCode, setNewCategoryCode] = useState('');
  const [newCategoryDescription, setNewCategoryDescription] = useState('');

  const openIssueBookPage = (book: LibraryBook | null = null, copy: LibraryCopy | null = null) => {
    const params = new URLSearchParams();
    if (book?.id) params.set('bookId', book.id);
    if (copy?.id) params.set('copyId', copy.id);
    const query = params.toString();
    navigate(query ? `/library/issue?${query}` : '/library/issue', {
      state: book ? { book, copy } : undefined,
    });
  };

  const summaryQuery = useQuery({
    queryKey: libraryQueryKeys.summary(schoolId, branchId, scopedBorrowerId),
    queryFn: () =>
      getLibrarySummary({
        schoolId,
        branchId,
        borrowerId: scopedBorrowerId,
      }),
    enabled: Boolean(schoolId),
  });

  const categoriesQuery = useQuery({
    queryKey: libraryQueryKeys.categories(schoolId),
    queryFn: () =>
      listLibraryCategories({
        schoolId,
        includeInactive: canManageLibrary,
      }),
    enabled: Boolean(schoolId),
  });

  const booksQuery = useQuery({
    queryKey: libraryQueryKeys.books(schoolId, branchId, {
      page: bookPage,
      search: debouncedBookSearch,
      searchBy: bookSearchBy,
      categoryId: bookCategoryId,
      subjectArea: bookSubjectArea,
      availability: bookAvailability,
      sort: bookSort,
    }),
    queryFn: () =>
      listLibraryBooks({
        schoolId,
        branchId,
        page: bookPage,
        pageSize: 12,
        search: debouncedBookSearch,
        searchBy: bookSearchBy,
        categoryId: bookCategoryId || undefined,
        subjectArea: bookSubjectArea || undefined,
        availability: bookAvailability,
        sort: bookSort,
      }),
    enabled: Boolean(schoolId),
  });

  const catalogSubjectsQuery = useQuery({
    queryKey: ['library', 'book-subjects', schoolId, branchId],
    queryFn: () => listLibraryBooks({ schoolId, branchId, page: 1, pageSize: 100 }),
    enabled: Boolean(schoolId),
    staleTime: 60_000,
  });

  const loansQuery = useQuery({
    queryKey: libraryQueryKeys.loans(schoolId, branchId, {
      page: loanPage,
      search: loanSearch,
      status: loanStatus,
      borrowerType: loanBorrowerType,
      borrowerId: scopedBorrowerId,
    }),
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

  const createCategoryMutation = useMutation({
    mutationFn: () =>
      createLibraryCategory(
        {
          name: newCategoryName.trim(),
          code: newCategoryCode.trim() || undefined,
          description: newCategoryDescription.trim() || undefined,
        },
        { schoolId }
      ),
    onSuccess: async () => {
      toast.success('Library category created.');
      setNewCategoryName('');
      setNewCategoryCode('');
      setNewCategoryDescription('');
      await queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to create category.')),
  });

  const toggleCategoryMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateLibraryCategory(id, { isActive }),
    onSuccess: async () => {
      toast.success('Category status updated.');
      await queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update category.')),
  });

  const markFinePaidMutation = useMutation({
    mutationFn: (loanId: string) => markLibraryFinePaid(loanId, true),
    onSuccess: async () => {
      toast.success('Overdue fine marked as paid.');
      await queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to mark fine paid.')),
  });

  const summary = summaryQuery.data;
  const categories = categoriesQuery.data?.categories ?? [];
  const activeCategories = categories.filter((c) => c.isActive);
  const books = booksQuery.data?.items ?? [];
  const bookPagination = booksQuery.data?.pagination;
  const loans = loansQuery.data?.items ?? [];
  const loanPagination = loansQuery.data?.pagination;

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of catalogSubjectsQuery.data?.items ?? []) {
      if (item.subjectArea?.trim()) set.add(item.subjectArea.trim());
    }
    if (bookSubjectArea.trim()) set.add(bookSubjectArea.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalogSubjectsQuery.data?.items, bookSubjectArea]);

  const hasActiveCatalogFilters = Boolean(
    bookSearch.trim() ||
      bookSearchBy !== 'all' ||
      bookCategoryId ||
      bookSubjectArea ||
      bookAvailability !== 'all' ||
      bookSort !== 'title_asc'
  );

  const resetCatalogFilters = () => {
    setBookSearch('');
    setDebouncedBookSearch('');
    setBookSearchBy('all');
    setBookCategoryId('');
    setBookSubjectArea('');
    setBookAvailability('all');
    setBookSort('title_asc');
    setBookPage(1);
  };

  const handleExportBooksCsv = async () => {
    if (isExportingCsv || booksQuery.isLoading || books.length === 0) return;
    setIsExportingCsv(true);
    try {
      let exportRows = books;
      if ((bookPagination?.totalPages ?? 1) > 1) {
        const collected: LibraryBook[] = [];
        let page = 1;
        let totalPages = 1;
        do {
          const response = await listLibraryBooks({
            schoolId,
            branchId,
            page,
            pageSize: 100,
            search: debouncedBookSearch,
            searchBy: bookSearchBy,
            categoryId: bookCategoryId || undefined,
            subjectArea: bookSubjectArea || undefined,
            availability: bookAvailability,
            sort: bookSort,
          });
          collected.push(...response.items);
          totalPages = response.pagination.totalPages;
          page += 1;
        } while (page <= totalPages && page <= 100);
        exportRows = collected;
      }

      downloadCsv(
        `library-books-${todayIso}.csv`,
        [
          { header: 'Title', value: (row) => row.title },
          { header: 'Subtitle', value: (row) => row.subtitle ?? '' },
          { header: 'Author', value: (row) => row.author },
          { header: 'ISBN', value: (row) => row.isbn ?? '' },
          {
            header: 'Category',
            value: (row) => row.categoryName || row.subjectArea || 'General',
          },
          { header: 'Subject Area', value: (row) => row.subjectArea ?? '' },
          { header: 'Grade Level', value: (row) => row.gradeLevel ?? '' },
          { header: 'Publisher', value: (row) => row.publisher ?? '' },
          { header: 'Publication Year', value: (row) => row.publicationYear ?? '' },
          { header: 'Edition', value: (row) => row.edition ?? '' },
          { header: 'Shelf Location', value: (row) => row.shelfLocation ?? '' },
          { header: 'Available Copies', value: (row) => row.availableCopies },
          { header: 'Total Copies', value: (row) => row.totalCopies },
          { header: 'Daily Fine (KSh)', value: (row) => Number(row.dailyFineAmount ?? 0) },
        ],
        exportRows
      );

      toast.success(
        `Exported ${exportRows.length} ${exportRows.length === 1 ? 'book' : 'books'} to CSV.`
      );
    } catch (error) {
      toast.error(errorText(error, 'Unable to export books.'));
    } finally {
      setIsExportingCsv(false);
    }
  };

  const searchPlaceholder =
    bookSearchBy === 'isbn'
      ? 'Enter ISBN-10 or ISBN-13 (hyphens optional)...'
      : bookSearchBy === 'title'
        ? 'Search by book title or subtitle...'
        : bookSearchBy === 'author'
          ? 'Search by author name...'
          : 'Search by ISBN, title, author, subject, or shelf...';

  const selectedCategoryName = activeCategories.find((c) => c.id === bookCategoryId)?.name;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Learning resources"
        title="Library management"
        description={
          canManageLibrary
            ? 'Catalog school books, track accession copies, and manage student and staff borrowing.'
            : 'Browse the school book catalog and review your active library loans.'
        }
        actions={
          canManageLibrary ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
                <Link to="/library/issue">
                  <UserCheck className="h-4 w-4" />
                  Issue book
                </Link>
              </Button>
              <Button size="sm" asChild className="whitespace-nowrap">
                <Link to="/library/new">
                  <BookPlus className="h-4 w-4" />
                  Add book
                </Link>
              </Button>
            </div>
          ) : null
        }
      />

      {summaryQuery.isLoading ? (
        <SummarySkeleton />
      ) : (
        <section
          aria-label="Library overview metrics"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <Card className="paper-surface">
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Catalog titles</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                    {numberFormatter.format(summary?.totalTitles ?? 0)}
                  </p>
                </div>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mint-soft text-forest">
                  <BookOpen aria-hidden="true" className="size-[18px]" />
                </span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                {numberFormatter.format(summary?.totalCopies ?? 0)} total copies ·{' '}
                {numberFormatter.format(summary?.categoriesCount ?? 0)} categories
              </p>
            </CardContent>
          </Card>

          <Card className="paper-surface">
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Available on shelf</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                    {numberFormatter.format(summary?.availableCopies ?? 0)}
                  </p>
                </div>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mint-soft text-forest">
                  <BookCopy aria-hidden="true" className="size-[18px]" />
                </span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Ready for checkout</p>
            </CardContent>
          </Card>

          <Card className="paper-surface">
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {summary?.scopedToBorrower ? 'My active loans' : 'Books issued'}
                  </p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                    {numberFormatter.format(summary?.activeLoans ?? 0)}
                  </p>
                </div>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mint-soft text-forest">
                  <BookMarked aria-hidden="true" className="size-[18px]" />
                </span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Currently checked out</p>
            </CardContent>
          </Card>

          <Card className="paper-surface">
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Overdue &amp; unpaid fines
                  </p>
                  <p
                    className={cn(
                      'mt-2 text-3xl font-semibold tracking-tight tabular-nums',
                      (summary?.overdueLoans ?? 0) > 0 ? 'text-error' : 'text-foreground'
                    )}
                  >
                    {numberFormatter.format(summary?.overdueLoans ?? 0)}
                  </p>
                </div>
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl',
                    (summary?.overdueLoans ?? 0) > 0
                      ? 'bg-error-soft text-error'
                      : 'bg-mint-soft text-forest'
                  )}
                >
                  <CalendarClock aria-hidden="true" className="size-[18px]" />
                </span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                KSh {numberFormatter.format(summary?.outstandingFines ?? 0)} unpaid fines
              </p>
            </CardContent>
          </Card>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Library workspace sections"
          className="inline-flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-border bg-soft/60 p-1 sm:w-auto"
        >
          {[
            { id: 'catalog' as const, label: 'Book catalog', icon: BookOpen },
            {
              id: 'loans' as const,
              label: canManageLibrary ? 'Circulation & loans' : 'My borrowed books',
              icon: BookMarked,
            },
            ...(canManageLibrary
              ? [{ id: 'categories' as const, label: 'Categories', icon: Layers }]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors',
                  active
                    ? 'bg-surface text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all })}
          className="whitespace-nowrap"
        >
          <RefreshCw
            aria-hidden="true"
            className={cn(
              'size-3.5',
              booksQuery.isFetching || loansQuery.isFetching ? 'animate-spin' : ''
            )}
          />
          Refresh
        </Button>
      </div>

      {activeTab === 'catalog' ? (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-5">
          <form
            role="search"
            aria-label="Search and filter library catalog"
            onSubmit={(event) => {
              event.preventDefault();
              setDebouncedBookSearch(bookSearch);
              setBookPage(1);
            }}
            className="space-y-3"
          >
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
              <div className="relative flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  ref={catalogSearchInputRef}
                  type="search"
                  aria-label="Search library catalog"
                  aria-keyshortcuts="/"
                  placeholder={searchPlaceholder}
                  value={bookSearch}
                  onChange={(event) => {
                    setBookSearch(event.target.value);
                    setBookPage(1);
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface pr-12 pl-10 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/75 focus:border-forest focus:ring-2 focus:ring-mint/50"
                />
                <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
                  {bookSearch ? (
                    <button
                      type="button"
                      aria-label="Clear search query"
                      onClick={() => {
                        setBookSearch('');
                        setDebouncedBookSearch('');
                        setBookPage(1);
                        catalogSearchInputRef.current?.focus();
                      }}
                      className="grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-soft hover:text-foreground"
                    >
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  ) : (
                    <kbd
                      aria-hidden="true"
                      className="hidden sm:inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-border bg-soft px-1.5 font-mono text-[11px] font-medium text-muted-foreground"
                    >
                      /
                    </kbd>
                  )}
                </div>
              </div>

              <div
                role="group"
                aria-label="Search field scope"
                className="inline-flex w-full shrink-0 flex-wrap items-center gap-1 rounded-xl bg-soft p-1 sm:w-auto"
              >
                {[
                  { id: 'all' as const, label: 'All fields' },
                  { id: 'title' as const, label: 'Title' },
                  { id: 'author' as const, label: 'Author' },
                  { id: 'isbn' as const, label: 'ISBN' },
                ].map((scope) => (
                  <button
                    key={scope.id}
                    type="button"
                    aria-pressed={bookSearchBy === scope.id}
                    onClick={() => {
                      setBookSearchBy(scope.id);
                      setBookPage(1);
                    }}
                    className={cn(
                      'h-8 flex-1 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors sm:flex-initial',
                      bookSearchBy === scope.id
                        ? 'bg-surface text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {scope.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="grid flex-1 gap-3 sm:grid-cols-3">
                <select
                  aria-label="Filter by category"
                  value={bookCategoryId}
                  onChange={(event) => {
                    setBookCategoryId(event.target.value);
                    setBookPage(1);
                  }}
                  className={selectClass}
                >
                  <option value="">All categories</option>
                  {activeCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by subject"
                  value={bookSubjectArea}
                  onChange={(event) => {
                    setBookSubjectArea(event.target.value);
                    setBookPage(1);
                  }}
                  className={selectClass}
                >
                  <option value="">All subjects</option>
                  {subjectOptions.map((subject) => (
                    <option key={subject} value={subject}>
                      {subject}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Sort catalog books"
                  value={bookSort}
                  onChange={(event) => {
                    setBookSort(event.target.value as BookSortOption);
                    setBookPage(1);
                  }}
                  className={selectClass}
                >
                  <option value="title_asc">Sort: Title A–Z</option>
                  <option value="title_desc">Sort: Title Z–A</option>
                  <option value="author_asc">Sort: Author A–Z</option>
                  <option value="available_desc">Sort: Most available</option>
                  <option value="newest">Sort: Recently added</option>
                </select>
              </div>

              <div
                role="group"
                aria-label="Filter by availability"
                className="inline-flex w-full shrink-0 flex-wrap items-center gap-1 rounded-xl bg-soft p-1 lg:w-auto"
              >
                {[
                  { id: 'all' as const, label: 'All books' },
                  { id: 'available' as const, label: 'Available' },
                  { id: 'out' as const, label: 'Checked out' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={bookAvailability === opt.id}
                    onClick={() => {
                      setBookAvailability(opt.id);
                      setBookPage(1);
                    }}
                    className={cn(
                      'h-8 flex-1 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors lg:flex-initial',
                      bookAvailability === opt.id
                        ? 'bg-surface text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3.5 text-xs text-muted-foreground">
              <p className="tabular-nums">
                {booksQuery.isLoading ? (
                  'Loading catalog…'
                ) : (
                  <>
                    <span className="font-semibold text-foreground">
                      {`${numberFormatter.format(bookPagination?.total ?? books.length)} ${
                        (bookPagination?.total ?? books.length) === 1
                          ? 'matching title'
                          : 'matching titles'
                      }`}
                    </span>
                    {debouncedBookSearch.trim() ? ` · “${debouncedBookSearch.trim()}”` : ''}
                    {selectedCategoryName ? ` · ${selectedCategoryName}` : ''}
                    {bookSubjectArea ? ` · ${bookSubjectArea}` : ''}
                  </>
                )}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {hasActiveCatalogFilters ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetCatalogFilters}
                    className="whitespace-nowrap"
                  >
                    <RotateCcw className="size-3" />
                    Clear filters
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleExportBooksCsv()}
                  disabled={isExportingCsv || booksQuery.isLoading || books.length === 0}
                  className="whitespace-nowrap"
                >
                  <Download className="size-3.5" />
                  {isExportingCsv ? 'Exporting…' : 'Export to CSV'}
                </Button>
              </div>
            </div>
          </form>

          {booksQuery.isLoading ? (
            <TableSkeleton rows={5} />
          ) : booksQuery.isError ? (
            <div
              role="alert"
              className="flex flex-col items-start justify-between gap-4 rounded-xl border border-error-border bg-error-soft p-4 sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-3 text-sm text-error">
                <AlertCircle aria-hidden="true" className="size-5 shrink-0" />
                <span>{errorText(booksQuery.error, 'Unable to load catalog.')}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => void booksQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : books.length === 0 ? (
            <div className="flex flex-col items-start justify-between gap-4 py-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  No books match your current search or filters
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Try searching by partial title, author, or ISBN, or reset active filters.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hasActiveCatalogFilters ? (
                  <Button variant="outline" size="sm" onClick={resetCatalogFilters}>
                    <RotateCcw className="size-3.5" />
                    Reset filters
                  </Button>
                ) : null}
                {canManageLibrary ? (
                  <Button size="sm" asChild>
                    <Link to="/library/new">
                      <BookPlus className="size-4" />
                      Add book
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                      <th className="py-2.5 pr-4">Title &amp; details</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Shelf</th>
                      <th className="py-2.5 px-4 text-right">Copies</th>
                      <th className="py-2.5 pl-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {books.map((book) => (
                      <tr key={book.id} className="transition-colors hover:bg-soft/60">
                        <td className="py-3.5 pr-4 align-middle">
                          <button
                            type="button"
                            onClick={() => setViewingBook(book)}
                            className="cursor-pointer rounded text-left font-semibold text-foreground underline-offset-4 transition-colors hover:text-forest hover:underline"
                          >
                            {book.title}
                          </button>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <span>{book.author}</span>
                            {book.isbn ? (
                              <>
                                {' · '}
                                <span className="font-mono tabular-nums">ISBN {book.isbn}</span>
                              </>
                            ) : null}
                            {book.gradeLevel ? ` · ${book.gradeLevel}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 align-middle text-xs text-muted-foreground">
                          {book.categoryName || book.subjectArea || 'General'}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-xs font-medium text-foreground">
                          {book.shelfLocation || '—'}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right tabular-nums">
                          <span
                            className={cn(
                              'font-semibold',
                              book.availableCopies > 0 ? 'text-forest' : 'text-error'
                            )}
                          >
                            {book.availableCopies}
                          </span>
                          <span className="text-xs text-muted-foreground"> / {book.totalCopies}</span>
                        </td>
                        <td className="py-3.5 pl-4 text-right align-middle">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setInspectingBookId(book.id)}
                            >
                              Copies
                            </Button>
                            {canManageLibrary ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={book.availableCopies < 1}
                                  onClick={() => openIssueBookPage(book, null)}
                                >
                                  Issue
                                </Button>
                                <Button variant="ghost" size="icon" asChild>
                                  <Link
                                    to={`/library/books/${book.id}/edit`}
                                    state={{ book }}
                                    aria-label={`Edit ${book.title}`}
                                  >
                                    <Pencil className="size-3.5" />
                                  </Link>
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {bookPagination && bookPagination.totalPages > 1 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4 text-xs text-muted-foreground tabular-nums">
                  <span>
                    Page {bookPagination.page} of {bookPagination.totalPages} ·{' '}
                    {numberFormatter.format(bookPagination.total)} titles
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={bookPage <= 1}
                      onClick={() => setBookPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={bookPage >= bookPagination.totalPages}
                      onClick={() => setBookPage((p) => p + 1)}
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {activeTab === 'loans' ? (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-5">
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
            <TableSkeleton rows={5} />
          ) : loansQuery.isError ? (
            <div
              role="alert"
              className="flex flex-col items-start justify-between gap-4 rounded-xl border border-error-border bg-error-soft p-4 sm:flex-row sm:items-center"
            >
              <span className="text-sm text-error">
                {errorText(loansQuery.error, 'Unable to load circulation records.')}
              </span>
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
                <Button size="sm" asChild>
                  <Link to="/library/issue">
                    <UserCheck className="size-4" />
                    Issue a book
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                      <th className="py-2.5 pr-4">Book &amp; copy</th>
                      <th className="py-2.5 px-4">Borrower</th>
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
                            {loan.bookId ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingBook({
                                    id: loan.bookId,
                                    title: loan.bookTitle,
                                    author: loan.bookAuthor,
                                  })
                                }
                                className="cursor-pointer rounded text-left font-semibold text-foreground underline-offset-4 hover:text-forest hover:underline"
                              >
                                {loan.bookTitle}
                              </button>
                            ) : (
                              <p className="font-semibold text-foreground">{loan.bookTitle}</p>
                            )}
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              <span className="font-mono tabular-nums">{loan.accessionNumber}</span>
                              {' · '}
                              <span>{loan.bookAuthor}</span>
                            </p>
                          </td>
                          <td className="px-4 py-3.5 align-middle">
                            <p className="font-medium text-foreground">{loan.borrowerName}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {loan.borrowerType.toLowerCase()} · {loan.borrowerIdentifier}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 align-middle text-xs text-foreground tabular-nums">
                            {formatDate(loan.dueDate)}
                          </td>
                          <td className="px-4 py-3.5 align-middle text-xs font-semibold">
                            {loan.status === 'OVERDUE' ? (
                              <span className="text-error tabular-nums">
                                Overdue ({loan.daysOverdue}d)
                              </span>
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
                              <span
                                className={
                                  loan.finePaid ? 'text-muted-foreground' : 'font-semibold text-error'
                                }
                              >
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
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setRenewingLoan(loan)}
                                    >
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
      ) : null}

      {activeTab === 'categories' && canManageLibrary ? (
        <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <form
            className="rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-4 self-start"
            onSubmit={(event) => {
              event.preventDefault();
              if (newCategoryName.trim().length >= 2) {
                createCategoryMutation.mutate();
              }
            }}
          >
            <div>
              <h2 className="text-base font-semibold text-foreground">New book category</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Organize holdings by subject, reading level, or section.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Category name</Label>
              <div className="relative">
                <Tag className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="cat-name"
                  placeholder="e.g. Science & Reference"
                  value={newCategoryName}
                  onChange={(event) => setNewCategoryName(event.target.value)}
                  required
                  minLength={2}
                  maxLength={80}
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-code">Short code (optional)</Label>
              <Input
                id="cat-code"
                placeholder="e.g. SCI"
                value={newCategoryCode}
                onChange={(event) => setNewCategoryCode(event.target.value)}
                maxLength={20}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description (optional)</Label>
              <Input
                id="cat-desc"
                value={newCategoryDescription}
                onChange={(event) => setNewCategoryDescription(event.target.value)}
                maxLength={300}
              />
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={createCategoryMutation.isPending || newCategoryName.trim().length < 2}
            >
              <FolderPlus className="size-4" />
              {createCategoryMutation.isPending ? 'Creating…' : 'Create category'}
            </Button>
          </form>

          <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-foreground">Catalog categories</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Active and archived shelf classifications for this school.
            </p>
            {categoriesQuery.isLoading ? (
              <div className="mt-4">
                <TableSkeleton rows={3} />
              </div>
            ) : categories.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                No categories created yet. Add your first category using the form.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border/60">
                {categories.map((cat) => (
                  <li
                    key={cat.id}
                    className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {cat.name}
                        {cat.code ? (
                          <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
                            {cat.code}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {cat.bookCount ?? 0} {(cat.bookCount ?? 0) === 1 ? 'title' : 'titles'}
                        {cat.description ? ` · ${cat.description}` : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={toggleCategoryMutation.isPending}
                      onClick={() =>
                        toggleCategoryMutation.mutate({
                          id: cat.id,
                          isActive: !cat.isActive,
                        })
                      }
                    >
                      {cat.isActive ? 'Archive' : 'Restore'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}

      {viewingBook ? (
        <BookDetailsDialog
          initialBook={viewingBook}
          schoolId={schoolId}
          canManage={canManageLibrary}
          onClose={() => setViewingBook(null)}
          onEdit={(book) => {
            setViewingBook(null);
            navigate(`/library/books/${book.id}/edit`, { state: { book } });
          }}
          onManageCopies={(bookId) => {
            setViewingBook(null);
            setInspectingBookId(bookId);
          }}
          onQuickIssue={(book, copy) => {
            setViewingBook(null);
            openIssueBookPage(book, copy);
          }}
        />
      ) : null}

      {inspectingBookId ? (
        <BookCopiesDialog
          bookId={inspectingBookId}
          schoolId={schoolId}
          canManage={canManageLibrary}
          onClose={() => setInspectingBookId(null)}
          onQuickIssue={(book, copy) => {
            setInspectingBookId(null);
            openIssueBookPage(book, copy);
          }}
        />
      ) : null}

      {returningLoan ? (
        <ReturnLoanDialog
          loan={returningLoan}
          schoolId={schoolId}
          onClose={() => setReturningLoan(null)}
        />
      ) : null}

      {renewingLoan ? (
        <RenewLoanDialog
          loan={renewingLoan}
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
            void queryClient.invalidateQueries({ queryKey: libraryQueryKeys.all });
          }}
        />
      ) : null}
    </div>
  );
}
