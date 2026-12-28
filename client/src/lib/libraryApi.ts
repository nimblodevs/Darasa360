import { localData } from '@/lib/local-data';
import type {
  Invoice,
  LibraryBook,
  LibraryBorrowerOption,
  LibraryBorrowerType,
  LibraryCategory,
  LibraryClassSet,
  LibraryClearanceStatus,
  LibraryCopy,
  LibraryCopyCondition,
  LibraryCopySource,
  LibraryCopyStatus,
  LibraryFine,
  LibraryFineStatus,
  LibraryFineType,
  LibraryLoan,
  LibraryLoanStatus,
  LibraryLostItemFeeMode,
  LibraryMember,
  LibraryMemberStatus,
  LibraryReportSnapshot,
  LibraryReservation,
  LibraryReservationStatus,
  LibraryReturnCondition,
  LibrarySettings,
  LibraryShelfLocation,
  LibraryStocktake,
  LibraryStocktakeFoundStatus,
  LibraryStocktakeLine,
  LibraryStocktakeStatus,
  LibrarySummary,
} from '@/types/types';

function fail(message: string): never {
  throw new Error(message);
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate.slice(0, 10)}T00:00:00.000Z`);
  return new Date(base.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function computeDaysOverdue(dueDate: string, returnedDate?: string | null): number {
  const compare = (returnedDate || getTodayIso()).slice(0, 10);
  const dueMs = Date.parse(`${dueDate.slice(0, 10)}T00:00:00.000Z`);
  const cmpMs = Date.parse(`${compare}T00:00:00.000Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(cmpMs) || cmpMs <= dueMs) return 0;
  return Math.round((cmpMs - dueMs) / 86_400_000);
}

function defaultSettings(schoolId: string): LibrarySettings {
  return {
    tenant_id: schoolId,
    isEnabled: false,
    loanDaysStudent: 14,
    loanDaysStaff: 30,
    maxLoansStudent: 3,
    maxLoansStaff: 6,
    maxRenewals: 2,
    finePerDay: 20,
    fineCap: 500,
    graceDays: 1,
    blockBorrowingAtFineAmount: 200,
    lostItemFeeMode: 'REPLACEMENT_COST',
    fixedLostItemFee: 1000,
    fineCountsWeekendsAndHolidays: false,
    skipClosedCalendarDays: true,
    postFinesToFees: true,
    allowSelfReservation: true,
  };
}

interface RawSettingsRow {
  tenant_id: string;
  is_enabled?: boolean;
  loan_days_student?: number;
  loan_days_staff?: number;
  max_loans_student?: number;
  max_loans_staff?: number;
  max_renewals?: number;
  fine_per_day?: number | string;
  fine_cap?: number | string | null;
  grace_days?: number;
  block_borrowing_at_fine_amount?: number | string;
  lost_item_fee_mode?: LibraryLostItemFeeMode;
  fixed_lost_item_fee?: number | string;
  fine_counts_weekends_and_holidays?: boolean;
  skip_closed_calendar_days?: boolean;
  post_fines_to_fees?: boolean;
  allow_self_reservation?: boolean;
  updated_at?: string;
}

interface RawCategoryRow {
  id: string;
  tenant_id: string;
  name: string;
  code: string | null;
  description: string | null;
  default_loan_days?: number | null;
  is_active: boolean;
  created_at?: string;
}

interface RawShelfLocationRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  name: string;
  code: string | null;
  notes: string | null;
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
  language?: string | null;
  classification?: string | null;
  subject_area: string | null;
  grade_level: string | null;
  shelf_location: string | null;
  shelf_location_id?: string | null;
  daily_fine_amount: number | string;
  replacement_cost?: number | string | null;
  is_reference_only?: boolean;
  tags?: string[] | null;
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
  shelf_location_id?: string | null;
  condition?: LibraryCopyCondition;
  price?: number | string | null;
  source?: LibraryCopySource;
  acquisition_ref?: string | null;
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
  renewal_count?: number;
  status: LibraryLoanStatus;
  return_condition: LibraryReturnCondition | null;
  fine_amount: number | string;
  fine_paid: boolean;
  fine_payment_order_id?: string | null;
  notes: string | null;
  issued_by: string | null;
  created_at?: string;
}

interface RawMemberRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  member_type: LibraryBorrowerType;
  student_id: string | null;
  staff_id: string | null;
  full_name: string;
  identifier: string;
  card_no: string;
  status: LibraryMemberStatus;
  joined_at: string;
}

interface RawReservationRow {
  id: string;
  tenant_id: string;
  book_id: string;
  member_id: string;
  member_name: string;
  member_identifier: string;
  member_type: LibraryBorrowerType;
  requested_at: string;
  status: LibraryReservationStatus;
  ready_at: string | null;
  hold_expires_at: string | null;
  copy_id: string | null;
  notes: string | null;
}

interface RawFineRow {
  id: string;
  tenant_id: string;
  member_id: string;
  member_name: string;
  member_identifier: string;
  loan_id: string | null;
  type: LibraryFineType;
  amount: number | string;
  accrued_days: number;
  status: LibraryFineStatus;
  waived_by: string | null;
  waiver_reason: string | null;
  fee_invoice_line_id: string | null;
  created_at: string;
}

interface RawStocktakeRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  title: string;
  date: string;
  status: LibraryStocktakeStatus;
  shelf_location_id: string | null;
  counted_by: string | null;
  approved_by: string | null;
  created_at: string;
}

interface RawStocktakeLineRow {
  id: string;
  stocktake_id: string;
  copy_id: string;
  expected_status: LibraryCopyStatus;
  found_status: LibraryStocktakeFoundStatus;
  notes: string | null;
}

interface RawClassSetRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  book_id: string;
  grade_level_id: string | null;
  grade_level_name: string;
  classroom_id: string | null;
  classroom_name: string | null;
  term_id: string | null;
  term_name: string;
  issued_to_staff_id: string;
  issued_to_staff_name: string;
  quantity_issued: number;
  quantity_returned: number;
  quantity_lost: number;
  issued_at: string;
  returned_at: string | null;
  status: 'ACTIVE' | 'RECONCILED';
  notes: string | null;
}

function mapSettingsRow(schoolId: string, row: RawSettingsRow | null, tenantSettings?: Record<string, unknown>): LibrarySettings {
  const defaults = defaultSettings(schoolId);
  const embedded = (tenantSettings?.librarySettings as Partial<LibrarySettings> | undefined) ?? undefined;
  const tenantEnabled = tenantSettings?.libraryEnabled === true;
  if (!row && !embedded) {
    return { ...defaults, isEnabled: tenantEnabled };
  }
  return {
    tenant_id: schoolId,
    isEnabled: row?.is_enabled ?? embedded?.isEnabled ?? tenantEnabled,
    loanDaysStudent: Number(row?.loan_days_student ?? embedded?.loanDaysStudent ?? defaults.loanDaysStudent),
    loanDaysStaff: Number(row?.loan_days_staff ?? embedded?.loanDaysStaff ?? defaults.loanDaysStaff),
    maxLoansStudent: Number(row?.max_loans_student ?? embedded?.maxLoansStudent ?? defaults.maxLoansStudent),
    maxLoansStaff: Number(row?.max_loans_staff ?? embedded?.maxLoansStaff ?? defaults.maxLoansStaff),
    maxRenewals: Number(row?.max_renewals ?? embedded?.maxRenewals ?? defaults.maxRenewals),
    finePerDay: Number(row?.fine_per_day ?? embedded?.finePerDay ?? defaults.finePerDay),
    fineCap:
      row?.fine_cap !== undefined
        ? row.fine_cap === null
          ? null
          : Number(row.fine_cap)
        : embedded?.fineCap !== undefined
          ? embedded.fineCap
          : defaults.fineCap,
    graceDays: Number(row?.grace_days ?? embedded?.graceDays ?? defaults.graceDays),
    blockBorrowingAtFineAmount: Number(
      row?.block_borrowing_at_fine_amount ??
        embedded?.blockBorrowingAtFineAmount ??
        defaults.blockBorrowingAtFineAmount
    ),
    lostItemFeeMode: row?.lost_item_fee_mode ?? embedded?.lostItemFeeMode ?? defaults.lostItemFeeMode,
    fixedLostItemFee: Number(row?.fixed_lost_item_fee ?? embedded?.fixedLostItemFee ?? defaults.fixedLostItemFee),
    fineCountsWeekendsAndHolidays: Boolean(
      row?.fine_counts_weekends_and_holidays ??
        embedded?.fineCountsWeekendsAndHolidays ??
        defaults.fineCountsWeekendsAndHolidays
    ),
    skipClosedCalendarDays: Boolean(
      row?.skip_closed_calendar_days ?? embedded?.skipClosedCalendarDays ?? defaults.skipClosedCalendarDays
    ),
    postFinesToFees: Boolean(row?.post_fines_to_fees ?? embedded?.postFinesToFees ?? defaults.postFinesToFees),
    allowSelfReservation: Boolean(
      row?.allow_self_reservation ?? embedded?.allowSelfReservation ?? defaults.allowSelfReservation
    ),
    updatedAt: row?.updated_at ?? embedded?.updatedAt,
  };
}

async function safeSelect<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  try {
    const res = await query;
    if (res.error) return [];
    return (res.data ?? []) as T[];
  } catch {
    return [];
  }
}

async function loadTenantCatalogPrimitives(schoolId: string) {
  const [catRes, bookRes, copyRes, loanRes, branchRes, shelfRows, memberRows, reservationRows, fineRows] =
    await Promise.all([
      localData.from('library_categories').select('*').eq('tenant_id', schoolId).limit(500),
      localData.from('library_books').select('*').eq('tenant_id', schoolId).limit(1000),
      localData.from('library_copies').select('*').eq('tenant_id', schoolId).limit(2000),
      localData.from('library_loans').select('*').eq('tenant_id', schoolId).limit(2000),
      localData.from('branches').select('id, name').eq('tenant_id', schoolId).limit(200),
      safeSelect<RawShelfLocationRow>(
        localData.from('library_shelf_locations').select('*').eq('tenant_id', schoolId).limit(300)
      ),
      safeSelect<RawMemberRow>(
        localData.from('library_members').select('*').eq('tenant_id', schoolId).limit(1000)
      ),
      safeSelect<RawReservationRow>(
        localData.from('library_reservations').select('*').eq('tenant_id', schoolId).limit(500)
      ),
      safeSelect<RawFineRow>(
        localData.from('library_fines').select('*').eq('tenant_id', schoolId).limit(1000)
      ),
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
    shelfLocations: shelfRows,
    members: memberRows,
    reservations: reservationRows,
    fines: fineRows,
  };
}

function hydrateLoan(
  row: RawLoanRow,
  bookMap: Map<string, RawBookRow>,
  copyMap: Map<string, RawCopyRow>,
  settings?: LibrarySettings
): LibraryLoan {
  const book = bookMap.get(row.book_id);
  const copy = copyMap.get(row.copy_id);
  const todayIso = getTodayIso();
  const isClosed = row.status === 'RETURNED' || row.status === 'LOST';
  const effectiveStatus: LibraryLoanStatus =
    !isClosed && row.due_date.slice(0, 10) < todayIso ? 'OVERDUE' : row.status;
  const rawOverdueDays = isClosed
    ? computeDaysOverdue(row.due_date, row.returned_date)
    : computeDaysOverdue(row.due_date, null);
  const graceDays = settings?.graceDays ?? 0;
  const chargeableDays = Math.max(0, rawOverdueDays - graceDays);
  const dailyFine = Number(book?.daily_fine_amount ?? settings?.finePerDay ?? 0);
  const rawFine = chargeableDays * dailyFine;
  const estimatedFine =
    settings?.fineCap !== null && settings?.fineCap !== undefined
      ? Math.min(rawFine, settings.fineCap)
      : rawFine;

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
    renewalCount: Number(row.renewal_count ?? 0),
    status: effectiveStatus,
    returnCondition: row.return_condition,
    daysOverdue: rawOverdueDays,
    estimatedFine,
    fineAmount: Number(row.fine_amount ?? 0),
    finePaid: Boolean(row.fine_paid),
    finePaymentOrderId: row.fine_payment_order_id ?? null,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export async function getLibrarySettings(schoolId: string): Promise<LibrarySettings> {
  const [settingsRes, tenantRes] = await Promise.all([
    localData.from('library_settings').select('*').eq('tenant_id', schoolId).maybeSingle(),
    localData.from('tenants').select('id, settings').eq('id', schoolId).maybeSingle(),
  ]);

  const row = settingsRes.error ? null : ((settingsRes.data as RawSettingsRow | null) ?? null);
  const tenantSettings =
    !tenantRes.error && tenantRes.data
      ? ((tenantRes.data as { settings?: Record<string, unknown> }).settings ?? {})
      : {};

  return mapSettingsRow(schoolId, row, tenantSettings);
}

export async function updateLibrarySettings(
  schoolId: string,
  patch: Partial<Omit<LibrarySettings, 'tenant_id'>>
): Promise<LibrarySettings> {
  const current = await getLibrarySettings(schoolId);
  const next: LibrarySettings = {
    ...current,
    ...patch,
    tenant_id: schoolId,
    updatedAt: new Date().toISOString(),
  };

  const { data: tenantRow } = await localData
    .from('tenants')
    .select('id, settings')
    .eq('id', schoolId)
    .maybeSingle();

  const existingTenantSettings =
    ((tenantRow as { settings?: Record<string, unknown> } | null)?.settings ?? {});

  const { error: tenantErr } = await localData
    .from('tenants')
    .update({
      settings: {
        ...existingTenantSettings,
        libraryEnabled: next.isEnabled,
        librarySettings: next,
      },
    })
    .eq('id', schoolId);

  if (tenantErr) fail(tenantErr.message);

  try {
    await localData
      .from('library_settings')
      .upsert(
        {
          tenant_id: schoolId,
          is_enabled: next.isEnabled,
          loan_days_student: next.loanDaysStudent,
          loan_days_staff: next.loanDaysStaff,
          max_loans_student: next.maxLoansStudent,
          max_loans_staff: next.maxLoansStaff,
          max_renewals: next.maxRenewals,
          fine_per_day: next.finePerDay,
          fine_cap: next.fineCap,
          grace_days: next.graceDays,
          block_borrowing_at_fine_amount: next.blockBorrowingAtFineAmount,
          lost_item_fee_mode: next.lostItemFeeMode,
          fixed_lost_item_fee: next.fixedLostItemFee,
          fine_counts_weekends_and_holidays: next.fineCountsWeekendsAndHolidays,
          skip_closed_calendar_days: next.skipClosedCalendarDays,
          post_fines_to_fees: next.postFinesToFees,
          allow_self_reservation: next.allowSelfReservation,
          updated_at: next.updatedAt,
        },
        { onConflict: 'tenant_id' }
      );
  } catch {
    // Tenant settings remains authoritative when library_settings table is absent.
  }

  return next;
}

export async function setLibraryEnabled(schoolId: string, enabled: boolean): Promise<LibrarySettings> {
  return updateLibrarySettings(schoolId, { isEnabled: enabled });
}

export async function getLibrarySummary(params: {
  schoolId: string;
  branchId?: string;
  borrowerId?: string;
}): Promise<LibrarySummary> {
  const { schoolId, branchId = 'all', borrowerId } = params;
  const [{ categories, books, copies, loans, shelfLocations, members, reservations }, settings] =
    await Promise.all([loadTenantCatalogPrimitives(schoolId), getLibrarySettings(schoolId)]);

  const branchFilteredBooks =
    branchId && branchId !== 'all'
      ? books.filter((b) => !b.branch_id || b.branch_id === branchId)
      : books;
  const bookIds = new Set(branchFilteredBooks.map((b) => b.id));
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));

  const scopedCopies = copies.filter((c) => bookIds.has(c.book_id));
  const availableCopies = scopedCopies.filter((c) => c.status === 'AVAILABLE').length;

  let relevantLoans = loans
    .filter((l) => bookIds.has(l.book_id))
    .map((l) => hydrateLoan(l, bookMap, copyMap, settings));
  if (borrowerId) {
    relevantLoans = relevantLoans.filter((l) => l.borrowerId === borrowerId);
  }

  const openLoans = relevantLoans.filter((l) => l.status === 'ISSUED' || l.status === 'OVERDUE');
  const overdueLoans = openLoans.filter((l) => l.status === 'OVERDUE');
  const outstandingFines = relevantLoans
    .filter((l) => !l.finePaid)
    .reduce(
      (sum, l) => sum + (l.status === 'RETURNED' || l.status === 'LOST' ? l.fineAmount : l.estimatedFine),
      0
    );

  return {
    totalTitles: branchFilteredBooks.filter((b) => b.is_active !== false).length,
    totalCopies: scopedCopies.length,
    availableCopies,
    categoriesCount: categories.filter((c) => c.is_active !== false).length,
    shelfLocationsCount: shelfLocations.filter((s) => s.is_active !== false).length,
    membersCount: members.filter((m) => m.status === 'ACTIVE').length,
    activeReservationsCount: reservations.filter((r) => r.status === 'WAITING' || r.status === 'READY').length,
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
      defaultLoanDays: c.default_loan_days ?? null,
      isActive: c.is_active !== false,
      bookCount: counts.get(c.id) ?? 0,
      created_at: c.created_at,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { categories: list };
}

export async function createLibraryCategory(
  payload: { name: string; code?: string; description?: string; defaultLoanDays?: number | null },
  options: { schoolId: string }
): Promise<LibraryCategory> {
  const { data, error } = await localData
    .from('library_categories')
    .insert({
      tenant_id: options.schoolId,
      name: payload.name.trim(),
      code: payload.code?.trim() || null,
      description: payload.description?.trim() || null,
      default_loan_days: payload.defaultLoanDays ?? null,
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
    defaultLoanDays: row.default_loan_days ?? null,
    isActive: row.is_active !== false,
    bookCount: 0,
    created_at: row.created_at,
  };
}

export async function updateLibraryCategory(
  categoryId: string,
  patch: { isActive?: boolean; name?: string; code?: string; description?: string; defaultLoanDays?: number | null }
): Promise<void> {
  const dbPatch: Record<string, unknown> = {};
  if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;
  if (patch.name !== undefined) dbPatch.name = patch.name;
  if (patch.code !== undefined) dbPatch.code = patch.code;
  if (patch.description !== undefined) dbPatch.description = patch.description;
  if (patch.defaultLoanDays !== undefined) dbPatch.default_loan_days = patch.defaultLoanDays;
  const { error } = await localData.from('library_categories').update(dbPatch).eq('id', categoryId);
  if (error) fail(error.message);
}

export async function listLibraryShelfLocations(params: {
  schoolId: string;
  branchId?: string;
  includeInactive?: boolean;
}): Promise<{ locations: LibraryShelfLocation[] }> {
  const { schoolId, branchId = 'all', includeInactive = false } = params;
  const { shelfLocations, books, copies } = await loadTenantCatalogPrimitives(schoolId);
  const bookCounts = new Map<string, number>();
  const copyCounts = new Map<string, number>();
  for (const b of books) {
    if (b.shelf_location_id) {
      bookCounts.set(b.shelf_location_id, (bookCounts.get(b.shelf_location_id) ?? 0) + 1);
    }
  }
  for (const c of copies) {
    if (c.shelf_location_id) {
      copyCounts.set(c.shelf_location_id, (copyCounts.get(c.shelf_location_id) ?? 0) + 1);
    }
  }
  const locations = shelfLocations
    .filter((loc) => (includeInactive || loc.is_active !== false) && (branchId === 'all' || !loc.branch_id || loc.branch_id === branchId))
    .map((loc) => ({
      id: loc.id,
      tenant_id: loc.tenant_id,
      branch_id: loc.branch_id,
      name: loc.name,
      code: loc.code,
      notes: loc.notes,
      isActive: loc.is_active !== false,
      bookCount: bookCounts.get(loc.id) ?? 0,
      copyCount: copyCounts.get(loc.id) ?? 0,
      created_at: loc.created_at,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { locations };
}

export async function createLibraryShelfLocation(
  payload: { name: string; code?: string; notes?: string; branchId?: string | null },
  options: { schoolId: string }
): Promise<LibraryShelfLocation> {
  const { data, error } = await localData
    .from('library_shelf_locations')
    .insert({
      tenant_id: options.schoolId,
      branch_id: payload.branchId || null,
      name: payload.name.trim(),
      code: payload.code?.trim() || null,
      notes: payload.notes?.trim() || null,
      is_active: true,
    })
    .select()
    .single();
  if (error) fail(error.message);
  const row = data as RawShelfLocationRow;
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    branch_id: row.branch_id,
    name: row.name,
    code: row.code,
    notes: row.notes,
    isActive: row.is_active !== false,
    bookCount: 0,
    copyCount: 0,
    created_at: row.created_at,
  };
}

export async function updateLibraryShelfLocation(
  locationId: string,
  patch: { isActive?: boolean; name?: string; code?: string; notes?: string }
): Promise<void> {
  const dbPatch: Record<string, unknown> = {};
  if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;
  if (patch.name !== undefined) dbPatch.name = patch.name;
  if (patch.code !== undefined) dbPatch.code = patch.code;
  if (patch.notes !== undefined) dbPatch.notes = patch.notes;
  const { error } = await localData.from('library_shelf_locations').update(dbPatch).eq('id', locationId);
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

  const { categories, books, copies, branches, shelfLocations } = await loadTenantCatalogPrimitives(schoolId);
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const shelfMap = new Map(shelfLocations.map((s) => [s.id, s.name]));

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
        language: b.language ?? null,
        classification: b.classification ?? null,
        subjectArea: b.subject_area,
        gradeLevel: b.grade_level,
        shelfLocation: b.shelf_location ?? (b.shelf_location_id ? shelfMap.get(b.shelf_location_id) ?? null : null),
        shelfLocationId: b.shelf_location_id ?? null,
        dailyFineAmount: Number(b.daily_fine_amount ?? 0),
        replacementCost: b.replacement_cost !== undefined && b.replacement_cost !== null ? Number(b.replacement_cost) : null,
        isReferenceOnly: Boolean(b.is_reference_only),
        tags: Array.isArray(b.tags) ? b.tags : [],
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
      const haystack = `${b.title} ${b.subtitle ?? ''} ${b.author} ${b.isbn ?? ''} ${b.subjectArea ?? ''} ${b.shelfLocation ?? ''} ${b.classification ?? ''}`.toLowerCase();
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
  const { categories, books, copies, loans, branches, shelfLocations } = await loadTenantCatalogPrimitives(options.schoolId);
  const row = books.find((b) => b.id === bookId);
  if (!row) fail('Library book not found.');

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const shelfMap = new Map(shelfLocations.map((s) => [s.id, s.name]));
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
        shelfLocationId: c.shelf_location_id ?? null,
        shelfLocationName: c.shelf_location_id ? (shelfMap.get(c.shelf_location_id) ?? null) : null,
        condition: c.condition ?? 'GOOD',
        price: c.price !== undefined && c.price !== null ? Number(c.price) : null,
        source: c.source ?? 'PURCHASE',
        acquisitionRef: c.acquisition_ref ?? null,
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
    language: row.language ?? null,
    classification: row.classification ?? null,
    subjectArea: row.subject_area,
    gradeLevel: row.grade_level,
    shelfLocation: row.shelf_location ?? (row.shelf_location_id ? shelfMap.get(row.shelf_location_id) ?? null : null),
    shelfLocationId: row.shelf_location_id ?? null,
    dailyFineAmount: Number(row.daily_fine_amount ?? 0),
    replacementCost: row.replacement_cost !== undefined && row.replacement_cost !== null ? Number(row.replacement_cost) : null,
    isReferenceOnly: Boolean(row.is_reference_only),
    tags: Array.isArray(row.tags) ? row.tags : [],
    description: row.description,
    isActive: row.is_active !== false,
    totalCopies: bookCopies.length,
    availableCopies: bookCopies.filter((c) => c.status === 'AVAILABLE').length,
    copies: bookCopies,
    createdAt: row.created_at,
  };
}

export async function lookupLibraryCopyByAccession(
  accessionNumber: string,
  options: { schoolId: string }
): Promise<{ book: LibraryBook; copy: LibraryCopy } | null> {
  const normalized = accessionNumber.trim().toLowerCase();
  if (!normalized) return null;
  const { copies } = await loadTenantCatalogPrimitives(options.schoolId);
  const copyRow = copies.find((c) => c.accession_number.toLowerCase() === normalized);
  if (!copyRow) return null;
  const book = await getLibraryBook(copyRow.book_id, options);
  const copy = book.copies?.find((c) => c.id === copyRow.id);
  if (!copy) return null;
  return { book, copy };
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
  language?: string;
  classification?: string;
  subjectArea?: string;
  gradeLevel?: string;
  shelfLocation?: string;
  shelfLocationId?: string | null;
  dailyFineAmount?: number;
  replacementCost?: number | null;
  isReferenceOnly?: boolean;
  description?: string;
  initialCopies?: number;
  accessionPrefix?: string;
  copySource?: LibraryCopySource;
  acquisitionRef?: string;
  branchId?: string | null;
}

export async function createLibraryBook(
  payload: BookPayload,
  options: { schoolId: string }
): Promise<LibraryBook> {
  const { data: created, error } = await localData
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
      language: payload.language?.trim() || null,
      classification: payload.classification?.trim() || null,
      subject_area: payload.subjectArea?.trim() || null,
      grade_level: payload.gradeLevel?.trim() || null,
      shelf_location: payload.shelfLocation?.trim() || null,
      shelf_location_id: payload.shelfLocationId || null,
      daily_fine_amount: Number(payload.dailyFineAmount ?? 20),
      replacement_cost: payload.replacementCost ?? null,
      is_reference_only: Boolean(payload.isReferenceOnly),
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
    {
      count: copyCount,
      accessionPrefix: payload.accessionPrefix || 'LIB',
      source: payload.copySource,
      acquisitionRef: payload.acquisitionRef,
      price: payload.replacementCost ?? undefined,
      shelfLocationId: payload.shelfLocationId ?? undefined,
    },
    { schoolId: options.schoolId, branchId: payload.branchId || null }
  );

  return getLibraryBook(book.id, { schoolId: options.schoolId });
}

export async function updateLibraryBook(
  bookId: string,
  payload: BookPayload,
  options: { schoolId: string }
): Promise<LibraryBook> {
  const { error } = await localData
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
      language: payload.language?.trim() || null,
      classification: payload.classification?.trim() || null,
      subject_area: payload.subjectArea?.trim() || null,
      grade_level: payload.gradeLevel?.trim() || null,
      shelf_location: payload.shelfLocation?.trim() || null,
      shelf_location_id: payload.shelfLocationId || null,
      daily_fine_amount: Number(payload.dailyFineAmount ?? 0),
      replacement_cost: payload.replacementCost ?? null,
      is_reference_only: Boolean(payload.isReferenceOnly),
      description: payload.description?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', bookId);
  if (error) fail(error.message);
  return getLibraryBook(bookId, { schoolId: options.schoolId });
}

export async function bulkImportLibraryBooks(
  rows: Array<{
    title: string;
    author: string;
    isbn?: string;
    subjectArea?: string;
    gradeLevel?: string;
    shelfLocation?: string;
    copies?: number;
    accessionPrefix?: string;
    dailyFineAmount?: number;
    replacementCost?: number;
  }>,
  options: { schoolId: string; branchId?: string | null }
): Promise<{ importedTitles: number; importedCopies: number }> {
  let importedTitles = 0;
  let importedCopies = 0;

  for (const row of rows) {
    if (!row.title.trim() || !row.author.trim()) continue;
    const created = await createLibraryBook(
      {
        title: row.title,
        author: row.author,
        isbn: row.isbn,
        subjectArea: row.subjectArea,
        gradeLevel: row.gradeLevel,
        shelfLocation: row.shelfLocation,
        initialCopies: Math.max(1, row.copies ?? 1),
        accessionPrefix: row.accessionPrefix || 'LIB',
        dailyFineAmount: row.dailyFineAmount ?? 20,
        replacementCost: row.replacementCost ?? null,
        branchId: options.branchId ?? null,
      },
      { schoolId: options.schoolId }
    );
    importedTitles += 1;
    importedCopies += created.totalCopies;
  }

  return { importedTitles, importedCopies };
}

export async function addLibraryBookCopies(
  bookId: string,
  payload: {
    count: number;
    accessionPrefix: string;
    source?: LibraryCopySource;
    acquisitionRef?: string;
    price?: number;
    shelfLocationId?: string | null;
  },
  options: { schoolId: string; branchId?: string | null }
): Promise<void> {
  const { copies, books } = await loadTenantCatalogPrimitives(options.schoolId);
  const book = books.find((b) => b.id === bookId);
  const existingSet = new Set(copies.map((c) => c.accession_number.toUpperCase()));
  const prefix =
    (payload.accessionPrefix || 'LIB')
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
        shelf_location_id: payload.shelfLocationId ?? book?.shelf_location_id ?? null,
        condition: 'GOOD',
        price: payload.price ?? book?.replacement_cost ?? null,
        source: payload.source ?? 'PURCHASE',
        acquisition_ref: payload.acquisitionRef?.trim() || null,
        acquired_date: todayIso,
        condition_note: 'Good',
      });
    }
  }

  const { error } = await localData.from('library_copies').insert(rowsToInsert);
  if (error) fail(error.message);
}

export async function updateLibraryCopy(
  copyId: string,
  patch: { status: LibraryCopyStatus; conditionNote?: string; condition?: LibraryCopyCondition }
): Promise<void> {
  const { error } = await localData
    .from('library_copies')
    .update({
      status: patch.status,
      ...(patch.conditionNote !== undefined ? { condition_note: patch.conditionNote } : {}),
      ...(patch.condition !== undefined ? { condition: patch.condition } : {}),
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

  const [{ books, copies, loans }, settings] = await Promise.all([
    loadTenantCatalogPrimitives(schoolId),
    getLibrarySettings(schoolId),
  ]);
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));

  let items = loans
    .filter((l) => branchId === 'all' || !l.branch_id || l.branch_id === branchId)
    .map((l) => hydrateLoan(l, bookMap, copyMap, settings));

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

export async function listLibraryMembers(params: {
  schoolId: string;
  branchId?: string;
  memberType?: 'all' | LibraryBorrowerType;
  status?: 'all' | LibraryMemberStatus;
  search?: string;
}): Promise<{ members: LibraryMember[] }> {
  const { schoolId, branchId = 'all', memberType = 'all', status = 'all', search = '' } = params;
  const [{ members, loans, fines, books, copies }, settings, studentsRes, profilesRes] = await Promise.all([
    loadTenantCatalogPrimitives(schoolId),
    getLibrarySettings(schoolId),
    localData.from('students').select('id, first_name, last_name, admission_number, branch_id, status').eq('tenant_id', schoolId).limit(300),
    localData.from('profiles').select('id, first_name, last_name, email, role, is_active').eq('tenant_id', schoolId).limit(300),
  ]);

  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));
  const hydratedLoans = loans.map((l) => hydrateLoan(l, bookMap, copyMap, settings));

  const memberByEntityId = new Map<string, RawMemberRow>();
  for (const m of members) {
    if (m.student_id) memberByEntityId.set(m.student_id, m);
    if (m.staff_id) memberByEntityId.set(m.staff_id, m);
  }

  const combined: LibraryMember[] = [];
  const seenEntityIds = new Set<string>();

  const buildStats = (entityId: string) => {
    const active = hydratedLoans.filter((l) => l.borrowerId === entityId && (l.status === 'ISSUED' || l.status === 'OVERDUE'));
    const overdue = active.filter((l) => l.status === 'OVERDUE');
    const ledgerUnpaid = fines
      .filter((f) => f.member_id === entityId && (f.status === 'PENDING' || f.status === 'INVOICED'))
      .reduce((sum, f) => sum + Number(f.amount ?? 0), 0);
    const loanEstimatedUnpaid = active.reduce((sum, l) => sum + (!l.finePaid ? l.estimatedFine : 0), 0);
    return {
      activeLoansCount: active.length,
      overdueLoansCount: overdue.length,
      unpaidFineAmount: ledgerUnpaid > 0 ? ledgerUnpaid : loanEstimatedUnpaid,
    };
  };

  let cardSeq = members.length + 1;
  for (const s of ((studentsRes.data ?? []) as Array<{
    id: string;
    first_name: string;
    last_name: string;
    admission_number: string;
    branch_id: string | null;
    status: string;
  }>)) {
    seenEntityIds.add(s.id);
    const existing = memberByEntityId.get(s.id);
    const stats = buildStats(s.id);
    combined.push({
      id: existing?.id ?? s.id,
      tenant_id: schoolId,
      branch_id: existing?.branch_id ?? s.branch_id,
      memberType: 'STUDENT',
      studentId: s.id,
      staffId: null,
      fullName: `${s.first_name} ${s.last_name}`.trim(),
      identifier: s.admission_number,
      cardNo: existing?.card_no ?? `LIB-CARD-${String(cardSeq++).padStart(4, '0')}`,
      status: existing?.status ?? (s.status === 'ACTIVE' ? 'ACTIVE' : 'EXPIRED'),
      joinedAt: existing?.joined_at ?? getTodayIso(),
      ...stats,
    });
  }

  for (const p of ((profilesRes.data ?? []) as Array<{
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    role: string;
    is_active: boolean;
  }>)) {
    seenEntityIds.add(p.id);
    const existing = memberByEntityId.get(p.id);
    const stats = buildStats(p.id);
    combined.push({
      id: existing?.id ?? p.id,
      tenant_id: schoolId,
      branch_id: existing?.branch_id ?? null,
      memberType: existing?.member_type ?? 'STAFF',
      studentId: null,
      staffId: p.id,
      fullName: `${p.first_name} ${p.last_name}`.trim() || p.email,
      identifier: p.email,
      cardNo: existing?.card_no ?? `LIB-STAFF-${String(cardSeq++).padStart(4, '0')}`,
      status: existing?.status ?? (p.is_active !== false ? 'ACTIVE' : 'EXPIRED'),
      joinedAt: existing?.joined_at ?? getTodayIso(),
      ...stats,
    });
  }

  for (const m of members) {
    const entityId = m.student_id ?? m.staff_id ?? m.id;
    if (seenEntityIds.has(entityId)) continue;
    const stats = buildStats(entityId);
    combined.push({
      id: m.id,
      tenant_id: m.tenant_id,
      branch_id: m.branch_id,
      memberType: m.member_type,
      studentId: m.student_id,
      staffId: m.staff_id,
      fullName: m.full_name,
      identifier: m.identifier,
      cardNo: m.card_no,
      status: m.status,
      joinedAt: m.joined_at,
      ...stats,
    });
  }

  const q = search.trim().toLowerCase();
  const filtered = combined
    .filter((m) => branchId === 'all' || !m.branch_id || m.branch_id === branchId)
    .filter((m) => memberType === 'all' || m.memberType === memberType)
    .filter((m) => status === 'all' || m.status === status)
    .filter((m) => !q || `${m.fullName} ${m.identifier} ${m.cardNo}`.toLowerCase().includes(q))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  return { members: filtered };
}

export async function syncLibraryMembers(schoolId: string): Promise<{ syncedCount: number }> {
  const { members } = await listLibraryMembers({ schoolId });
  const existingRows = await safeSelect<RawMemberRow>(
    localData.from('library_members').select('*').eq('tenant_id', schoolId).limit(1000)
  );
  const existingEntityIds = new Set(
    existingRows.map((r) => r.student_id ?? r.staff_id ?? r.id)
  );
  let syncedCount = 0;

  for (const member of members) {
    const entityId = member.studentId ?? member.staffId ?? member.id;
    if (existingEntityIds.has(entityId)) continue;
    const { error } = await localData.from('library_members').insert({
      tenant_id: schoolId,
      branch_id: member.branch_id,
      member_type: member.memberType,
      student_id: member.studentId,
      staff_id: member.staffId,
      full_name: member.fullName,
      identifier: member.identifier,
      card_no: member.cardNo,
      status: member.status,
      joined_at: member.joinedAt,
    });
    if (!error) syncedCount += 1;
  }

  return { syncedCount };
}

export async function updateLibraryMemberStatus(
  schoolId: string,
  member: LibraryMember,
  status: LibraryMemberStatus
): Promise<void> {
  const existingRows = await safeSelect<RawMemberRow>(
    localData.from('library_members').select('*').eq('tenant_id', schoolId).limit(1000)
  );
  const entityId = member.studentId ?? member.staffId ?? member.id;
  const existing = existingRows.find(
    (r) => r.id === member.id || (member.studentId && r.student_id === member.studentId) || (member.staffId && r.staff_id === member.staffId)
  );

  if (existing) {
    const { error } = await localData
      .from('library_members')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', existing.id);
    if (error) fail(error.message);
  } else {
    const { error } = await localData.from('library_members').insert({
      tenant_id: schoolId,
      branch_id: member.branch_id,
      member_type: member.memberType,
      student_id: member.studentId ?? (member.memberType === 'STUDENT' ? entityId : null),
      staff_id: member.staffId ?? (member.memberType !== 'STUDENT' ? entityId : null),
      full_name: member.fullName,
      identifier: member.identifier,
      card_no: member.cardNo,
      status,
      joined_at: member.joinedAt,
    });
    if (error) fail(error.message);
  }
}

export async function getLibraryClearance(params: {
  schoolId: string;
  branchId?: string;
}): Promise<{ clearances: LibraryClearanceStatus[] }> {
  const { members } = await listLibraryMembers({
    schoolId: params.schoolId,
    branchId: params.branchId,
  });

  const clearances: LibraryClearanceStatus[] = members.map((m) => {
    const blockingReasons: string[] = [];
    if (m.activeLoansCount > 0) {
      blockingReasons.push(`${m.activeLoansCount} unreturned ${m.activeLoansCount === 1 ? 'book' : 'books'}`);
    }
    if (m.unpaidFineAmount > 0) {
      blockingReasons.push(`KSh ${m.unpaidFineAmount.toLocaleString('en-US')} unpaid fine`);
    }
    if (m.status === 'SUSPENDED') {
      blockingReasons.push('Library membership suspended');
    }
    return {
      memberId: m.studentId ?? m.staffId ?? m.id,
      memberName: m.fullName,
      memberType: m.memberType,
      identifier: m.identifier,
      cardNo: m.cardNo,
      memberStatus: m.status,
      activeLoansCount: m.activeLoansCount,
      overdueLoansCount: m.overdueLoansCount,
      unpaidFinesAmount: m.unpaidFineAmount,
      cleared: blockingReasons.length === 0,
      blockingReasons,
    };
  });

  return { clearances };
}

export async function listLibraryBorrowers(params: {
  schoolId: string;
  type: LibraryBorrowerType;
  search?: string;
  limit?: number;
}): Promise<{ borrowers: LibraryBorrowerOption[] }> {
  const { schoolId, type, search = '', limit = 40 } = params;
  const { members } = await listLibraryMembers({
    schoolId,
    search,
  });

  const borrowers: LibraryBorrowerOption[] = members
    .filter((m) => (type === 'STUDENT' ? m.memberType === 'STUDENT' : m.memberType !== 'STUDENT'))
    .slice(0, limit)
    .map((m) => ({
      id: m.studentId ?? m.staffId ?? m.id,
      type,
      fullName: m.fullName,
      identifier: m.identifier,
      branchId: m.branch_id,
      cardNo: m.cardNo,
      memberStatus: m.status,
      activeLoansCount: m.activeLoansCount,
      unpaidFineAmount: m.unpaidFineAmount,
    }));

  return { borrowers };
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
  const [{ books, copies, loans, reservations }, settings, { members }] = await Promise.all([
    loadTenantCatalogPrimitives(options.schoolId),
    getLibrarySettings(options.schoolId),
    listLibraryMembers({ schoolId: options.schoolId }),
  ]);

  const book = books.find((b) => b.id === payload.bookId);
  if (!book) fail('Selected book not found.');
  if (book.is_reference_only) {
    fail('This title is marked as reference-only and cannot be borrowed outside the library.');
  }

  const member = members.find((m) => (m.studentId ?? m.staffId ?? m.id) === payload.borrowerId);
  if (member && member.status !== 'ACTIVE') {
    fail(`Borrower library membership is ${member.status.toLowerCase()} and cannot check out books.`);
  }
  const activeLimit =
    payload.borrowerType === 'STUDENT' ? settings.maxLoansStudent : settings.maxLoansStaff;
  if (member && member.activeLoansCount >= activeLimit) {
    fail(`Borrower has reached the maximum active loan limit of ${activeLimit} books.`);
  }
  if (member && settings.blockBorrowingAtFineAmount > 0 && member.unpaidFineAmount >= settings.blockBorrowingAtFineAmount) {
    fail(
      `Borrower has KSh ${member.unpaidFineAmount.toLocaleString('en-US')} in unpaid fines (limit KSh ${settings.blockBorrowingAtFineAmount.toLocaleString('en-US')}).`
    );
  }

  const readyHold = reservations.find(
    (r) => r.book_id === payload.bookId && r.status === 'READY' && r.member_id !== payload.borrowerId
  );
  const availableCopies = copies.filter((c) => c.book_id === payload.bookId && c.status === 'AVAILABLE');
  const targetCopy = payload.copyId
    ? copies.find(
        (c) =>
          c.id === payload.copyId &&
          c.book_id === payload.bookId &&
          (c.status === 'AVAILABLE' ||
            (c.status === 'RESERVED' &&
              reservations.some(
                (r) => r.copy_id === c.id && r.member_id === payload.borrowerId && r.status === 'READY'
              )))
      )
    : availableCopies[0];

  if (!targetCopy) {
    if (readyHold) {
      fail('All shelf copies are currently held for another member with an active reservation.');
    }
    fail('No available copy found for this title.');
  }

  const activeLoanOnCopy = loans.find(
    (l) => l.copy_id === targetCopy.id && (l.status === 'ISSUED' || l.status === 'OVERDUE') && !l.returned_date
  );
  if (activeLoanOnCopy) {
    fail(`Copy ${targetCopy.accession_number} is already checked out.`);
  }

  const { borrowers } = await listLibraryBorrowers({
    schoolId: options.schoolId,
    type: payload.borrowerType,
    limit: 200,
  });
  const borrower = borrowers.find((b) => b.id === payload.borrowerId);
  if (!borrower) fail('Selected borrower was not found.');

  const { data: insertedLoan, error: insertError } = await localData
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
      renewal_count: 0,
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

  const { error: copyError } = await localData
    .from('library_copies')
    .update({ status: 'ISSUED' })
    .eq('id', targetCopy.id);
  if (copyError) fail(copyError.message);

  // Fulfill any matching reservation held by this borrower
  const matchingRes = reservations.find(
    (r) =>
      r.book_id === book.id &&
      r.member_id === borrower.id &&
      (r.status === 'READY' || r.status === 'WAITING')
  );
  if (matchingRes) {
    await localData
      .from('library_reservations')
      .update({ status: 'FULFILLED', copy_id: targetCopy.id, updated_at: new Date().toISOString() })
      .eq('id', matchingRes.id);
  }

  return hydrateLoan(
    insertedLoan as RawLoanRow,
    new Map([[book.id, book]]),
    new Map([[targetCopy.id, targetCopy]]),
    settings
  );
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
  const { loans, reservations } = await loadTenantCatalogPrimitives(options.schoolId);
  const loan = loans.find((l) => l.id === loanId);
  if (!loan) fail('Loan record not found.');

  const isLost = payload.condition === 'LOST';
  const nextLoanStatus: LibraryLoanStatus = isLost ? 'LOST' : 'RETURNED';
  const waitingReservation =
    payload.condition === 'GOOD'
      ? reservations.find((r) => r.book_id === loan.book_id && r.status === 'WAITING')
      : undefined;

  const nextCopyStatus: LibraryCopyStatus =
    payload.condition === 'LOST'
      ? 'LOST'
      : payload.condition === 'DAMAGED'
        ? 'DAMAGED'
        : waitingReservation
          ? 'RESERVED'
          : 'AVAILABLE';

  const fineAmount = Math.max(0, Number(payload.fineAmountOverride || 0));
  const finePaid = fineAmount === 0 ? true : payload.finePaid;

  const { error: loanErr } = await localData
    .from('library_loans')
    .update({
      returned_date: getTodayIso(),
      status: nextLoanStatus,
      return_condition: payload.condition,
      fine_amount: fineAmount,
      fine_paid: finePaid,
      notes: payload.notes ?? loan.notes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', loanId);
  if (loanErr) fail(loanErr.message);

  const { error: copyErr } = await localData
    .from('library_copies')
    .update({
      status: nextCopyStatus,
      condition_note:
        payload.condition === 'DAMAGED'
          ? 'Returned damaged'
          : payload.condition === 'LOST'
            ? 'Reported lost'
            : waitingReservation
              ? `Reserved for ${waitingReservation.member_name}`
              : 'Good',
    })
    .eq('id', loan.copy_id);
  if (copyErr) fail(copyErr.message);

  if (waitingReservation) {
    await localData
      .from('library_reservations')
      .update({
        status: 'READY',
        ready_at: new Date().toISOString(),
        hold_expires_at: addDaysIso(getTodayIso(), 3),
        copy_id: loan.copy_id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', waitingReservation.id);
  }

  if (fineAmount > 0) {
    const fineType: LibraryFineType =
      payload.condition === 'LOST' ? 'LOST' : payload.condition === 'DAMAGED' ? 'DAMAGED' : 'OVERDUE';
    try {
      const { data: insertedFine } = await localData
        .from('library_fines')
        .insert({
          tenant_id: options.schoolId,
          member_id: loan.borrower_id,
          member_name: loan.borrower_name,
          member_identifier: loan.borrower_identifier,
          loan_id: loan.id,
          type: fineType,
          amount: fineAmount,
          accrued_days: computeDaysOverdue(loan.due_date, getTodayIso()),
          status: finePaid ? 'PAID' : 'PENDING',
          waived_by: null,
          waiver_reason: null,
          fee_invoice_line_id: null,
        })
        .select('id')
        .maybeSingle();

      if (!finePaid && insertedFine && (insertedFine as { id?: string }).id && loan.borrower_type === 'STUDENT') {
        try {
          const settings = await getLibrarySettings(options.schoolId);
          if (settings.postFinesToFees) {
            await postLibraryFineToFees(String((insertedFine as { id: string }).id), {
              schoolId: options.schoolId,
            });
          }
        } catch {
          // Leave fine PENDING for manual posting if Fees invoice creation cannot run yet.
        }
      }
    } catch {
      // Ignore if fine ledger table is not provisioned.
    }
  }
}

export async function renewLibraryLoan(
  loanId: string,
  payload: { dueDate: string },
  options?: { schoolId?: string }
): Promise<void> {
  if (options?.schoolId) {
    const [{ loans, reservations }, settings] = await Promise.all([
      loadTenantCatalogPrimitives(options.schoolId),
      getLibrarySettings(options.schoolId),
    ]);
    const loan = loans.find((l) => l.id === loanId);
    if (loan) {
      const renewalsUsed = Number(loan.renewal_count ?? 0);
      if (renewalsUsed >= settings.maxRenewals) {
        fail(`Maximum renewal limit (${settings.maxRenewals}) reached for this loan.`);
      }
      const waiting = reservations.find(
        (r) => r.book_id === loan.book_id && (r.status === 'WAITING' || r.status === 'READY') && r.member_id !== loan.borrower_id
      );
      if (waiting) {
        fail('Cannot renew: another member has an active reservation on this title.');
      }
      const { error } = await localData
        .from('library_loans')
        .update({
          due_date: payload.dueDate,
          renewal_count: renewalsUsed + 1,
          status: 'ISSUED',
          updated_at: new Date().toISOString(),
        })
        .eq('id', loanId);
      if (error) fail(error.message);
      return;
    }
  }

  const { error } = await localData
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
  const nowIso = new Date().toISOString();
  const { error } = await localData
    .from('library_loans')
    .update({ fine_paid: finePaid, updated_at: nowIso })
    .eq('id', loanId);
  if (error) fail(error.message);

  if (finePaid) {
    try {
      const { data: matchingFines } = await localData
        .from('library_fines')
        .select('id, status')
        .eq('loan_id', loanId);
      const openIds = ((matchingFines ?? []) as Array<{ id: string; status: string }>)
        .filter((f) => f.status === 'PENDING' || f.status === 'INVOICED')
        .map((f) => f.id);
      if (openIds.length > 0) {
        await localData
          .from('library_fines')
          .update({ status: 'PAID', updated_at: nowIso })
          .in('id', openIds);
      }
    } catch {
      // Ignore if library_fines is unavailable.
    }
  }
}

export async function listLibraryReservations(params: {
  schoolId: string;
  status?: 'all' | LibraryReservationStatus;
}): Promise<{ reservations: LibraryReservation[] }> {
  const { schoolId, status = 'all' } = params;
  const { reservations, books, copies } = await loadTenantCatalogPrimitives(schoolId);
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));

  const items: LibraryReservation[] = reservations
    .filter((r) => status === 'all' || r.status === status)
    .map((r) => {
      const book = bookMap.get(r.book_id);
      const copy = r.copy_id ? copyMap.get(r.copy_id) : undefined;
      return {
        id: r.id,
        tenant_id: r.tenant_id,
        bookId: r.book_id,
        bookTitle: book?.title ?? 'Unknown title',
        bookAuthor: book?.author ?? 'Unknown author',
        memberId: r.member_id,
        memberName: r.member_name,
        memberIdentifier: r.member_identifier,
        memberType: r.member_type,
        requestedAt: r.requested_at,
        status: r.status,
        readyAt: r.ready_at,
        holdExpiresAt: r.hold_expires_at,
        copyId: r.copy_id,
        accessionNumber: copy?.accession_number ?? null,
        notes: r.notes,
      };
    })
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));

  return { reservations: items };
}

export async function createLibraryReservation(
  payload: {
    bookId: string;
    memberId: string;
    memberName: string;
    memberIdentifier: string;
    memberType: LibraryBorrowerType;
    notes?: string;
  },
  options: { schoolId: string }
): Promise<LibraryReservation> {
  const { books } = await loadTenantCatalogPrimitives(options.schoolId);
  const book = books.find((b) => b.id === payload.bookId);
  if (!book) fail('Book not found.');

  const { data, error } = await localData
    .from('library_reservations')
    .insert({
      tenant_id: options.schoolId,
      book_id: payload.bookId,
      member_id: payload.memberId,
      member_name: payload.memberName,
      member_identifier: payload.memberIdentifier,
      member_type: payload.memberType,
      requested_at: getTodayIso(),
      status: 'WAITING',
      ready_at: null,
      hold_expires_at: null,
      copy_id: null,
      notes: payload.notes?.trim() || null,
    })
    .select()
    .single();
  if (error) fail(error.message);
  const row = data as RawReservationRow;
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    bookId: row.book_id,
    bookTitle: book.title,
    bookAuthor: book.author,
    memberId: row.member_id,
    memberName: row.member_name,
    memberIdentifier: row.member_identifier,
    memberType: row.member_type,
    requestedAt: row.requested_at,
    status: row.status,
    readyAt: row.ready_at,
    holdExpiresAt: row.hold_expires_at,
    copyId: row.copy_id,
    notes: row.notes,
  };
}

export async function updateLibraryReservationStatus(
  reservationId: string,
  status: LibraryReservationStatus,
  options: { schoolId: string; copyId?: string | null }
): Promise<void> {
  const patch: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (status === 'READY') {
    patch.ready_at = new Date().toISOString();
    patch.hold_expires_at = addDaysIso(getTodayIso(), 3);
    if (options.copyId) {
      patch.copy_id = options.copyId;
      await localData.from('library_copies').update({ status: 'RESERVED' }).eq('id', options.copyId);
    }
  }
  const { error } = await localData.from('library_reservations').update(patch).eq('id', reservationId);
  if (error) fail(error.message);
}

interface RawStudentFeeTarget {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  admission_number?: string | null;
}

interface RawFineInvoiceRow {
  id: string;
  tenant_id: string;
  branch_id: string;
  student_id: string;
  invoice_number: string;
  currency: string;
  total_amount: number | string;
  paid_amount: number | string;
  status: Invoice['status'];
  due_date: string;
  created_at: string;
}

function mapRawFineRow(
  fine: RawFineRow,
  extra?: {
    invoiceNumber?: string | null;
    invoiceStatus?: Invoice['status'] | null;
    studentId?: string | null;
  }
): LibraryFine {
  return {
    id: fine.id,
    tenant_id: fine.tenant_id,
    memberId: fine.member_id,
    memberName: fine.member_name,
    memberIdentifier: fine.member_identifier,
    loanId: fine.loan_id,
    type: fine.type,
    amount: Number(fine.amount ?? 0),
    accruedDays: Number(fine.accrued_days ?? 0),
    status: fine.status,
    waivedBy: fine.waived_by,
    waiverReason: fine.waiver_reason,
    feeInvoiceLineId: fine.fee_invoice_line_id,
    feeInvoiceNumber: extra?.invoiceNumber ?? null,
    feeInvoiceStatus: extra?.invoiceStatus ?? null,
    studentId: extra?.studentId ?? null,
    createdAt: fine.created_at,
  };
}

export async function postLibraryFineToFees(
  fineId: string,
  options: { schoolId: string }
): Promise<{ fine: LibraryFine; invoice: Invoice; mode: 'ADDED' | 'CREATED' }> {
  if (!options.schoolId) fail('School workspace is required to post fines to Fees.');
  const { data, error } = await localData.rpc('post_library_fine_to_student_invoice', {
    p_fine_id: fineId,
  });
  if (error) fail(error.message);

  const payload = data as {
    fine?: RawFineRow | null;
    invoice?: RawFineInvoiceRow | null;
    mode?: 'ADDED' | 'CREATED';
  } | null;

  if (!payload?.fine || !payload.invoice) {
    fail('Unable to post library fine to student invoice.');
  }

  const invRow = payload.invoice;
  const invoice: Invoice = {
    ...invRow,
    total_amount: Number(invRow.total_amount),
    paid_amount: Number(invRow.paid_amount),
  };

  return {
    fine: mapRawFineRow(payload.fine, {
      invoiceNumber: invoice.invoice_number,
      invoiceStatus: invoice.status,
      studentId: invoice.student_id,
    }),
    invoice,
    mode: payload.mode === 'CREATED' ? 'CREATED' : 'ADDED',
  };
}

export async function listLibraryFines(params: {
  schoolId: string;
  status?: 'all' | LibraryFineStatus;
}): Promise<{ fines: LibraryFine[] }> {
  const { schoolId, status = 'all' } = params;
  const [{ fines, loans, books, copies, members }, invoiceRows, studentRows] = await Promise.all([
    loadTenantCatalogPrimitives(schoolId),
    safeSelect<Pick<RawFineInvoiceRow, 'id' | 'invoice_number' | 'student_id' | 'status'>>(
      localData
        .from('invoices')
        .select('id, invoice_number, student_id, status')
        .eq('tenant_id', schoolId)
        .limit(2000)
    ),
    safeSelect<Pick<RawStudentFeeTarget, 'id' | 'admission_number'>>(
      localData
        .from('students')
        .select('id, admission_number')
        .eq('tenant_id', schoolId)
        .limit(2000)
    ),
  ]);
  const loanMap = new Map(loans.map((l) => [l.id, l]));
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const invoiceMap = new Map(invoiceRows.map((inv) => [inv.id, inv]));
  const studentById = new Map(studentRows.map((s) => [s.id, s]));
  const studentByAdm = new Map(
    studentRows
      .filter((s) => Boolean(s.admission_number))
      .map((s) => [String(s.admission_number), s])
  );

  const items: LibraryFine[] = fines
    .filter((f) => status === 'all' || f.status === status)
    .map((f) => {
      const loan = f.loan_id ? loanMap.get(f.loan_id) : undefined;
      const book = loan ? bookMap.get(loan.book_id) : undefined;
      const copy = loan ? copyMap.get(loan.copy_id) : undefined;
      const member = memberMap.get(f.member_id);
      const linkedInvoice = f.fee_invoice_line_id ? invoiceMap.get(f.fee_invoice_line_id) : undefined;
      const resolvedStudentId =
        linkedInvoice?.student_id ??
        studentById.get(f.member_id)?.id ??
        member?.student_id ??
        (loan?.borrower_type === 'STUDENT' ? loan.borrower_id : undefined) ??
        studentByAdm.get(f.member_identifier)?.id ??
        null;
      return {
        id: f.id,
        tenant_id: f.tenant_id,
        memberId: f.member_id,
        memberName: f.member_name,
        memberIdentifier: f.member_identifier,
        loanId: f.loan_id,
        bookTitle: book?.title ?? null,
        accessionNumber: copy?.accession_number ?? null,
        type: f.type,
        amount: Number(f.amount ?? 0),
        accruedDays: Number(f.accrued_days ?? 0),
        status: f.status,
        waivedBy: f.waived_by,
        waiverReason: f.waiver_reason,
        feeInvoiceLineId: f.fee_invoice_line_id,
        feeInvoiceNumber: linkedInvoice?.invoice_number ?? null,
        feeInvoiceStatus: linkedInvoice?.status ?? null,
        studentId: resolvedStudentId,
        createdAt: f.created_at,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { fines: items };
}

export async function fetchLibraryFinesForInvoice(invoiceId: string): Promise<LibraryFine[]> {
  if (!invoiceId) return [];
  const fines = await safeSelect<RawFineRow>(
    localData
      .from('library_fines')
      .select('*')
      .eq('fee_invoice_line_id', invoiceId)
      .limit(100)
  );
  if (fines.length === 0) return [];

  const loanIds = Array.from(new Set(fines.map((f) => f.loan_id).filter(Boolean) as string[]));
  const loans =
    loanIds.length > 0
      ? await safeSelect<Pick<RawLoanRow, 'id' | 'book_id' | 'copy_id'>>(
          localData.from('library_loans').select('id, book_id, copy_id').in('id', loanIds)
        )
      : [];
  const bookIds = Array.from(new Set(loans.map((l) => l.book_id).filter(Boolean)));
  const copyIds = Array.from(new Set(loans.map((l) => l.copy_id).filter(Boolean)));

  const [books, copies] = await Promise.all([
    bookIds.length > 0
      ? safeSelect<Pick<RawBookRow, 'id' | 'title'>>(
          localData.from('library_books').select('id, title').in('id', bookIds)
        )
      : Promise.resolve([]),
    copyIds.length > 0
      ? safeSelect<Pick<RawCopyRow, 'id' | 'accession_number'>>(
          localData.from('library_copies').select('id, accession_number').in('id', copyIds)
        )
      : Promise.resolve([]),
  ]);

  const loanMap = new Map(loans.map((l) => [l.id, l]));
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));

  return fines
    .map((f) => {
      const loan = f.loan_id ? loanMap.get(f.loan_id) : undefined;
      const book = loan ? bookMap.get(loan.book_id) : undefined;
      const copy = loan ? copyMap.get(loan.copy_id) : undefined;
      return {
        id: f.id,
        tenant_id: f.tenant_id,
        memberId: f.member_id,
        memberName: f.member_name,
        memberIdentifier: f.member_identifier,
        loanId: f.loan_id,
        bookTitle: book?.title ?? null,
        accessionNumber: copy?.accession_number ?? null,
        type: f.type,
        amount: Number(f.amount ?? 0),
        accruedDays: Number(f.accrued_days ?? 0),
        status: f.status,
        waivedBy: f.waived_by,
        waiverReason: f.waiver_reason,
        feeInvoiceLineId: f.fee_invoice_line_id,
        feeInvoiceNumber: null,
        feeInvoiceStatus: null,
        studentId: null,
        createdAt: f.created_at,
      };
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function waiveLibraryFine(
  fineId: string,
  payload: { reason: string; waivedBy: string }
): Promise<void> {
  if (!payload.reason.trim()) fail('A waiver reason is required.');

  const { error } = await localData.rpc('waive_library_fine', {
    p_fine_id: fineId,
    p_reason: payload.reason.trim(),
    p_waived_by: payload.waivedBy,
  });
  if (error) fail(error.message);
}

export async function updateLibraryFineStatus(
  fineId: string,
  status: LibraryFineStatus,
  extra?: { feeInvoiceLineId?: string | null; loanId?: string | null }
): Promise<void> {
  const { error } = await localData
    .from('library_fines')
    .update({
      status,
      ...(extra?.feeInvoiceLineId !== undefined ? { fee_invoice_line_id: extra.feeInvoiceLineId } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', fineId);
  if (error) fail(error.message);

  if (status === 'PAID' && extra?.loanId) {
    await markLibraryFinePaid(extra.loanId, true);
  }
}

export async function listLibraryStocktakes(params: {
  schoolId: string;
  branchId?: string;
}): Promise<{ stocktakes: LibraryStocktake[] }> {
  const { schoolId, branchId = 'all' } = params;
  const [{ books, copies, shelfLocations }, stocktakeRows, lineRows] = await Promise.all([
    loadTenantCatalogPrimitives(schoolId),
    safeSelect<RawStocktakeRow>(
      localData.from('library_stocktakes').select('*').eq('tenant_id', schoolId).limit(200)
    ),
    safeSelect<RawStocktakeLineRow>(localData.from('library_stocktake_lines').select('*').limit(5000)),
  ]);

  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));
  const shelfMap = new Map(shelfLocations.map((s) => [s.id, s.name]));

  const stocktakes: LibraryStocktake[] = stocktakeRows
    .filter((st) => branchId === 'all' || !st.branch_id || st.branch_id === branchId)
    .map((st) => {
      const lines: LibraryStocktakeLine[] = lineRows
        .filter((l) => l.stocktake_id === st.id)
        .map((l) => {
          const copy = copyMap.get(l.copy_id);
          const book = copy ? bookMap.get(copy.book_id) : undefined;
          return {
            id: l.id,
            stocktakeId: l.stocktake_id,
            copyId: l.copy_id,
            bookId: copy?.book_id ?? '',
            bookTitle: book?.title ?? 'Unknown title',
            accessionNumber: copy?.accession_number ?? '—',
            shelfLocation: book?.shelf_location ?? null,
            expectedStatus: l.expected_status,
            foundStatus: l.found_status,
            notes: l.notes,
          };
        })
        .sort((a, b) => a.accessionNumber.localeCompare(b.accessionNumber));

      return {
        id: st.id,
        tenant_id: st.tenant_id,
        branch_id: st.branch_id,
        title: st.title,
        date: st.date,
        status: st.status,
        shelfLocationId: st.shelf_location_id,
        shelfLocationName: st.shelf_location_id ? (shelfMap.get(st.shelf_location_id) ?? null) : null,
        countedBy: st.counted_by,
        approvedBy: st.approved_by,
        lines,
        createdAt: st.created_at,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  return { stocktakes };
}

export async function createLibraryStocktake(
  payload: {
    title: string;
    shelfLocationId?: string | null;
    branchId?: string | null;
    countedBy?: string | null;
  },
  options: { schoolId: string }
): Promise<LibraryStocktake> {
  const { copies, books } = await loadTenantCatalogPrimitives(options.schoolId);
  const matchingCopies = copies.filter((c) => {
    if (c.status === 'WITHDRAWN') return false;
    if (payload.shelfLocationId) {
      const book = books.find((b) => b.id === c.book_id);
      return c.shelf_location_id === payload.shelfLocationId || book?.shelf_location_id === payload.shelfLocationId;
    }
    return true;
  });

  const { data: stRow, error } = await localData
    .from('library_stocktakes')
    .insert({
      tenant_id: options.schoolId,
      branch_id: payload.branchId || null,
      title: payload.title.trim(),
      date: getTodayIso(),
      status: 'OPEN',
      shelf_location_id: payload.shelfLocationId || null,
      counted_by: payload.countedBy || null,
      approved_by: null,
    })
    .select()
    .single();
  if (error) fail(error.message);

  const created = stRow as RawStocktakeRow;
  if (matchingCopies.length > 0) {
    await localData.from('library_stocktake_lines').insert(
      matchingCopies.map((c) => ({
        stocktake_id: created.id,
        copy_id: c.id,
        expected_status: c.status,
        found_status: 'PENDING',
        notes: null,
      }))
    );
  }

  const { stocktakes } = await listLibraryStocktakes({ schoolId: options.schoolId });
  const match = stocktakes.find((s) => s.id === created.id);
  if (!match) fail('Unable to load created stocktake.');
  return match;
}

export async function updateLibraryStocktakeLine(
  lineId: string,
  patch: { foundStatus: LibraryStocktakeFoundStatus; notes?: string }
): Promise<void> {
  const { error } = await localData
    .from('library_stocktake_lines')
    .update({
      found_status: patch.foundStatus,
      ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    })
    .eq('id', lineId);
  if (error) fail(error.message);
}

export async function approveAndPostStocktake(
  stocktakeId: string,
  options: { schoolId: string; approvedBy: string; missingTargetStatus: 'LOST' | 'WITHDRAWN' }
): Promise<{ missingPosted: number }> {
  const { stocktakes } = await listLibraryStocktakes({ schoolId: options.schoolId });
  const st = stocktakes.find((s) => s.id === stocktakeId);
  if (!st) fail('Stocktake session not found.');

  let missingPosted = 0;
  for (const line of st.lines) {
    if (line.foundStatus === 'MISSING') {
      await updateLibraryCopy(line.copyId, {
        status: options.missingTargetStatus,
        conditionNote: `Written off in stocktake: ${st.title}`,
      });
      missingPosted += 1;
    }
  }

  const { error } = await localData
    .from('library_stocktakes')
    .update({
      status: 'POSTED',
      approved_by: options.approvedBy,
      updated_at: new Date().toISOString(),
    })
    .eq('id', stocktakeId);
  if (error) fail(error.message);

  return { missingPosted };
}

export async function listLibraryClassSets(params: {
  schoolId: string;
  branchId?: string;
}): Promise<{ classSets: LibraryClassSet[] }> {
  const { schoolId, branchId = 'all' } = params;
  const [{ books }, rows] = await Promise.all([
    loadTenantCatalogPrimitives(schoolId),
    safeSelect<RawClassSetRow>(
      localData.from('library_class_sets').select('*').eq('tenant_id', schoolId).limit(500)
    ),
  ]);
  const bookMap = new Map(books.map((b) => [b.id, b]));

  const classSets: LibraryClassSet[] = rows
    .filter((r) => branchId === 'all' || !r.branch_id || r.branch_id === branchId)
    .map((r) => ({
      id: r.id,
      tenant_id: r.tenant_id,
      branch_id: r.branch_id,
      bookId: r.book_id,
      bookTitle: bookMap.get(r.book_id)?.title ?? 'Unknown textbook',
      gradeLevelId: r.grade_level_id,
      gradeLevelName: r.grade_level_name,
      classroomId: r.classroom_id,
      classroomName: r.classroom_name,
      termId: r.term_id,
      termName: r.term_name,
      issuedToStaffId: r.issued_to_staff_id,
      issuedToStaffName: r.issued_to_staff_name,
      quantityIssued: Number(r.quantity_issued),
      quantityReturned: Number(r.quantity_returned ?? 0),
      quantityLost: Number(r.quantity_lost ?? 0),
      issuedAt: r.issued_at,
      returnedAt: r.returned_at,
      status: r.status,
      notes: r.notes,
    }))
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

  return { classSets };
}

export async function issueLibraryClassSet(
  payload: {
    bookId: string;
    branchId?: string | null;
    gradeLevelId?: string | null;
    gradeLevelName: string;
    classroomId?: string | null;
    classroomName?: string | null;
    termId?: string | null;
    termName: string;
    issuedToStaffId: string;
    issuedToStaffName: string;
    quantityIssued: number;
    notes?: string;
  },
  options: { schoolId: string }
): Promise<void> {
  const { error } = await localData.from('library_class_sets').insert({
    tenant_id: options.schoolId,
    branch_id: payload.branchId || null,
    book_id: payload.bookId,
    grade_level_id: payload.gradeLevelId || null,
    grade_level_name: payload.gradeLevelName.trim(),
    classroom_id: payload.classroomId || null,
    classroom_name: payload.classroomName?.trim() || null,
    term_id: payload.termId || null,
    term_name: payload.termName.trim(),
    issued_to_staff_id: payload.issuedToStaffId,
    issued_to_staff_name: payload.issuedToStaffName.trim(),
    quantity_issued: Math.max(1, payload.quantityIssued),
    quantity_returned: 0,
    quantity_lost: 0,
    issued_at: getTodayIso(),
    returned_at: null,
    status: 'ACTIVE',
    notes: payload.notes?.trim() || null,
  });
  if (error) fail(error.message);
}

export async function reconcileLibraryClassSet(
  classSetId: string,
  payload: { quantityReturned: number; quantityLost: number; notes?: string }
): Promise<void> {
  const { error } = await localData
    .from('library_class_sets')
    .update({
      quantity_returned: Math.max(0, payload.quantityReturned),
      quantity_lost: Math.max(0, payload.quantityLost),
      returned_at: getTodayIso(),
      status: 'RECONCILED',
      ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', classSetId);
  if (error) fail(error.message);
}

export async function getLibraryReportSnapshot(params: {
  schoolId: string;
  branchId?: string;
}): Promise<LibraryReportSnapshot> {
  const { schoolId, branchId = 'all' } = params;
  const [{ categories, books, copies, loans, fines }, settings] = await Promise.all([
    loadTenantCatalogPrimitives(schoolId),
    getLibrarySettings(schoolId),
  ]);

  const scopedBooks = books.filter((b) => branchId === 'all' || !b.branch_id || b.branch_id === branchId);
  const bookIds = new Set(scopedBooks.map((b) => b.id));
  const scopedCopies = copies.filter((c) => bookIds.has(c.book_id));
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const copyMap = new Map(copies.map((c) => [c.id, c]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const hydratedLoans = loans
    .filter((l) => bookIds.has(l.book_id))
    .map((l) => hydrateLoan(l, bookMap, copyMap, settings));

  const overdueLoans = hydratedLoans.filter((l) => l.status === 'OVERDUE');

  const categoryStats = new Map<string, { name: string; titles: number; copies: number }>();
  const copiesPerBook = new Map<string, number>();
  for (const c of scopedCopies) {
    copiesPerBook.set(c.book_id, (copiesPerBook.get(c.book_id) ?? 0) + 1);
  }
  for (const b of scopedBooks) {
    const name = (b.category_id && catMap.get(b.category_id)) || 'Uncategorized';
    const current = categoryStats.get(name) ?? { name, titles: 0, copies: 0 };
    current.titles += 1;
    current.copies += copiesPerBook.get(b.id) ?? 0;
    categoryStats.set(name, current);
  }

  const sourceStats = new Map<string, number>();
  for (const c of scopedCopies) {
    const src = c.source ?? 'PURCHASE';
    sourceStats.set(src, (sourceStats.get(src) ?? 0) + 1);
  }

  const loanCountByBook = new Map<string, number>();
  for (const l of hydratedLoans) {
    loanCountByBook.set(l.bookId, (loanCountByBook.get(l.bookId) ?? 0) + 1);
  }
  const popularTitles = scopedBooks
    .map((b) => ({
      bookId: b.id,
      title: b.title,
      author: b.author,
      loanCount: loanCountByBook.get(b.id) ?? 0,
      totalCopies: copiesPerBook.get(b.id) ?? 0,
    }))
    .sort((a, b) => b.loanCount - a.loanCount || a.title.localeCompare(b.title))
    .slice(0, 10);

  const types: LibraryBorrowerType[] = ['STUDENT', 'TEACHER', 'STAFF'];
  const borrowingByType = types.map((t) => {
    const matched = hydratedLoans.filter((l) => l.borrowerType === t);
    return {
      type: t,
      active: matched.filter((l) => l.status === 'ISSUED' || l.status === 'OVERDUE').length,
      total: matched.length,
    };
  });

  const lostAndDamagedCopies = scopedCopies
    .filter((c) => c.status === 'LOST' || c.status === 'DAMAGED' || c.status === 'WITHDRAWN' || c.status === 'IN_REPAIR')
    .map((c) => ({
      copyId: c.id,
      accessionNumber: c.accession_number,
      bookTitle: bookMap.get(c.book_id)?.title ?? 'Unknown title',
      status: c.status,
      conditionNote: c.condition_note,
    }));

  const collected = fines.filter((f) => f.status === 'PAID').reduce((s, f) => s + Number(f.amount ?? 0), 0);
  const waived = fines.filter((f) => f.status === 'WAIVED').reduce((s, f) => s + Number(f.amount ?? 0), 0);
  const pending = fines
    .filter((f) => f.status === 'PENDING' || f.status === 'INVOICED')
    .reduce((s, f) => s + Number(f.amount ?? 0), 0);

  return {
    collectionSize: {
      totalTitles: scopedBooks.filter((b) => b.is_active !== false).length,
      totalCopies: scopedCopies.length,
      availableCopies: scopedCopies.filter((c) => c.status === 'AVAILABLE').length,
      issuedCopies: scopedCopies.filter((c) => c.status === 'ISSUED').length,
      lostOrDamagedCopies: lostAndDamagedCopies.length,
      byCategory: Array.from(categoryStats.values()).sort((a, b) => b.copies - a.copies),
      bySource: Array.from(sourceStats.entries()).map(([source, count]) => ({ source, copies: count })),
    },
    overdueLoans,
    popularTitles,
    borrowingByType,
    lostAndDamagedCopies,
    finesSummary: {
      totalAssessed: collected + waived + pending,
      collected,
      waived,
      pending,
    },
  };
}
