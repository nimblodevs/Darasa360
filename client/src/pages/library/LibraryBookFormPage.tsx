import { AlertCircle, ArrowLeft, Check, Minus, Plus } from 'lucide-react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createLibraryBook,
  getLibraryBook,
  listLibraryBooks,
  listLibraryCategories,
  listLibraryShelfLocations,
  updateLibraryBook,
} from '@/lib/libraryApi';
import { cn } from '@/lib/utils';
import type { LibraryBook, LibraryCopySource } from '@/types/types';

const controlClass =
  'h-10 w-full rounded-xl border bg-surface px-3.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/65';
const textareaClass =
  'w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/65';

const numberFormatter = new Intl.NumberFormat('en-US');

interface BookFormValues {
  title: string;
  subtitle: string;
  author: string;
  isbn: string;
  categoryId: string;
  publisher: string;
  publicationYear: string;
  edition: string;
  language: string;
  classification: string;
  subjectArea: string;
  gradeLevel: string;
  shelfLocationId: string;
  shelfLocation: string;
  dailyFineAmount: string;
  replacementCost: string;
  isReferenceOnly: boolean;
  initialCopies: string;
  accessionPrefix: string;
  copySource: LibraryCopySource;
  acquisitionRef: string;
  description: string;
}

type BookFormField = keyof BookFormValues;

function sanitizeAccessionPrefix(rawPrefix: string): string {
  const cleaned = String(rawPrefix || 'LIB')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 18);
  return cleaned || 'LIB';
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  return fallback;
}

function getBookFormErrors(values: BookFormValues, isEditing: boolean): Partial<Record<BookFormField, string>> {
  const errors: Partial<Record<BookFormField, string>> = {};
  if (!values.title.trim()) {
    errors.title = 'Enter the book title.';
  }
  if (!values.author.trim()) {
    errors.author = "Enter the author's name.";
  }
  if (values.publicationYear.trim() !== '') {
    const year = Number(values.publicationYear);
    if (!Number.isInteger(year) || year < 1450 || year > 2100) {
      errors.publicationYear = 'Enter a valid year between 1450 and 2100.';
    }
  }
  if (values.dailyFineAmount.trim() !== '') {
    const fine = Number(values.dailyFineAmount);
    if (Number.isNaN(fine) || fine < 0 || fine > 10000) {
      errors.dailyFineAmount = 'Enter a fine between 0 and 10,000 KSh.';
    }
  }
  if (!isEditing) {
    const copies = Number(values.initialCopies);
    if (!Number.isInteger(copies) || copies < 1 || copies > 100) {
      errors.initialCopies = 'Enter between 1 and 100 initial copies.';
    }
  }
  return errors;
}

function createInitialValues(book: LibraryBook | null): BookFormValues {
  return {
    title: book?.title || '',
    subtitle: book?.subtitle || '',
    author: book?.author || '',
    isbn: book?.isbn || '',
    categoryId: book?.categoryId || '',
    publisher: book?.publisher || '',
    publicationYear: book?.publicationYear ? String(book.publicationYear) : '',
    edition: book?.edition || '',
    language: book?.language || 'English',
    classification: book?.classification || '',
    subjectArea: book?.subjectArea || '',
    gradeLevel: book?.gradeLevel || '',
    shelfLocationId: book?.shelfLocationId || '',
    shelfLocation: book?.shelfLocation || '',
    dailyFineAmount: book?.dailyFineAmount !== undefined ? String(book.dailyFineAmount) : '20',
    replacementCost: book?.replacementCost !== undefined && book.replacementCost !== null ? String(book.replacementCost) : '',
    isReferenceOnly: Boolean(book?.isReferenceOnly),
    initialCopies: '1',
    accessionPrefix: 'LIB',
    copySource: 'PURCHASE',
    acquisitionRef: '',
    description: book?.description || '',
  };
}

function BookField({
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

export default function LibraryBookFormPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const isEditing = Boolean(bookId);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tenant, currentBranchId } = useWorkspace();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const seededBook = ((location.state as { book?: LibraryBook } | null)?.book) ?? null;

  const categoriesQuery = useQuery({
    queryKey: ['library', 'categories', schoolId],
    queryFn: () => listLibraryCategories({ schoolId, includeInactive: false }),
    enabled: Boolean(schoolId),
  });

  const shelvesQuery = useQuery({
    queryKey: ['library', 'shelves', schoolId, branchId],
    queryFn: () => listLibraryShelfLocations({ schoolId, branchId }),
    enabled: Boolean(schoolId),
  });

  const catalogSubjectsQuery = useQuery({
    queryKey: ['library', 'book-subjects', schoolId, branchId],
    queryFn: () => listLibraryBooks({ schoolId, branchId, page: 1, pageSize: 100 }),
    enabled: Boolean(schoolId),
    staleTime: 60_000,
  });

  const bookQuery = useQuery({
    queryKey: ['library', 'book', schoolId, bookId],
    queryFn: () => getLibraryBook(bookId!, { schoolId }),
    enabled: Boolean(isEditing && bookId && schoolId),
  });

  const loadedBook = bookQuery.data ?? seededBook;
  const categories = useMemo(
    () => (categoriesQuery.data?.categories ?? []).filter((c) => c.isActive),
    [categoriesQuery.data?.categories]
  );
  const shelfLocations = useMemo(
    () => (shelvesQuery.data?.locations ?? []).filter((s) => s.isActive),
    [shelvesQuery.data?.locations]
  );

  const subjectSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const item of catalogSubjectsQuery.data?.items ?? []) {
      if (item.subjectArea?.trim()) set.add(item.subjectArea.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalogSubjectsQuery.data?.items]);

  const formId = useId();
  const baseId = useId();
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const authorInputRef = useRef<HTMLInputElement | null>(null);
  const yearInputRef = useRef<HTMLInputElement | null>(null);
  const fineInputRef = useRef<HTMLInputElement | null>(null);
  const copiesInputRef = useRef<HTMLInputElement | null>(null);
  const dirtyRef = useRef(false);
  const hydratedBookIdRef = useRef<string | null>(null);

  const [values, setValues] = useState<BookFormValues>(() => createInitialValues(seededBook));
  const [touched, setTouched] = useState<Partial<Record<BookFormField, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [addAnother, setAddAnother] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      titleInputRef.current?.focus();
    }
  }, [isEditing]);

  useEffect(() => {
    if (
      isEditing &&
      bookQuery.data &&
      !dirtyRef.current &&
      hydratedBookIdRef.current !== bookQuery.data.id
    ) {
      hydratedBookIdRef.current = bookQuery.data.id;
      setValues(createInitialValues(bookQuery.data));
    }
  }, [isEditing, bookQuery.data]);

  const errors = useMemo(() => getBookFormErrors(values, isEditing), [values, isEditing]);

  const visibleError = (field: BookFormField) =>
    submitAttempted || touched[field] ? errors[field] || '' : '';

  const setField =
    (field: BookFormField) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      dirtyRef.current = true;
      const nextValue = event.target.value;
      setValues((prev) => ({ ...prev, [field]: nextValue }));
    };

  const markTouched = (field: BookFormField) => () => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const adjustCopies = (delta: number) => {
    dirtyRef.current = true;
    setTouched((prev) => (prev.initialCopies ? prev : { ...prev, initialCopies: true }));
    setValues((prev) => {
      const current = Number.parseInt(prev.initialCopies, 10);
      const safeCurrent = Number.isNaN(current) ? 1 : current;
      const next = Math.min(100, Math.max(1, safeCurrent + delta));
      return { ...prev, initialCopies: String(next) };
    });
  };

  const parsedCopyCount = useMemo(() => {
    const num = Number.parseInt(values.initialCopies, 10);
    if (Number.isNaN(num)) return 1;
    return Math.min(100, Math.max(1, num));
  }, [values.initialCopies]);

  const sanitizedPrefix = sanitizeAccessionPrefix(values.accessionPrefix);
  const firstCopyPreview = `${sanitizedPrefix}-01`;
  const lastCopyPreview = `${sanitizedPrefix}-${String(parsedCopyCount).padStart(2, '0')}`;

  const resetForNextBook = () => {
    dirtyRef.current = false;
    setValues((prev) => ({
      title: '',
      subtitle: '',
      author: '',
      isbn: '',
      categoryId: prev.categoryId,
      publisher: '',
      publicationYear: '',
      edition: '',
      language: prev.language,
      classification: '',
      subjectArea: prev.subjectArea,
      gradeLevel: prev.gradeLevel,
      shelfLocationId: prev.shelfLocationId,
      shelfLocation: prev.shelfLocation,
      dailyFineAmount: prev.dailyFineAmount,
      replacementCost: '',
      isReferenceOnly: false,
      initialCopies: '1',
      accessionPrefix: prev.accessionPrefix,
      copySource: prev.copySource,
      acquisitionRef: '',
      description: '',
    }));
    setTouched({});
    setSubmitAttempted(false);
    window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  };

  const saveBookMutation = useMutation({
    mutationFn: ({
      payload,
    }: {
      payload: Parameters<typeof createLibraryBook>[0];
      keepOpen: boolean;
    }) =>
      isEditing && bookId
        ? updateLibraryBook(bookId, payload, { schoolId })
        : createLibraryBook(payload, { schoolId }),
    onSuccess: async (_saved, variables) => {
      toast.success(isEditing ? 'Book details updated.' : 'Book added to library catalog.');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      if (!isEditing && variables.keepOpen) {
        resetForNextBook();
      } else {
        navigate('/library');
      }
    },
    onError: (err) => toast.error(errorText(err, 'Unable to save book details.')),
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitAttempted(true);

    if (Object.keys(errors).length > 0) {
      if (errors.title) titleInputRef.current?.focus();
      else if (errors.author) authorInputRef.current?.focus();
      else if (errors.publicationYear) yearInputRef.current?.focus();
      else if (errors.initialCopies) copiesInputRef.current?.focus();
      else if (errors.dailyFineAmount) fineInputRef.current?.focus();
      return;
    }

    const payload = {
      title: values.title.trim(),
      subtitle: values.subtitle.trim() || undefined,
      author: values.author.trim(),
      isbn: values.isbn.trim() || undefined,
      categoryId: values.categoryId || null,
      publisher: values.publisher.trim() || undefined,
      publicationYear: values.publicationYear.trim() ? Number(values.publicationYear) : undefined,
      edition: values.edition.trim() || undefined,
      language: values.language.trim() || undefined,
      classification: values.classification.trim() || undefined,
      subjectArea: values.subjectArea.trim() || undefined,
      gradeLevel: values.gradeLevel.trim() || undefined,
      shelfLocationId: values.shelfLocationId || null,
      shelfLocation: values.shelfLocation.trim() || undefined,
      dailyFineAmount: Number(values.dailyFineAmount || 0),
      replacementCost: values.replacementCost.trim() ? Number(values.replacementCost) : null,
      isReferenceOnly: values.isReferenceOnly,
      description: values.description.trim() || undefined,
      branchId: branchId !== 'all' ? branchId : undefined,
      ...(isEditing
        ? {}
        : {
            initialCopies: parsedCopyCount,
            accessionPrefix: sanitizedPrefix,
            copySource: values.copySource,
            acquisitionRef: values.acquisitionRef.trim() || undefined,
          }),
    };

    saveBookMutation.mutate({
      payload,
      keepOpen: !isEditing && addAnother,
    });
  };

  const fieldRingClass = (hasError: boolean) =>
    hasError
      ? 'border-error-border focus:border-error focus:ring-2 focus:ring-error-soft'
      : 'border-border hover:border-forest/50 focus:border-forest focus:ring-2 focus:ring-mint/50';

  const selectedCategoryName =
    categories.find((cat) => cat.id === values.categoryId)?.name ||
    loadedBook?.categoryName ||
    'Uncategorized';

  const previewMeta = [
    values.author.trim() || 'Author name',
    selectedCategoryName,
    values.subjectArea.trim(),
    values.gradeLevel.trim(),
    values.shelfLocation.trim(),
  ].filter(Boolean);

  if (isEditing && bookQuery.isLoading && !seededBook) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Library catalog"
          title="Edit catalog book"
          description="Loading book details."
        />
        <LoadingBlock label="Loading book details" />
      </div>
    );
  }

  if (isEditing && bookQuery.isError && !loadedBook) {
    return (
      <div className="space-y-4">
        <section
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-error-border bg-error-soft p-6 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-3 text-sm text-error">
            <AlertCircle aria-hidden="true" className="size-5 shrink-0" />
            <span>{errorText(bookQuery.error, 'Unable to load this library book.')}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void bookQuery.refetch()}>
              Retry
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/library">Back to catalog</Link>
            </Button>
          </div>
        </section>
      </div>
    );
  }

  const subjectDatalistId = `${baseId}-subject-list`;
  const fineNumeric = Math.max(0, Number(values.dailyFineAmount || 0));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library catalog"
        title={isEditing ? 'Edit catalog book' : 'Add book to library'}
        description={
          isEditing
            ? 'Update bibliographic details, shelf placement, and overdue fine rules.'
            : 'Register a book title and generate tracked physical copies for circulation.'
        }
        actions={
          <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
            <Link to="/library">
              <ArrowLeft className="size-3.5" />
              Back to catalog
            </Link>
          </Button>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-7 lg:col-span-8">
          <form id={formId} noValidate className="space-y-6" onSubmit={handleSubmit}>
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Book identity</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Primary bibliographic details shown across the catalog and loan records.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <BookField
                  id={`${baseId}-title`}
                  label="Book title"
                  required
                  error={visibleError('title')}
                  className="sm:col-span-2"
                >
                  <input
                    ref={titleInputRef}
                    id={`${baseId}-title`}
                    type="text"
                    value={values.title}
                    onChange={setField('title')}
                    onBlur={markTouched('title')}
                    placeholder="e.g. Discovering Mathematics Grade 7"
                    maxLength={200}
                    required
                    aria-invalid={Boolean(visibleError('title'))}
                    className={cn(controlClass, fieldRingClass(Boolean(visibleError('title'))))}
                  />
                </BookField>

                <BookField
                  id={`${baseId}-author`}
                  label="Author"
                  required
                  error={visibleError('author')}
                >
                  <input
                    ref={authorInputRef}
                    id={`${baseId}-author`}
                    type="text"
                    value={values.author}
                    onChange={setField('author')}
                    onBlur={markTouched('author')}
                    placeholder="e.g. Peter Njoroge"
                    maxLength={160}
                    required
                    aria-invalid={Boolean(visibleError('author'))}
                    className={cn(controlClass, fieldRingClass(Boolean(visibleError('author'))))}
                  />
                </BookField>

                <BookField id={`${baseId}-subtitle`} label="Subtitle">
                  <input
                    id={`${baseId}-subtitle`}
                    type="text"
                    value={values.subtitle}
                    onChange={setField('subtitle')}
                    placeholder="e.g. Learner's Workbook"
                    maxLength={200}
                    className={cn(controlClass, fieldRingClass(false))}
                  />
                </BookField>

                <BookField
                  id={`${baseId}-isbn`}
                  label="ISBN"
                  hint="ISBN-10 or ISBN-13 (hyphens optional)"
                >
                  <input
                    id={`${baseId}-isbn`}
                    type="text"
                    value={values.isbn}
                    onChange={setField('isbn')}
                    placeholder="e.g. 978-9966-46-123-0"
                    maxLength={40}
                    className={cn(controlClass, 'font-mono tabular-nums', fieldRingClass(false))}
                  />
                </BookField>

                <BookField id={`${baseId}-category`} label="Category">
                  <select
                    id={`${baseId}-category`}
                    className={cn(controlClass, fieldRingClass(false))}
                    value={values.categoryId}
                    onChange={setField('categoryId')}
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </BookField>
              </div>
            </div>

            <div className="space-y-4 border-t border-border/70 pt-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Curriculum &amp; shelf placement
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Helps students and staff filter by subject, grade, or shelf code.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <BookField id={`${baseId}-subject`} label="Subject area">
                  <input
                    id={`${baseId}-subject`}
                    type="text"
                    list={subjectSuggestions.length ? subjectDatalistId : undefined}
                    value={values.subjectArea}
                    onChange={setField('subjectArea')}
                    placeholder="e.g. Mathematics"
                    maxLength={100}
                    className={cn(controlClass, fieldRingClass(false))}
                  />
                  {subjectSuggestions.length ? (
                    <datalist id={subjectDatalistId}>
                      {subjectSuggestions.map((subject) => (
                        <option key={subject} value={subject} />
                      ))}
                    </datalist>
                  ) : null}
                </BookField>

                <BookField id={`${baseId}-classification`} label="Classification (Dewey)">
                  <input
                    id={`${baseId}-classification`}
                    type="text"
                    value={values.classification}
                    onChange={setField('classification')}
                    placeholder="e.g. 510"
                    maxLength={40}
                    className={cn(controlClass, 'font-mono', fieldRingClass(false))}
                  />
                </BookField>

                <BookField id={`${baseId}-language`} label="Language">
                  <input
                    id={`${baseId}-language`}
                    type="text"
                    value={values.language}
                    onChange={setField('language')}
                    placeholder="e.g. English"
                    maxLength={50}
                    className={cn(controlClass, fieldRingClass(false))}
                  />
                </BookField>

                <BookField id={`${baseId}-grade`} label="Grade / class level">
                  <input
                    id={`${baseId}-grade`}
                    type="text"
                    value={values.gradeLevel}
                    onChange={setField('gradeLevel')}
                    placeholder="e.g. Grade 7"
                    maxLength={80}
                    className={cn(controlClass, fieldRingClass(false))}
                  />
                </BookField>

                <BookField id={`${baseId}-shelf-id`} label="Shelf location record" className="sm:col-span-2">
                  <select
                    id={`${baseId}-shelf-id`}
                    className={cn(controlClass, fieldRingClass(false))}
                    value={values.shelfLocationId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      const matched = shelfLocations.find((s) => s.id === nextId);
                      dirtyRef.current = true;
                      setValues((prev) => ({
                        ...prev,
                        shelfLocationId: nextId,
                        shelfLocation: matched ? matched.name : prev.shelfLocation,
                      }));
                    }}
                  >
                    <option value="">Select configured shelf (optional)</option>
                    {shelfLocations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                        {loc.code ? ` (${loc.code})` : ''}
                      </option>
                    ))}
                  </select>
                </BookField>

                <BookField id={`${baseId}-shelf`} label="Shelf code / label" className="sm:col-span-2">
                  <input
                    id={`${baseId}-shelf`}
                    type="text"
                    value={values.shelfLocation}
                    onChange={setField('shelfLocation')}
                    placeholder="e.g. Shelf B-12"
                    maxLength={80}
                    className={cn(controlClass, fieldRingClass(false))}
                  />
                </BookField>
              </div>
            </div>

            <div className="space-y-4 border-t border-border/70 pt-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Publishing details</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Optional imprint and edition details for catalog verification.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-12">
                <BookField id={`${baseId}-publisher`} label="Publisher" className="sm:col-span-6">
                  <input
                    id={`${baseId}-publisher`}
                    type="text"
                    value={values.publisher}
                    onChange={setField('publisher')}
                    placeholder="e.g. Kenya Literature Bureau"
                    maxLength={140}
                    className={cn(controlClass, fieldRingClass(false))}
                  />
                </BookField>

                <BookField
                  id={`${baseId}-year`}
                  label="Publication year"
                  error={visibleError('publicationYear')}
                  className="sm:col-span-3"
                >
                  <input
                    ref={yearInputRef}
                    id={`${baseId}-year`}
                    type="number"
                    inputMode="numeric"
                    min={1450}
                    max={2100}
                    value={values.publicationYear}
                    onChange={setField('publicationYear')}
                    onBlur={markTouched('publicationYear')}
                    placeholder="2024"
                    aria-invalid={Boolean(visibleError('publicationYear'))}
                    className={cn(
                      controlClass,
                      'tabular-nums',
                      fieldRingClass(Boolean(visibleError('publicationYear')))
                    )}
                  />
                </BookField>

                <BookField id={`${baseId}-edition`} label="Edition" className="sm:col-span-3">
                  <input
                    id={`${baseId}-edition`}
                    type="text"
                    value={values.edition}
                    onChange={setField('edition')}
                    placeholder="e.g. 3rd Ed."
                    maxLength={60}
                    className={cn(controlClass, fieldRingClass(false))}
                  />
                </BookField>
              </div>
            </div>

            <div className="space-y-3 border-t border-border/70 pt-5">
              <BookField
                id={`${baseId}-description`}
                label="Notes / description"
                labelRight={`${values.description.length} / 1000`}
              >
                <textarea
                  id={`${baseId}-description`}
                  rows={3}
                  maxLength={1000}
                  className={cn(textareaClass, 'resize-y', fieldRingClass(false))}
                  placeholder="Summarize curriculum topics, condition notes, or accompanying materials..."
                  value={values.description}
                  onChange={setField('description')}
                />
              </BookField>
            </div>
          </form>
        </section>

        <aside className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6 lg:sticky lg:top-6 lg:col-span-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {isEditing ? 'Lending terms' : 'Copies & lending terms'}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isEditing
                  ? 'Configure the daily overdue fine rate for late returns.'
                  : 'Generate tracked shelf copies and set the overdue fine rate.'}
              </p>
            </div>

            {!isEditing ? (
              <>
                <BookField
                  id={`${baseId}-copies`}
                  label="Initial copies"
                  required
                  error={visibleError('initialCopies')}
                >
                  <div
                    className={cn(
                      'flex h-10 items-center overflow-hidden rounded-xl border bg-surface transition',
                      visibleError('initialCopies') ? 'border-error-border' : 'border-border'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => adjustCopies(-1)}
                      disabled={parsedCopyCount <= 1}
                      aria-label="Decrease initial copies"
                      className="grid h-full w-10 shrink-0 place-items-center border-r border-border text-foreground transition-colors hover:bg-soft disabled:opacity-40"
                    >
                      <Minus aria-hidden="true" className="size-3.5" />
                    </button>
                    <input
                      ref={copiesInputRef}
                      id={`${baseId}-copies`}
                      form={formId}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100}
                      required
                      value={values.initialCopies}
                      onChange={setField('initialCopies')}
                      onBlur={markTouched('initialCopies')}
                      className="h-full w-full min-w-0 bg-transparent px-2 text-center text-sm font-semibold text-foreground tabular-nums outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => adjustCopies(1)}
                      disabled={parsedCopyCount >= 100}
                      aria-label="Increase initial copies"
                      className="grid h-full w-10 shrink-0 place-items-center border-l border-border text-foreground transition-colors hover:bg-soft disabled:opacity-40"
                    >
                      <Plus aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                </BookField>

                <BookField
                  id={`${baseId}-prefix`}
                  label="Accession prefix"
                  hint="Letters, numbers, or hyphens"
                >
                  <input
                    id={`${baseId}-prefix`}
                    form={formId}
                    type="text"
                    value={values.accessionPrefix}
                    onChange={setField('accessionPrefix')}
                    placeholder="LIB"
                    maxLength={18}
                    className={cn(controlClass, 'font-mono uppercase tabular-nums', fieldRingClass(false))}
                  />
                </BookField>

                <div className="grid grid-cols-2 gap-2">
                  <BookField id={`${baseId}-source`} label="Source">
                    <select
                      id={`${baseId}-source`}
                      form={formId}
                      value={values.copySource}
                      onChange={setField('copySource')}
                      className={cn(controlClass, 'px-2 text-xs', fieldRingClass(false))}
                    >
                      <option value="PURCHASE">Purchase</option>
                      <option value="DONATION">Donation</option>
                      <option value="GOVERNMENT_ISSUE">Gov. issue</option>
                    </select>
                  </BookField>
                  <BookField id={`${baseId}-acq-ref`} label="Acq. ref">
                    <input
                      id={`${baseId}-acq-ref`}
                      form={formId}
                      type="text"
                      value={values.acquisitionRef}
                      onChange={setField('acquisitionRef')}
                      placeholder="PO / Grant"
                      maxLength={40}
                      className={cn(controlClass, 'px-2.5 text-xs', fieldRingClass(false))}
                    />
                  </BookField>
                </div>

                <p className="text-xs leading-5 text-muted-foreground tabular-nums">
                  Registers{' '}
                  <span className="font-semibold text-foreground">
                    {parsedCopyCount} {parsedCopyCount === 1 ? 'available copy' : 'available copies'}
                  </span>{' '}
                  prefixed{' '}
                  <span className="font-mono font-semibold text-foreground">
                    {parsedCopyCount === 1
                      ? firstCopyPreview
                      : `${firstCopyPreview} – ${lastCopyPreview}`}
                  </span>
                  .
                </p>
              </>
            ) : (
              <div>
                <p className="text-xs font-semibold text-foreground">Copy inventory</p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {loadedBook?.availableCopies ?? 0} of {loadedBook?.totalCopies ?? 0} copies available.
                  Manage individual copies from the catalog modal.
                </p>
              </div>
            )}

            <BookField
              id={`${baseId}-fine`}
              label="Daily overdue fine"
              error={visibleError('dailyFineAmount')}
              hint="Charged per overdue day"
            >
              <div
                className={cn(
                  'flex h-10 items-center overflow-hidden rounded-xl border bg-surface transition',
                  visibleError('dailyFineAmount') ? 'border-error-border' : 'border-border'
                )}
              >
                <span
                  aria-hidden="true"
                  className="grid h-full shrink-0 place-items-center border-r border-border bg-soft px-3 text-xs font-semibold text-muted-foreground"
                >
                  KSh
                </span>
                <input
                  ref={fineInputRef}
                  id={`${baseId}-fine`}
                  form={formId}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={10000}
                  step={1}
                  value={values.dailyFineAmount}
                  onChange={setField('dailyFineAmount')}
                  onBlur={markTouched('dailyFineAmount')}
                  className="h-full w-full min-w-0 bg-transparent px-3 text-sm font-medium text-foreground tabular-nums outline-none"
                />
              </div>
            </BookField>

            <BookField
              id={`${baseId}-replacement-cost`}
              label="Replacement cost (optional)"
              hint="Used for lost-item charges"
            >
              <div className="flex h-10 items-center overflow-hidden rounded-xl border border-border bg-surface transition">
                <span
                  aria-hidden="true"
                  className="grid h-full shrink-0 place-items-center border-r border-border bg-soft px-3 text-xs font-semibold text-muted-foreground"
                >
                  KSh
                </span>
                <input
                  id={`${baseId}-replacement-cost`}
                  form={formId}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  placeholder="e.g. 950"
                  value={values.replacementCost}
                  onChange={setField('replacementCost')}
                  className="h-full w-full min-w-0 bg-transparent px-3 text-sm font-medium text-foreground tabular-nums outline-none"
                />
              </div>
            </BookField>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-soft/40 p-3 text-xs font-medium text-foreground select-none">
              <input
                type="checkbox"
                form={formId}
                checked={values.isReferenceOnly}
                onChange={(event) => {
                  dirtyRef.current = true;
                  setValues((prev) => ({ ...prev, isReferenceOnly: event.target.checked }));
                }}
                className="size-4 rounded border-border accent-forest"
              />
              Reference-only title (in-library reading only; block checkouts)
            </label>
          </div>

          <div className="space-y-2 border-t border-border/70 pt-4">
            <p className="text-xs font-semibold text-muted-foreground">Catalog entry preview</p>
            <p className="break-words text-sm font-semibold text-foreground">
              {values.title.trim() || 'Untitled book'}
            </p>
            {values.subtitle.trim() ? (
              <p className="text-xs text-muted-foreground">{values.subtitle.trim()}</p>
            ) : null}
            <p className="text-xs leading-5 text-muted-foreground">{previewMeta.join(' · ')}</p>
            <p className="text-xs font-medium text-foreground tabular-nums">
              {isEditing
                ? `${loadedBook?.availableCopies ?? 0} / ${loadedBook?.totalCopies ?? 0} available`
                : `${parsedCopyCount} / ${parsedCopyCount} available`}
              <span className="font-normal text-muted-foreground">
                {' · '}
                {fineNumeric > 0
                  ? `KSh ${numberFormatter.format(fineNumeric)}/day fine`
                  : 'No daily fine'}
              </span>
            </p>
          </div>

          <div className="space-y-3 border-t border-border/70 pt-4">
            {!isEditing ? (
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-foreground select-none">
                <input
                  type="checkbox"
                  checked={addAnother}
                  onChange={(event) => setAddAnother(event.target.checked)}
                  className="size-4 rounded border-border accent-forest"
                />
                Add another book after saving
              </label>
            ) : null}

            <Button
              type="submit"
              form={formId}
              disabled={saveBookMutation.isPending}
              className="w-full"
            >
              <Check aria-hidden="true" className="size-4" />
              {saveBookMutation.isPending
                ? isEditing
                  ? 'Saving changes…'
                  : 'Adding book…'
                : isEditing
                  ? 'Save changes'
                  : 'Add to catalog'}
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
