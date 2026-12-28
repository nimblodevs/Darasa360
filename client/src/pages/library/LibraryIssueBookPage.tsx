import { AlertTriangle, ArrowLeft, Barcode, Check, Search } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { formatDate } from '@/lib/format';
import {
  getLibraryBook,
  getLibrarySettings,
  issueLibraryLoan,
  listLibraryBooks,
  listLibraryBorrowers,
  listLibraryCategories,
  lookupLibraryCopyByAccession,
} from '@/lib/libraryApi';
import { cn } from '@/lib/utils';
import type { LibraryBook, LibraryBorrowerType, LibraryCopy } from '@/types/types';

const controlClass =
  'h-10 w-full rounded-xl border bg-surface px-3.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/65';
const textareaClass =
  'w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/65';

const numberFormatter = new Intl.NumberFormat('en-US');

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  return new Date(base.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function daysBetweenIso(startIso: string, endIso: string): number | null {
  if (!startIso || !endIso) return null;
  const startMs = Date.parse(`${startIso}T00:00:00.000Z`);
  const endMs = Date.parse(`${endIso}T00:00:00.000Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
  return Math.round((endMs - startMs) / 86_400_000);
}

function IssueField({
  id,
  label,
  required = false,
  labelRight = null,
  error = '',
  hint = '',
  className = '',
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  labelRight?: string | null;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-foreground">
          {label}
          {required ? (
            <span aria-hidden="true" className="ml-0.5 text-error">
              *
            </span>
          ) : null}
        </label>
        {labelRight ? (
          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
            {labelRight}
          </span>
        ) : null}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const BORROWER_ROLES: Array<{ id: LibraryBorrowerType; label: string }> = [
  { id: 'STUDENT', label: 'Student' },
  { id: 'TEACHER', label: 'Teacher' },
  { id: 'STAFF', label: 'Staff' },
];

const LOAN_PRESET_DAYS = [7, 14, 30];

export default function LibraryIssueBookPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const { tenant, currentBranchId } = useWorkspace();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const routeState = (location.state as { book?: LibraryBook; copy?: LibraryCopy | null } | null) ?? null;
  const seededBook = routeState?.book ?? null;
  const seededCopy = routeState?.copy ?? null;
  const initialBookId = seededBook?.id || searchParams.get('bookId') || '';
  const initialCopyId = seededCopy?.id || searchParams.get('copyId') || '';

  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [accessionLookup, setAccessionLookup] = useState('');
  const [bookSearch, setBookSearch] = useState('');
  const [bookId, setBookId] = useState(initialBookId);
  const [copyId, setCopyId] = useState(initialCopyId);
  const [borrowerType, setBorrowerType] = useState<LibraryBorrowerType>('STUDENT');
  const [borrowerSearch, setBorrowerSearch] = useState('');
  const [borrowerId, setBorrowerId] = useState('');
  const [dueDate, setDueDate] = useState(() => addDaysIso(todayIso, 14));
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [issueAnother, setIssueAnother] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const formId = useId();
  const baseId = useId();
  const bookSelectRef = useRef<HTMLSelectElement | null>(null);
  const borrowerSelectRef = useRef<HTMLSelectElement | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['library', 'settings', schoolId],
    queryFn: () => getLibrarySettings(schoolId),
    enabled: Boolean(schoolId),
  });

  const categoriesQuery = useQuery({
    queryKey: ['library', 'categories', schoolId],
    queryFn: () => listLibraryCategories({ schoolId, includeInactive: false }),
    enabled: Boolean(schoolId),
  });

  const booksQuery = useQuery({
    queryKey: ['library', 'issue-books', schoolId, branchId],
    queryFn: () =>
      listLibraryBooks({
        schoolId,
        branchId,
        page: 1,
        pageSize: 100,
        availability: 'available',
        sort: 'title_asc',
      }),
    enabled: Boolean(schoolId),
  });

  const bookDetailQuery = useQuery({
    queryKey: ['library', 'book', schoolId, bookId],
    queryFn: () => getLibraryBook(bookId, { schoolId }),
    enabled: Boolean(schoolId && bookId),
  });

  const borrowersQuery = useQuery({
    queryKey: ['library', 'borrowers', schoolId, borrowerType, borrowerSearch],
    queryFn: () =>
      listLibraryBorrowers({
        schoolId,
        type: borrowerType,
        search: borrowerSearch,
        limit: 40,
      }),
    enabled: Boolean(schoolId),
  });

  const availableBooks = useMemo(() => {
    const items = booksQuery.data?.items ?? [];
    if (seededBook && !items.some((item) => item.id === seededBook.id)) {
      return [seededBook, ...items];
    }
    return items;
  }, [booksQuery.data?.items, seededBook]);

  const filteredBooks = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    if (!q) return availableBooks;
    return availableBooks.filter((item) => {
      if (item.id === bookId) return true;
      return `${item.title} ${item.author} ${item.isbn || ''} ${item.shelfLocation || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [availableBooks, bookSearch, bookId]);

  const selectedBook = useMemo(() => {
    if (bookDetailQuery.data && bookDetailQuery.data.id === bookId) {
      return bookDetailQuery.data;
    }
    return (
      availableBooks.find((item) => item.id === bookId) ??
      (seededBook?.id === bookId ? seededBook : null)
    );
  }, [availableBooks, bookDetailQuery.data, bookId, seededBook]);

  const availableCopies = useMemo(() => {
    const copies = (bookDetailQuery.data?.copies ?? []).filter(
      (copy) => copy.status === 'AVAILABLE'
    );
    if (
      seededCopy &&
      seededBook?.id === bookId &&
      !copies.some((copy) => copy.id === seededCopy.id)
    ) {
      return [seededCopy, ...copies];
    }
    return copies;
  }, [bookDetailQuery.data?.copies, bookId, seededBook?.id, seededCopy]);

  const selectedCopy = useMemo(
    () => availableCopies.find((copy) => copy.id === copyId) ?? null,
    [availableCopies, copyId]
  );

  const borrowers = useMemo(
    () => borrowersQuery.data?.borrowers ?? [],
    [borrowersQuery.data?.borrowers]
  );
  const selectedBorrower = useMemo(
    () => borrowers.find((person) => person.id === borrowerId) ?? null,
    [borrowers, borrowerId]
  );

  const settings = settingsQuery.data;
  const defaultPolicyDays = useMemo(() => {
    const categories = categoriesQuery.data?.categories ?? [];
    const selectedCategory = selectedBook?.categoryId
      ? categories.find((c) => c.id === selectedBook.categoryId)
      : undefined;
    if (selectedCategory?.defaultLoanDays) return selectedCategory.defaultLoanDays;
    if (borrowerType === 'STUDENT') return settings?.loanDaysStudent ?? 14;
    return settings?.loanDaysStaff ?? 30;
  }, [borrowerType, categoriesQuery.data?.categories, selectedBook, settings]);

  useEffect(() => {
    if (!dueDateTouched) {
      setDueDate(addDaysIso(todayIso, defaultPolicyDays));
    }
  }, [defaultPolicyDays, dueDateTouched, todayIso]);

  const borrowerBlockReason = useMemo(() => {
    if (!selectedBorrower) return null;
    if (selectedBorrower.memberStatus && selectedBorrower.memberStatus !== 'ACTIVE') {
      return `Membership is ${selectedBorrower.memberStatus.toLowerCase()}.`;
    }
    const maxLoans =
      borrowerType === 'STUDENT' ? (settings?.maxLoansStudent ?? 3) : (settings?.maxLoansStaff ?? 6);
    if ((selectedBorrower.activeLoansCount ?? 0) >= maxLoans) {
      return `Reached active loan limit (${selectedBorrower.activeLoansCount}/${maxLoans}).`;
    }
    const fineThreshold = settings?.blockBorrowingAtFineAmount ?? 0;
    if (fineThreshold > 0 && (selectedBorrower.unpaidFineAmount ?? 0) >= fineThreshold) {
      return `Unpaid fines (KSh ${numberFormatter.format(selectedBorrower.unpaidFineAmount ?? 0)}) exceed KSh ${numberFormatter.format(fineThreshold)} limit.`;
    }
    return null;
  }, [borrowerType, selectedBorrower, settings?.blockBorrowingAtFineAmount, settings?.maxLoansStaff, settings?.maxLoansStudent]);

  const handleBarcodeLookup = async () => {
    const code = accessionLookup.trim();
    if (!code || !schoolId) return;
    try {
      const hit = await lookupLibraryCopyByAccession(code, { schoolId });
      if (!hit) {
        toast.error(`No copy found with accession barcode "${code}".`);
        return;
      }
      if (hit.book.isReferenceOnly) {
        toast.error(`"${hit.book.title}" is reference-only and cannot be borrowed.`);
        return;
      }
      if (hit.copy.status !== 'AVAILABLE') {
        toast.error(`Copy ${hit.copy.accessionNumber} is currently ${hit.copy.status.toLowerCase()}.`);
        return;
      }
      setBookId(hit.book.id);
      setCopyId(hit.copy.id);
      toast.success(`Selected ${hit.book.title} (${hit.copy.accessionNumber}).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to look up accession number.');
    }
  };

  useEffect(() => {
    if (!initialBookId) {
      bookSelectRef.current?.focus();
    } else {
      borrowerSelectRef.current?.focus();
    }
  }, [initialBookId]);

  const errors = useMemo(() => {
    const next: Record<string, string> = {};
    if (!bookId) next.bookId = 'Select an available book to issue.';
    if (!borrowerId) next.borrowerId = 'Select a borrower.';
    if (!dueDate) next.dueDate = 'Choose a return due date.';
    else if (dueDate < todayIso) {
      next.dueDate = 'Due date cannot be earlier than today.';
    }
    return next;
  }, [bookId, borrowerId, dueDate, todayIso]);

  const visibleError = (field: string) =>
    submitAttempted || touched[field] ? errors[field] || '' : '';

  const resetForNextIssue = () => {
    setAccessionLookup('');
    setBookId('');
    setCopyId('');
    setBorrowerId('');
    setNotes('');
    setDueDateTouched(false);
    setTouched({});
    setSubmitAttempted(false);
    window.requestAnimationFrame(() => {
      bookSelectRef.current?.focus();
    });
  };

  const issueMutation = useMutation({
    mutationFn: () =>
      issueLibraryLoan(
        {
          bookId,
          copyId: copyId || undefined,
          borrowerType,
          borrowerId,
          dueDate,
          notes: notes.trim() || undefined,
        },
        { schoolId, actorId: profile?.id }
      ),
    onSuccess: async (loan) => {
      toast.success(`Issued copy ${loan.accessionNumber || ''} successfully.`);
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      if (issueAnother) {
        resetForNextIssue();
      } else {
        navigate('/library/loans');
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Unable to issue book.'),
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitAttempted(true);

    if (Object.keys(errors).length > 0) {
      if (errors.bookId) bookSelectRef.current?.focus();
      else if (errors.borrowerId) borrowerSelectRef.current?.focus();
      return;
    }

    issueMutation.mutate();
  };

  const fieldRingClass = (hasError: boolean) =>
    hasError
      ? 'border-error-border focus:border-error focus:ring-2 focus:ring-error-soft'
      : 'border-border hover:border-forest/50 focus:border-forest focus:ring-2 focus:ring-mint/50';

  const activeDurationDays = daysBetweenIso(todayIso, dueDate);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library circulation"
        title="Issue library book"
        description="Assign an available copy to a student, teacher, or staff member."
        actions={
          <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
            <Link to="/library/loans">
              <ArrowLeft className="size-3.5" />
              Circulation &amp; loans
            </Link>
          </Button>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-7 lg:col-span-8">
          <form id={formId} noValidate className="space-y-6" onSubmit={handleSubmit}>
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Book &amp; copy selection</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Scan a copy barcode or select an available title from the catalog.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <IssueField
                  id={`${baseId}-barcode`}
                  label="Quick scan accession / barcode"
                  className="sm:col-span-2"
                >
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Barcode
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                      />
                      <input
                        id={`${baseId}-barcode`}
                        type="text"
                        value={accessionLookup}
                        onChange={(event) => setAccessionLookup(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            void handleBarcodeLookup();
                          }
                        }}
                        placeholder="Scan or enter accession code (e.g. MATH-01)..."
                        className={cn(controlClass, 'pl-10 font-mono', fieldRingClass(false))}
                      />
                    </div>
                    <Button type="button" variant="outline" onClick={() => void handleBarcodeLookup()}>
                      Find copy
                    </Button>
                  </div>
                </IssueField>

                <IssueField
                  id={`${baseId}-book-search`}
                  label="Filter available books"
                  className="sm:col-span-2"
                >
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      id={`${baseId}-book-search`}
                      type="search"
                      value={bookSearch}
                      onChange={(event) => setBookSearch(event.target.value)}
                      placeholder="Filter by title, author, ISBN, or shelf..."
                      className={cn(controlClass, 'pl-10', fieldRingClass(false))}
                    />
                  </div>
                </IssueField>

                <IssueField
                  id={`${baseId}-book`}
                  label="Book title"
                  required
                  error={visibleError('bookId')}
                >
                  <select
                    ref={bookSelectRef}
                    id={`${baseId}-book`}
                    value={bookId}
                    onChange={(event) => {
                      setBookId(event.target.value);
                      setCopyId('');
                      setTouched((prev) => ({ ...prev, bookId: true }));
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, bookId: true }))}
                    required
                    aria-invalid={Boolean(visibleError('bookId'))}
                    className={cn(controlClass, fieldRingClass(Boolean(visibleError('bookId'))))}
                  >
                    <option value="">
                      {booksQuery.isLoading
                        ? 'Loading available books…'
                        : filteredBooks.length
                          ? 'Select an available book…'
                          : 'No matching available books'}
                    </option>
                    {filteredBooks.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} — {item.author} ({item.availableCopies} available)
                      </option>
                    ))}
                  </select>
                </IssueField>

                <IssueField
                  id={`${baseId}-copy`}
                  label="Physical copy"
                  hint={
                    bookId
                      ? availableCopies.length > 0
                        ? `${availableCopies.length} ${
                            availableCopies.length === 1 ? 'copy' : 'copies'
                          } ready on shelf`
                        : bookDetailQuery.isLoading
                          ? 'Checking copy inventory…'
                          : 'Auto-assigns next available copy'
                      : 'Select a book first to choose a specific accession number'
                  }
                >
                  <select
                    id={`${baseId}-copy`}
                    value={copyId}
                    disabled={!bookId}
                    onChange={(event) => setCopyId(event.target.value)}
                    className={cn(
                      controlClass,
                      'font-mono tabular-nums disabled:cursor-not-allowed disabled:opacity-60',
                      fieldRingClass(false)
                    )}
                  >
                    <option value="">Auto-assign next available copy</option>
                    {availableCopies.map((copy) => (
                      <option key={copy.id} value={copy.id}>
                        {copy.accessionNumber}
                        {copy.conditionNote ? ` · ${copy.conditionNote}` : ''}
                      </option>
                    ))}
                  </select>
                </IssueField>
              </div>
            </div>

            <div className="space-y-4 border-t border-border/70 pt-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Borrower</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Select whether the copy is going to a student, teacher, or staff member.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-foreground">Borrower role</span>
                  <div
                    role="group"
                    aria-label="Borrower role"
                    className="inline-flex w-full items-center gap-1 rounded-xl bg-soft p-1 sm:w-auto"
                  >
                    {BORROWER_ROLES.map((role) => {
                      const active = borrowerType === role.id;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setBorrowerType(role.id);
                            setBorrowerId('');
                          }}
                          className={cn(
                            'h-9 flex-1 shrink-0 whitespace-nowrap rounded-lg px-4 text-xs font-semibold transition-colors sm:flex-initial',
                            active
                              ? 'bg-surface text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {role.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <IssueField id={`${baseId}-borrower-search`} label="Search borrower">
                    <div className="relative">
                      <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                      />
                      <input
                        id={`${baseId}-borrower-search`}
                        type="search"
                        value={borrowerSearch}
                        onChange={(event) => setBorrowerSearch(event.target.value)}
                        placeholder="Name or admission / staff ID..."
                        className={cn(controlClass, 'pl-10', fieldRingClass(false))}
                      />
                    </div>
                  </IssueField>

                  <IssueField
                    id={`${baseId}-borrower`}
                    label="Select borrower"
                    required
                    error={visibleError('borrowerId')}
                  >
                    <select
                      ref={borrowerSelectRef}
                      id={`${baseId}-borrower`}
                      value={borrowerId}
                      onChange={(event) => {
                        setBorrowerId(event.target.value);
                        setTouched((prev) => ({ ...prev, borrowerId: true }));
                      }}
                      onBlur={() => setTouched((prev) => ({ ...prev, borrowerId: true }))}
                      required
                      aria-invalid={Boolean(visibleError('borrowerId'))}
                      className={cn(
                        controlClass,
                        fieldRingClass(Boolean(visibleError('borrowerId')))
                      )}
                    >
                      <option value="">
                        {borrowersQuery.isLoading
                          ? 'Loading borrowers…'
                          : borrowers.length
                            ? 'Select borrower…'
                            : 'No matching borrowers'}
                      </option>
                      {borrowers.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.fullName} · {person.identifier}
                        </option>
                      ))}
                    </select>
                  </IssueField>
                </div>
              </div>
            </div>

            <div className="space-y-4 border-t border-border/70 pt-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Loan schedule &amp; notes
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Set the expected return date and add any checkout condition notes.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
                  <DatePicker
                    label="Return due date"
                    name="libraryLoanDueDate"
                    value={dueDate}
                    minDate={todayIso}
                    error={visibleError('dueDate')}
                    onChange={(nextDate) => {
                      setDueDateTouched(true);
                      setDueDate(nextDate);
                      setTouched((prev) => ({ ...prev, dueDate: true }));
                    }}
                    required
                  />

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-foreground">
                      Quick loan duration
                    </span>
                    <div
                      role="group"
                      aria-label="Quick loan duration"
                      className="inline-flex w-full items-center gap-1 rounded-xl bg-soft p-1 sm:w-auto"
                    >
                      {LOAN_PRESET_DAYS.map((days) => {
                        const active = activeDurationDays === days;
                        return (
                          <button
                            key={days}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setDueDateTouched(true);
                              setDueDate(addDaysIso(todayIso, days));
                              setTouched((prev) => ({ ...prev, dueDate: true }));
                            }}
                            className={cn(
                              'h-8 flex-1 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold tabular-nums transition-colors sm:flex-initial',
                              active
                                ? 'bg-surface text-foreground shadow-xs'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            {days} days
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

              <IssueField
                id={`${baseId}-notes`}
                label="Checkout note"
                labelRight={`${notes.length} / 300`}
              >
                <textarea
                  id={`${baseId}-notes`}
                  rows={2}
                  maxLength={300}
                  className={cn(textareaClass, 'resize-y', fieldRingClass(false))}
                  placeholder="Optional condition check, class assignment, or borrowing note..."
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </IssueField>
            </div>
          </form>
        </section>

        <aside className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6 lg:sticky lg:top-6 lg:col-span-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Checkout summary</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Verify book, copy, borrower, and due date before confirming.
              </p>
            </div>

            <dl className="space-y-3 text-xs">
              <div>
                <dt className="font-medium text-muted-foreground">Book</dt>
                <dd className="mt-0.5 break-words text-sm font-semibold text-foreground">
                  {selectedBook?.title || 'No book selected'}
                </dd>
                {selectedBook?.author ? (
                  <dd className="mt-0.5 text-xs text-muted-foreground">
                    {selectedBook.author}
                    {selectedBook.shelfLocation ? ` · ${selectedBook.shelfLocation}` : ''}
                  </dd>
                ) : null}
              </div>

              <div className="border-t border-border/70 pt-3">
                <dt className="font-medium text-muted-foreground">Copy accession</dt>
                <dd className="mt-0.5 font-mono text-xs font-semibold text-foreground tabular-nums">
                  {selectedCopy?.accessionNumber || (bookId ? 'Next available copy' : '—')}
                </dd>
              </div>

              <div className="border-t border-border/70 pt-3">
                <dt className="font-medium text-muted-foreground">Borrower</dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground">
                  {selectedBorrower?.fullName || 'No borrower selected'}
                </dd>
                <dd className="mt-0.5 text-xs text-muted-foreground">
                  {selectedBorrower
                    ? `${selectedBorrower.identifier} · ${
                        borrowerType.charAt(0) + borrowerType.slice(1).toLowerCase()
                      }`
                    : `${borrowerType.charAt(0) + borrowerType.slice(1).toLowerCase()} role selected`}
                </dd>
              </div>

              <div className="border-t border-border/70 pt-3">
                <dt className="font-medium text-muted-foreground">Return due date</dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                  {dueDate ? formatDate(dueDate) : 'Not set'}
                  {activeDurationDays !== null && activeDurationDays >= 0 ? (
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                      ({activeDurationDays} {activeDurationDays === 1 ? 'day' : 'days'})
                    </span>
                  ) : null}
                </dd>
                {selectedBook?.dailyFineAmount !== undefined ? (
                  <dd className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {Number(selectedBook.dailyFineAmount) > 0
                      ? `Overdue fine: KSh ${numberFormatter.format(Number(selectedBook.dailyFineAmount))}/day`
                      : 'No daily overdue fine'}
                  </dd>
                ) : null}
              </div>
            </dl>
          </div>

          <div className="space-y-3 border-t border-border/70 pt-4">
            {selectedBook?.isReferenceOnly ? (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-error-border bg-error-soft p-3 text-xs text-error">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>This title is marked reference-only and cannot be checked out.</span>
              </div>
            ) : null}

            {borrowerBlockReason ? (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-error-border bg-error-soft p-3 text-xs text-error">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{borrowerBlockReason}</span>
              </div>
            ) : selectedBorrower ? (
              <p className="text-xs text-muted-foreground tabular-nums">
                Active loans: {selectedBorrower.activeLoansCount ?? 0} · Unpaid fines: KSh{' '}
                {numberFormatter.format(selectedBorrower.unpaidFineAmount ?? 0)}
              </p>
            ) : null}

            <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-foreground select-none">
              <input
                type="checkbox"
                checked={issueAnother}
                onChange={(event) => setIssueAnother(event.target.checked)}
                className="size-4 rounded border-border accent-forest"
              />
              Issue another book after checkout
            </label>

            <Button
              type="submit"
              form={formId}
              disabled={issueMutation.isPending || Boolean(borrowerBlockReason) || Boolean(selectedBook?.isReferenceOnly)}
              className="w-full"
            >
              <Check aria-hidden="true" className="size-4" />
              {issueMutation.isPending ? 'Issuing…' : 'Confirm checkout'}
            </Button>

            <Button variant="outline" asChild className="w-full">
              <Link to="/library">Cancel</Link>
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
