import { supabase } from '@/lib/supabase';
import type {
  LibraryBook,
  LibraryBorrowerOption,
  LibraryBorrowerType,
  LibraryCategory,
  LibraryCopy,
  LibraryCopyStatus,
  LibraryLoan,
  LibraryLoanStatus,
  LibraryReturnCondition,
  LibrarySummary,
} from '@/types/types';

function fail(message: string): never {
  throw new Error(message);
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function computeDaysOverdue(dueDate: string, returnedDate?: string | null): number {
  const compare = (returnedDate || getTodayIso()).slice(0, 10);
  const dueMs = Date.parse(`${dueDate.slice(0, 10)}T00:00:00.000Z`);
  const cmpMs = Date.parse(`${compare}T00:00:00.000Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(cmpMs) || cmpMs <= dueMs) return 0;
  return Math.round((cmpMs - dueMs) / 86_400_000);
}

interface RawCategoryRow {
  id: string;
  tenant_id: string;
  name: string;
  code: string | null;
  description: string | null;
  is_active: boolean;
  created_at?: string;
}

interface RawBookRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  title: string;
  subtitle: string | null;
  author: string;
  isbn: string | null;
  category_id: string | null;
  publisher: string | null;
  publication_year: number | null;
  edition: string | null;
  subject_area: string | null;
  grade_level: string | null;
  shelf_location: string | null;
  daily_fine_amount: number | string;
  description: string | null;
  is_active: boolean;
  created_at?: string;
}

interface RawCopyRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  book_id: string;
  accession_number: string;
  status: LibraryCopyStatus;
  acquired_date: string | null;
  condition_note: string | null;
  created_at?: string;
}

interface RawLoanRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  book_id: string;
  copy_id: string;
  borrower_type: LibraryBorrowerType;
  borrower_id: string;
  borrower_name: string;
  borrower_identifier: string;
  issued_date: string;
  due_date: string;
  returned_date: string | null;
  status: LibraryLoanStatus;
  return_condition: LibraryReturnCondition | null;
  fine_amount: number | string;
  fine_paid: boolean;
  fine_payment_order_id?: string | null;
  notes: string | null;
  issued_by: string | null;
  created_at?: string;
}

async function loadTenantCatalogPrimitives(schoolId: string) {
  const [catRes, bookRes, copyRes, loanRes, branchRes] = await Promise.all([
    supabase.from('library_categories').select('*').eq('tenant_id', schoolId).limit(500),
    supabase.from('library_books').select('*').eq('tenant_id', schoolId).limit(1000),
    supabase.from('library_copies').select('*').eq('tenant_id', schoolId).limit(2000),
    supabase.from('library_loans').select('*').eq('tenant_id', schoolId).limit(2000),
    supabase.from('branches').select('id, name').eq('tenant_id', schoolId).limit(200),
  ]);

  if (catRes.error) fail(catRes.error.message);
  if (bookRes.error) fail(bookRes.error.message);
  if (copyRes.error) fail(copyRes.error.message);
  if (loanRes.error) fail(loanRes.error.message);

  return {
    categories: (catRes.data ?? []) as RawCategoryRow[],
    books: (bookRes.data ?? []) as RawBookRow[],
    copies: (copyRes.data ?? []) as RawCopyRow[],
    loans: (loanRes.data ?? []) as RawLoanRow[],
    branches: (branchRes.data ?? []) as Array<{ id: string; name: string }>,
  };
}

function hydrateLoan(
  row: RawLoanRow,
  bookMap: Map<string, RawBookRow>,
  copyMap: Map<string, RawCopyRow>
): LibraryLoan {
  const book = bookMap.get(row.book_id);
  const copy = copyMap.get(row.copy_id);
  const todayIso = getTodayIso();
  const isClosed = row.status === 'RETURNED' || row.status === 'LOST';
  const effectiveStatus: LibraryLoanStatus =
    !isClosed && row.due_date.slice(0, 10) < todayIso ? 'OVERDUE' : row.status;
  const daysOverdue = isClosed
    ? computeDaysOverdue(row.due_date, row.returned_date)
    : computeDaysOverdue(row.due_date, null);
  const dailyFine = Number(book?.daily_fine_amount ?? 0);
  const estimatedFine = daysOverdue * dailyFine;

  return {
    id: row.id,
    tenant_id: row.tenant_id,
    branch_id: row.branch_id,
    bookId: row.book_id,
    bookTitle: book?.title ?? 'Unknown title',
    bookAuthor: book?.author ?? 'Unknown author',
    copyId: row.copy_id,
    accessionNumber: copy?.accession_number ?? '—',
    borrowerType: row.borrower_type,
    borrowerId: row.borrower_id,
    borrowerName: row.borrower_name,
    borrowerIdentifier: row.borrower_identifier,
    issuedDate: row.issued_date,
    dueDate: row.due_date,
    returnedDate: row.returned_date,
    status: effectiveStatus,
    returnCondition: row.return_condition,
    daysOverdue,
    estimatedFine,
    fineAmount: Number(row.fine_amount ?? 0),
    finePaid: Boolean(row.fine_paid),
    finePaymentOrderId: row.fine_payment_order_id ?? null,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export async function getLibrarySummary(params: {
  schoolId: string;
  branchId?: string;
  borrowerId?: string;
}): Promise<LibrarySummary> {
  const { schoolId, branchId = 'all', borrowerId } = params;
  const { categories, books, copies, loans } = await loadTenantCatalogPrimitives(schoolId);
  const branchFilteredBooks =
    branchId && branchId !== 'all'
      ? books.filter((b) => !b.branch_id || b.branch_id === branchId)
      : books;
  const bookIds = new Set(branchFilteredBooks.map((b) => b.id));
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));

  const scopedCopies = copies.filter((c) => bookIds.has(c.book_id));
  const availableCopies = scopedCopies.filter((c) => c.status === 'AVAILABLE').length;

  let relevantLoans = loans.filter((l) => bookIds.has(l.book_id)).map((l) => hydrateLoan(l, bookMap, copyMap));
  if (borrowerId) {
    relevantLoans = relevantLoans.filter((l) => l.borrowerId === borrowerId);
  }

  const openLoans = relevantLoans.filter((l) => l.status === 'ISSUED' || l.status === 'OVERDUE');
  const overdueLoans = openLoans.filter((l) => l.status === 'OVERDUE');
  const outstandingFines = relevantLoans
    .filter((l) => !l.finePaid)
    .reduce((sum, l) => sum + (l.status === 'RETURNED' || l.status === 'LOST' ? l.fineAmount : l.estimatedFine), 0);

  return {
    totalTitles: branchFilteredBooks.filter((b) => b.is_active !== false).length,
    totalCopies: scopedCopies.length,
    availableCopies,
    categoriesCount: categories.filter((c) => c.is_active !== false).length,
    activeLoans: openLoans.length,
    overdueLoans: overdueLoans.length,
    outstandingFines,
    scopedToBorrower: Boolean(borrowerId),
  };
}

export async function listLibraryCategories(params: {
  schoolId: string;
  includeInactive?: boolean;
}): Promise<{ categories: LibraryCategory[] }> {
  const { schoolId, includeInactive = false } = params;
  const { categories, books } = await loadTenantCatalogPrimitives(schoolId);
  const counts = new Map<string, number>();
  for (const b of books) {
    if (b.category_id) counts.set(b.category_id, (counts.get(b.category_id) ?? 0) + 1);
  }
  const list = categories
    .filter((c) => includeInactive || c.is_active !== false)
    .map((c) => ({
      id: c.id,
      tenant_id: c.tenant_id,
      name: c.name,
      code: c.code,
      description: c.description,
      isActive: c.is_active !== false,
      bookCount: counts.get(c.id) ?? 0,
      created_at: c.created_at,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { categories: list };
}

export async function createLibraryCategory(
  payload: { name: string; code?: string; description?: string },
  options: { schoolId: string }
): Promise<LibraryCategory> {
  const { data, error } = await supabase
    .from('library_categories')
    .insert({
      tenant_id: options.schoolId,
      name: payload.name.trim(),
      code: payload.code?.trim() || null,
      description: payload.description?.trim() || null,
      is_active: true,
    })
    .select()
    .single();
  if (error) fail(error.message);
  const row = data as RawCategoryRow;
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    name: row.name,
    code: row.code,
    description: row.description,
    isActive: row.is_active !== false,
    bookCount: 0,
    created_at: row.created_at,
  };
}

export async function updateLibraryCategory(
  categoryId: string,
  patch: { isActive?: boolean; name?: string; code?: string; description?: string }
): Promise<void> {
  const dbPatch: Record<string, unknown> = {};
  if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;
  if (patch.name !== undefined) dbPatch.name = patch.name;
  if (patch.code !== undefined) dbPatch.code = patch.code;
  if (patch.description !== undefined) dbPatch.description = patch.description;
  const { error } = await supabase.from('library_categories').update(dbPatch).eq('id', categoryId);
  if (error) fail(error.message);
}

export async function listLibraryBooks(params: {
  schoolId: string;
  branchId?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  searchBy?: string;
  categoryId?: string;
  subjectArea?: string;
  availability?: string;
  sort?: string;
}): Promise<{
  items: LibraryBook[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}> {
  const {
    schoolId,
    branchId = 'all',
    page = 1,
    pageSize = 12,
    search = '',
    searchBy = 'all',
    categoryId,
    subjectArea,
    availability = 'all',
    sort = 'title_asc',
  } = params;

  const { categories, books, copies, branches } = await loadTenantCatalogPrimitives(schoolId);
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  const copiesByBook = new Map<string, RawCopyRow[]>();
  for (const copy of copies) {
    const bucket = copiesByBook.get(copy.book_id) ?? [];
    bucket.push(copy);
    copiesByBook.set(copy.book_id, bucket);
  }

  let items: LibraryBook[] = books
    .filter((b) => branchId === 'all' || !b.branch_id || b.branch_id === branchId)
    .map((b) => {
      const bookCopies = copiesByBook.get(b.id) ?? [];
      return {
        id: b.id,
        tenant_id: b.tenant_id,
        branch_id: b.branch_id,
        branchName: b.branch_id ? (branchMap.get(b.branch_id) ?? null) : null,
        title: b.title,
        subtitle: b.subtitle,
        author: b.author,
        isbn: b.isbn,
        categoryId: b.category_id,
        categoryName: b.category_id ? (catMap.get(b.category_id) ?? null) : null,
        publisher: b.publisher,
        publicationYear: b.publication_year,
        edition: b.edition,
        subjectArea: b.subject_area,
        gradeLevel: b.grade_level,
        shelfLocation: b.shelf_location,
        dailyFineAmount: Number(b.daily_fine_amount ?? 0),
        description: b.description,
        isActive: b.is_active !== false,
        totalCopies: bookCopies.length,
        availableCopies: bookCopies.filter((c) => c.status === 'AVAILABLE').length,
        createdAt: b.created_at,
      };
    });

  const q = search.trim().toLowerCase();
  const normalizedIsbnQuery = q.replace(/[^a-z0-9]/g, '');
  if (q) {
    items = items.filter((b) => {
      if (searchBy === 'isbn') {
        const cleanIsbn = (b.isbn ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return Boolean(normalizedIsbnQuery && cleanIsbn.includes(normalizedIsbnQuery));
      }
      if (searchBy === 'title') {
        return `${b.title} ${b.subtitle ?? ''}`.toLowerCase().includes(q);
      }
      if (searchBy === 'author') {
        return b.author.toLowerCase().includes(q);
      }
      const haystack = `${b.title} ${b.subtitle ?? ''} ${b.author} ${b.isbn ?? ''} ${b.subjectArea ?? ''} ${b.shelfLocation ?? ''}`.toLowerCase();
      return (
        haystack.includes(q) ||
        Boolean(normalizedIsbnQuery && (b.isbn ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(normalizedIsbnQuery))
      );
    });
  }

  if (categoryId) items = items.filter((b) => b.categoryId === categoryId);
  if (subjectArea) items = items.filter((b) => (b.subjectArea ?? '').toLowerCase() === subjectArea.toLowerCase());
  if (availability === 'available') items = items.filter((b) => b.availableCopies > 0);
  if (availability === 'out') items = items.filter((b) => b.availableCopies === 0);

  items.sort((a, b) => {
    if (sort === 'title_desc') return b.title.localeCompare(a.title);
    if (sort === 'author_asc') return a.author.localeCompare(b.author);
    if (sort === 'available_desc') return b.availableCopies - a.availableCopies || a.title.localeCompare(b.title);
    if (sort === 'newest') return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
    return a.title.localeCompare(b.title);
  });

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    pagination: { page: safePage, pageSize, total, totalPages },
  };
}

export async function getLibraryBook(bookId: string, options: { schoolId: string }): Promise<LibraryBook> {
  const { categories, books, copies, loans, branches } = await loadTenantCatalogPrimitives(options.schoolId);
  const row = books.find((b) => b.id === bookId);
  if (!row) fail('Library book not found.');

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const openLoanByCopy = new Map(
    loans
      .filter((l) => l.status === 'ISSUED' || l.status === 'OVERDUE')
      .map((l) => [l.copy_id, l])
  );

  const bookCopies: LibraryCopy[] = copies
    .filter((c) => c.book_id === bookId)
    .map((c) => {
      const loan = openLoanByCopy.get(c.id);
      return {
        id: c.id,
        tenant_id: c.tenant_id,
        branch_id: c.branch_id,
        bookId: c.book_id,
        accessionNumber: c.accession_number,
        status: c.status,
        acquiredDate: c.acquired_date,
        conditionNote: c.condition_note,
        activeLoan: loan
          ? {
              loanId: loan.id,
              borrowerName: loan.borrower_name,
              borrowerType: loan.borrower_type,
              dueDate: loan.due_date,
            }
          : null,
        created_at: c.created_at,
      };
    })
    .sort((a, b) => a.accessionNumber.localeCompare(b.accessionNumber));

  return {
    id: row.id,
    tenant_id: row.tenant_id,
    branch_id: row.branch_id,
    branchName: row.branch_id ? (branchMap.get(row.branch_id) ?? null) : null,
    title: row.title,
    subtitle: row.subtitle,
    author: row.author,
    isbn: row.isbn,
    categoryId: row.category_id,
    categoryName: row.category_id ? (catMap.get(row.category_id) ?? null) : null,
    publisher: row.publisher,
    publicationYear: row.publication_year,
    edition: row.edition,
    subjectArea: row.subject_area,
    gradeLevel: row.grade_level,
    shelfLocation: row.shelf_location,
    dailyFineAmount: Number(row.daily_fine_amount ?? 0),
    description: row.description,
    isActive: row.is_active !== false,
    totalCopies: bookCopies.length,
    availableCopies: bookCopies.filter((c) => c.status === 'AVAILABLE').length,
    copies: bookCopies,
    createdAt: row.created_at,
  };
}

export interface BookPayload {
  title: string;
  subtitle?: string;
  author: string;
  isbn?: string;
  categoryId?: string | null;
  publisher?: string;
  publicationYear?: number;
  edition?: string;
  subjectArea?: string;
  gradeLevel?: string;
  shelfLocation?: string;
  dailyFineAmount?: number;
  description?: string;
  initialCopies?: number;
  accessionPrefix?: string;
  branchId?: string | null;
}

export async function createLibraryBook(
  payload: BookPayload,
  options: { schoolId: string }
): Promise<LibraryBook> {
  const { data: created, error } = await supabase
    .from('library_books')
    .insert({
      tenant_id: options.schoolId,
      branch_id: payload.branchId || null,
      title: payload.title.trim(),
      subtitle: payload.subtitle?.trim() || null,
      author: payload.author.trim(),
      isbn: payload.isbn?.trim() || null,
      category_id: payload.categoryId || null,
      publisher: payload.publisher?.trim() || null,
      publication_year: payload.publicationYear ?? null,
      edition: payload.edition?.trim() || null,
      subject_area: payload.subjectArea?.trim() || null,
      grade_level: payload.gradeLevel?.trim() || null,
      shelf_location: payload.shelfLocation?.trim() || null,
      daily_fine_amount: Number(payload.dailyFineAmount ?? 20),
      description: payload.description?.trim() || null,
      is_active: true,
    })
    .select()
    .single();
  if (error) fail(error.message);
  const book = created as RawBookRow;

  const copyCount = Math.min(100, Math.max(1, Number(payload.initialCopies ?? 1)));
  await addLibraryBookCopies(
    book.id,
    { count: copyCount, accessionPrefix: payload.accessionPrefix || 'LIB' },
    { schoolId: options.schoolId, branchId: payload.branchId || null }
  );

  return getLibraryBook(book.id, { schoolId: options.schoolId });
}

export async function updateLibraryBook(
  bookId: string,
  payload: BookPayload,
  options: { schoolId: string }
): Promise<LibraryBook> {
  const { error } = await supabase
    .from('library_books')
    .update({
      title: payload.title.trim(),
      subtitle: payload.subtitle?.trim() || null,
      author: payload.author.trim(),
      isbn: payload.isbn?.trim() || null,
      category_id: payload.categoryId || null,
      publisher: payload.publisher?.trim() || null,
      publication_year: payload.publicationYear ?? null,
      edition: payload.edition?.trim() || null,
      subject_area: payload.subjectArea?.trim() || null,
      grade_level: payload.gradeLevel?.trim() || null,
      shelf_location: payload.shelfLocation?.trim() || null,
      daily_fine_amount: Number(payload.dailyFineAmount ?? 0),
      description: payload.description?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', bookId);
  if (error) fail(error.message);
  return getLibraryBook(bookId, { schoolId: options.schoolId });
}

export async function addLibraryBookCopies(
  bookId: string,
  payload: { count: number; accessionPrefix: string },
  options: { schoolId: string; branchId?: string | null }
): Promise<void> {
  const { copies, books } = await loadTenantCatalogPrimitives(options.schoolId);
  const book = books.find((b) => b.id === bookId);
  const existingSet = new Set(copies.map((c) => c.accession_number.toUpperCase()));
  const prefix = (payload.accessionPrefix || 'LIB')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 18) || 'LIB';

  const count = Math.min(100, Math.max(1, payload.count));
  const todayIso = getTodayIso();
  const rowsToInsert: Array<Record<string, unknown>> = [];
  let seq = copies.filter((c) => c.book_id === bookId).length + 1;

  while (rowsToInsert.length < count) {
    const candidate = `${prefix}-${String(seq).padStart(2, '0')}`;
    seq += 1;
    if (!existingSet.has(candidate)) {
      existingSet.add(candidate);
      rowsToInsert.push({
        tenant_id: options.schoolId,
        branch_id: options.branchId ?? book?.branch_id ?? null,
        book_id: bookId,
        accession_number: candidate,
        status: 'AVAILABLE',
        acquired_date: todayIso,
        condition_note: 'Good',
      });
    }
  }

  const { error } = await supabase.from('library_copies').insert(rowsToInsert);
  if (error) fail(error.message);
}

export async function updateLibraryCopy(
  copyId: string,
  patch: { status: LibraryCopyStatus; conditionNote?: string }
): Promise<void> {
  const { error } = await supabase
    .from('library_copies')
    .update({
      status: patch.status,
      ...(patch.conditionNote !== undefined ? { condition_note: patch.conditionNote } : {}),
    })
    .eq('id', copyId);
  if (error) fail(error.message);
}

export async function listLibraryLoans(params: {
  schoolId: string;
  branchId?: string;
  borrowerId?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  borrowerType?: string;
}): Promise<{
  items: LibraryLoan[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}> {
  const {
    schoolId,
    branchId = 'all',
    borrowerId,
    page = 1,
    pageSize = 15,
    search = '',
    status = 'ACTIVE',
    borrowerType = 'all',
  } = params;

  const { books, copies, loans } = await loadTenantCatalogPrimitives(schoolId);
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));

  let items = loans
    .filter((l) => branchId === 'all' || !l.branch_id || l.branch_id === branchId)
    .map((l) => hydrateLoan(l, bookMap, copyMap));

  if (borrowerId) {
    items = items.filter((l) => l.borrowerId === borrowerId);
  }
  if (borrowerType && borrowerType !== 'all') {
    items = items.filter((l) => l.borrowerType === borrowerType);
  }
  if (status === 'ACTIVE') {
    items = items.filter((l) => l.status === 'ISSUED' || l.status === 'OVERDUE');
  } else if (status && status !== 'all') {
    items = items.filter((l) => l.status === status);
  }

  const q = search.trim().toLowerCase();
  if (q) {
    items = items.filter((l) =>
      `${l.bookTitle} ${l.bookAuthor} ${l.accessionNumber} ${l.borrowerName} ${l.borrowerIdentifier}`
        .toLowerCase()
        .includes(q)
    );
  }

  items.sort((a, b) => (b.issuedDate ?? '').localeCompare(a.issuedDate ?? '') || a.bookTitle.localeCompare(b.bookTitle));

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    pagination: { page: safePage, pageSize, total, totalPages },
  };
}

export async function listLibraryBorrowers(params: {
  schoolId: string;
  type: LibraryBorrowerType;
  search?: string;
  limit?: number;
}): Promise<{ borrowers: LibraryBorrowerOption[] }> {
  const { schoolId, type, search = '', limit = 40 } = params;
  const q = search.trim().toLowerCase();

  if (type === 'STUDENT') {
    const { data, error } = await supabase
      .from('students')
      .select('id, first_name, last_name, admission_number, branch_id, status')
      .eq('tenant_id', schoolId)
      .limit(200);
    if (error) fail(error.message);
    const list = ((data ?? []) as Array<{
      id: string;
      first_name: string;
      last_name: string;
      admission_number: string;
      branch_id: string | null;
      status: string;
    }>)
      .filter((s) => s.status === 'ACTIVE')
      .map((s) => ({
        id: s.id,
        type: 'STUDENT' as const,
        fullName: `${s.first_name} ${s.last_name}`.trim(),
        identifier: s.admission_number,
        branchId: s.branch_id,
      }))
      .filter((b) => !q || `${b.fullName} ${b.identifier}`.toLowerCase().includes(q))
      .slice(0, limit);
    return { borrowers: list };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, email, role, is_active')
    .eq('tenant_id', schoolId)
    .limit(200);
  if (error) fail(error.message);

  const list = ((data ?? []) as Array<{
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    role: string;
    is_active: boolean;
  }>)
    .filter((p) => p.is_active !== false)
    .map((p) => ({
      id: p.id,
      type,
      fullName: `${p.first_name} ${p.last_name}`.trim() || p.email,
      identifier: p.email,
      branchId: null,
    }))
    .filter((b) => !q || `${b.fullName} ${b.identifier}`.toLowerCase().includes(q))
    .slice(0, limit);

  return { borrowers: list };
}

export async function issueLibraryLoan(
  payload: {
    bookId: string;
    copyId?: string;
    borrowerType: LibraryBorrowerType;
    borrowerId: string;
    dueDate: string;
    notes?: string;
  },
  options: { schoolId: string; actorId?: string | null }
): Promise<LibraryLoan> {
  const { books, copies } = await loadTenantCatalogPrimitives(options.schoolId);
  const book = books.find((b) => b.id === payload.bookId);
  if (!book) fail('Selected book not found.');

  const targetCopy = payload.copyId
    ? copies.find((c) => c.id === payload.copyId && c.book_id === payload.bookId && c.status === 'AVAILABLE')
    : copies.find((c) => c.book_id === payload.bookId && c.status === 'AVAILABLE');
  if (!targetCopy) fail('No available copy found for this title.');

  const { borrowers } = await listLibraryBorrowers({
    schoolId: options.schoolId,
    type: payload.borrowerType,
    limit: 200,
  });
  const borrower = borrowers.find((b) => b.id === payload.borrowerId);
  if (!borrower) fail('Selected borrower was not found.');

  const { data: insertedLoan, error: insertError } = await supabase
    .from('library_loans')
    .insert({
      tenant_id: options.schoolId,
      branch_id: book.branch_id ?? targetCopy.branch_id ?? borrower.branchId ?? null,
      book_id: book.id,
      copy_id: targetCopy.id,
      borrower_type: payload.borrowerType,
      borrower_id: borrower.id,
      borrower_name: borrower.fullName,
      borrower_identifier: borrower.identifier,
      issued_date: getTodayIso(),
      due_date: payload.dueDate,
      returned_date: null,
      status: 'ISSUED',
      return_condition: null,
      fine_amount: 0,
      fine_paid: true,
      notes: payload.notes || null,
      issued_by: options.actorId ?? null,
    })
    .select()
    .single();
  if (insertError) fail(insertError.message);

  const { error: copyError } = await supabase
    .from('library_copies')
    .update({ status: 'ISSUED' })
    .eq('id', targetCopy.id);
  if (copyError) fail(copyError.message);

  return hydrateLoan(insertedLoan as RawLoanRow, new Map([[book.id, book]]), new Map([[targetCopy.id, targetCopy]]));
}

export async function returnLibraryLoan(
  loanId: string,
  payload: {
    condition: LibraryReturnCondition;
    fineAmountOverride: number;
    finePaid: boolean;
    notes?: string;
  },
  options: { schoolId: string }
): Promise<void> {
  const { loans } = await loadTenantCatalogPrimitives(options.schoolId);
  const loan = loans.find((l) => l.id === loanId);
  if (!loan) fail('Loan record not found.');

  const isLost = payload.condition === 'LOST';
  const nextLoanStatus: LibraryLoanStatus = isLost ? 'LOST' : 'RETURNED';
  const nextCopyStatus: LibraryCopyStatus =
    payload.condition === 'LOST' ? 'LOST' : payload.condition === 'DAMAGED' ? 'DAMAGED' : 'AVAILABLE';

  const { error: loanErr } = await supabase
    .from('library_loans')
    .update({
      returned_date: getTodayIso(),
      status: nextLoanStatus,
      return_condition: payload.condition,
      fine_amount: Math.max(0, Number(payload.fineAmountOverride || 0)),
      fine_paid: Number(payload.fineAmountOverride || 0) === 0 ? true : payload.finePaid,
      notes: payload.notes ?? loan.notes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', loanId);
  if (loanErr) fail(loanErr.message);

  const { error: copyErr } = await supabase
    .from('library_copies')
    .update({
      status: nextCopyStatus,
      condition_note: payload.condition === 'DAMAGED' ? 'Returned damaged' : payload.condition === 'LOST' ? 'Reported lost' : 'Good',
    })
    .eq('id', loan.copy_id);
  if (copyErr) fail(copyErr.message);
}

export async function renewLibraryLoan(
  loanId: string,
  payload: { dueDate: string }
): Promise<void> {
  const { error } = await supabase
    .from('library_loans')
    .update({
      due_date: payload.dueDate,
      status: 'ISSUED',
      updated_at: new Date().toISOString(),
    })
    .eq('id', loanId);
  if (error) fail(error.message);
}

export async function markLibraryFinePaid(loanId: string, finePaid: boolean): Promise<void> {
  const { error } = await supabase
    .from('library_loans')
    .update({ fine_paid: finePaid, updated_at: new Date().toISOString() })
    .eq('id', loanId);
  if (error) fail(error.message);
}
