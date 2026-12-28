import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Sidebar } from '@/layout/Sidebar';
import {
  fetchInvoices,
  fetchJournalEntries,
  fetchJournalLines,
  recordPayment,
} from '@/lib/api';
import {
  createLibraryBook,
  createLibraryReservation,
  getLibrarySettings,
  issueLibraryLoan,
  listLibraryFines,
  listLibraryLoans,
  listLibraryReservations,
  postLibraryFineToFees,
  renewLibraryLoan,
  returnLibraryLoan,
  setLibraryEnabled,
  updateLibrarySettings,
  waiveLibraryFine,
} from '@/lib/libraryApi';
import { localData } from '@/lib/local-data';

const mocks = vi.hoisted(() => ({
  workspace: {
    tenant: {
      id: '10000001-0000-4000-8000-000000000001',
      name: 'Demo Academy',
      settings: { libraryEnabled: false },
    },
    currentBranchId: 'all',
    isAdmin: true,
    isPlatformAdmin: false,
    can: vi.fn(() => true),
    canAction: vi.fn(() => true),
    canManageTenantModule: vi.fn(() => true),
    branchName: vi.fn(() => 'All campuses'),
    refresh: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: { first_name: 'Library', last_name: 'Admin', email: 'librarian@demo.school' },
  }),
}));

vi.mock('@/stores/useUiStore', () => ({
  useUiStore: () => ({
    sidebarCollapsed: false,
    mobileNavOpen: false,
    setMobileNavOpen: vi.fn(),
  }),
}));

import LibraryReservationsFinesPage from './LibraryReservationsFinesPage';
import LibrarySetupPage from './LibrarySetupPage';

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

const TENANT_ID = '10000001-0000-4000-8000-000000000001';
const STUDENT_3_ID = '70000001-0000-4000-8000-000000000003';

describe('Library setup & sub-navigation UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspace.isAdmin = true;
    mocks.workspace.isPlatformAdmin = false;
    mocks.workspace.canAction.mockReturnValue(true);
    mocks.workspace.canManageTenantModule.mockReturnValue(true);
    mocks.workspace.tenant.settings = { libraryEnabled: false };
  });

  it('renders LibrarySetupPage lending policy without workspace link cards or enablement switch', async () => {
    renderWithQuery(<LibrarySetupPage />);

    expect(await screen.findByText('Lending & fine policy')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Set up library' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Library workspace pages' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Library pages' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Enable Library for this school' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save library policy' })).toBeInTheDocument();
  });

  it('permanently mounts split library pages in Sidebar even when libraryEnabled is false', () => {
    mocks.workspace.tenant.settings = { libraryEnabled: false };

    renderWithQuery(<Sidebar />);

    const expectedSidebarLabels = [
      'Book Catalog',
      'Circulation & Loans',
      'Issue Book',
      'Categories & Shelves',
      'Members & Clearance',
      'Reservations & Fines',
      'Stocktake & Weeding',
      'Class Sets',
      'Library Reports',
      'Library Setup',
    ];
    for (const label of expectedSidebarLabels) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }
  });

  it('blocks LibrarySetupPage editing when user lacks library management permissions', () => {
    mocks.workspace.isAdmin = false;
    mocks.workspace.isPlatformAdmin = false;
    mocks.workspace.canAction.mockReturnValue(false);
    mocks.workspace.canManageTenantModule.mockReturnValue(false);

    renderWithQuery(<LibrarySetupPage />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'You need Library management permission to change school-wide lending policies.'
    );
  });

  it('hides manager-only library links for borrowers in Sidebar while keeping Catalog and Loans', () => {
    mocks.workspace.isAdmin = false;
    mocks.workspace.canAction.mockReturnValue(false);
    mocks.workspace.canManageTenantModule.mockReturnValue(false);
    mocks.workspace.tenant.settings = { libraryEnabled: false };

    renderWithQuery(<Sidebar />);

    expect(screen.getByRole('link', { name: 'Book Catalog' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Circulation & Loans' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Stocktake & Weeding' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Library Setup' })).not.toBeInTheDocument();
  });

  it('renders Reservations and Fines in two separate tabs with table list views', async () => {
    const user = userEvent.setup();
    renderWithQuery(<LibraryReservationsFinesPage />);

    const reservationsTab = await screen.findByRole('tab', { name: /Reservations/i });
    const finesTab = screen.getByRole('tab', { name: /Fines/i });
    expect(reservationsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Hold & reservation queue' })).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();

    await user.click(finesTab);

    expect(finesTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { name: 'Library fines ledger' })).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mark paid/i })).not.toBeInTheDocument();

    const payNowButton = await screen.findByRole('button', { name: /Pay now/i });
    await user.click(payNowButton);

    const payDialog = await screen.findByRole('dialog');
    expect(payDialog).toHaveTextContent('Pay library fine');
    expect(payDialog).toHaveTextContent('Liam Mwangi');
  });
});

describe('libraryApi domain rules', () => {
  it('persists module enablement and lending policy settings', async () => {
    await setLibraryEnabled(TENANT_ID, true);
    const updated = await updateLibrarySettings(TENANT_ID, {
      loanDaysStudent: 21,
      maxLoansStudent: 2,
      maxRenewals: 1,
    });

    expect(updated.isEnabled).toBe(true);
    expect(updated.loanDaysStudent).toBe(21);

    const fetched = await getLibrarySettings(TENANT_ID);
    expect(fetched.isEnabled).toBe(true);
    expect(fetched.maxLoansStudent).toBe(2);
    expect(fetched.maxRenewals).toBe(1);
  });

  it('blocks issuing reference-only titles and enforces renewal & hold-promotion rules', async () => {
    const refBook = await createLibraryBook(
      {
        title: 'Oxford Advanced Atlas',
        author: 'Editorial Board',
        isReferenceOnly: true,
        initialCopies: 1,
        accessionPrefix: 'REF-ATL',
      },
      { schoolId: TENANT_ID }
    );

    await expect(
      issueLibraryLoan(
        {
          bookId: refBook.id,
          borrowerType: 'STUDENT',
          borrowerId: STUDENT_3_ID,
          dueDate: '2026-12-20',
        },
        { schoolId: TENANT_ID }
      )
    ).rejects.toThrow(/reference-only/i);

    const borrowable = await createLibraryBook(
      {
        title: 'Physics Revision Guide',
        author: 'D. Kiprop',
        isReferenceOnly: false,
        initialCopies: 1,
        accessionPrefix: 'PHY',
      },
      { schoolId: TENANT_ID }
    );

    const loan = await issueLibraryLoan(
      {
        bookId: borrowable.id,
        borrowerType: 'STUDENT',
        borrowerId: STUDENT_3_ID,
        dueDate: '2026-12-20',
      },
      { schoolId: TENANT_ID }
    );

    // First renewal succeeds (maxRenewals = 1), second fails
    await renewLibraryLoan(loan.id, { dueDate: '2026-12-27' }, { schoolId: TENANT_ID });
    await expect(
      renewLibraryLoan(loan.id, { dueDate: '2027-01-03' }, { schoolId: TENANT_ID })
    ).rejects.toThrow(/maximum renewal limit/i);

    // Waiting reservation is promoted to READY when returned in good condition
    await createLibraryReservation(
      {
        bookId: borrowable.id,
        memberId: '70000001-0000-4000-8000-000000000001',
        memberName: 'Zuri Kamau',
        memberIdentifier: 'DEMO-2026-001',
        memberType: 'STUDENT',
      },
      { schoolId: TENANT_ID }
    );

    await returnLibraryLoan(
      loan.id,
      { condition: 'GOOD', fineAmountOverride: 0, finePaid: true },
      { schoolId: TENANT_ID }
    );

    const { reservations } = await listLibraryReservations({ schoolId: TENANT_ID, status: 'READY' });
    expect(reservations.some((r) => r.bookId === borrowable.id && r.copyId === loan.copyId)).toBe(true);

    const { items } = await listLibraryLoans({ schoolId: TENANT_ID, status: 'RETURNED' });
    expect(items.some((l) => l.id === loan.id)).toBe(true);
  });

  it('adds a pending fine onto an existing PARTIALLY_PAID student invoice, posts balanced journal lines, and syncs settlement', async () => {
    const user = userEvent.setup();
    const invoicesBefore = await fetchInvoices();
    const student2Id = '70000001-0000-4000-8000-000000000002';
    const studentInvoicesBefore = invoicesBefore.filter((inv) => inv.student_id === student2Id);
    const partialInvoiceBefore = studentInvoicesBefore.find(
      (inv) => inv.status === 'PARTIALLY_PAID'
    );
    expect(partialInvoiceBefore).toBeDefined();
    const initialTotal = Number(partialInvoiceBefore!.total_amount);
    const initialPaid = Number(partialInvoiceBefore!.paid_amount);

    renderWithQuery(<LibraryReservationsFinesPage />);

    const finesTab = await screen.findByRole('tab', { name: /Fines/i });
    await user.click(finesTab);

    const postToFeesBtn = await screen.findByRole('button', { name: /Post to Fees/i });
    await user.click(postToFeesBtn);

    const invoiceLink = await screen.findByRole('link', {
      name: new RegExp(`Invoice ${partialInvoiceBefore!.invoice_number}`, 'i'),
    });
    expect(invoiceLink).toBeInTheDocument();
    expect(invoiceLink).toHaveAttribute(
      'href',
      `/invoices?invoice=${encodeURIComponent(partialInvoiceBefore!.id)}`
    );

    const invoicesAfter = await fetchInvoices();
    const studentInvoicesAfter = invoicesAfter.filter((inv) => inv.student_id === student2Id);
    // Must add onto existing PARTIALLY_PAID invoice rather than creating a second invoice
    expect(studentInvoicesAfter.length).toBe(studentInvoicesBefore.length);

    const updatedInvoice = studentInvoicesAfter.find((inv) => inv.id === partialInvoiceBefore!.id);
    expect(updatedInvoice).toBeDefined();
    expect(updatedInvoice?.status).toBe('PARTIALLY_PAID');
    expect(Number(updatedInvoice?.total_amount)).toBe(initialTotal + 200);
    expect(Number(updatedInvoice?.paid_amount)).toBe(initialPaid);

    const entries = await fetchJournalEntries();
    const fineEntry = entries.find(
      (e) => e.source_type === 'ADJUSTMENT' && e.status === 'POSTED' && e.description.includes(partialInvoiceBefore!.invoice_number)
    );
    expect(fineEntry).toBeDefined();
    const allLines = await fetchJournalLines();
    const entryLines = allLines.filter((l) => l.entry_id === fineEntry!.id);
    expect(entryLines.reduce((sum, l) => sum + Number(l.debit), 0)).toBe(200);
    expect(entryLines.reduce((sum, l) => sum + Number(l.credit), 0)).toBe(200);

    // Paying the remaining invoice balance in Fees settles the linked library fine
    const remainingBalance = Number(updatedInvoice!.total_amount) - Number(updatedInvoice!.paid_amount);
    await recordPayment(
      updatedInvoice!.id,
      remainingBalance,
      'MPESA',
      'LIB-MPESA-01',
      crypto.randomUUID()
    );

    const { fines } = await listLibraryFines({ schoolId: TENANT_ID, status: 'PAID' });
    expect(
      fines.some((f) => f.feeInvoiceLineId === updatedInvoice!.id && f.status === 'PAID')
    ).toBe(true);
  });

  it('automatically adds unpaid student return fines onto an existing ISSUED invoice when postFinesToFees is enabled', async () => {
    await updateLibrarySettings(TENANT_ID, { postFinesToFees: true });

    const book = await createLibraryBook(
      {
        title: 'Chemistry Practical Workbook',
        author: 'R. Njoroge',
        isReferenceOnly: false,
        initialCopies: 1,
        accessionPrefix: 'CHEM-AUTO',
      },
      { schoolId: TENANT_ID }
    );

    const loan = await issueLibraryLoan(
      {
        bookId: book.id,
        borrowerType: 'STUDENT',
        borrowerId: STUDENT_3_ID,
        dueDate: '2026-12-25',
      },
      { schoolId: TENANT_ID }
    );

    const beforeInvoices = (await fetchInvoices()).filter((inv) => inv.student_id === STUDENT_3_ID);
    const issuedBefore = beforeInvoices.find((inv) => inv.status === 'ISSUED');
    expect(issuedBefore).toBeDefined();
    const totalBefore = Number(issuedBefore!.total_amount);

    await returnLibraryLoan(
      loan.id,
      { condition: 'DAMAGED', fineAmountOverride: 350, finePaid: false },
      { schoolId: TENANT_ID }
    );

    const afterInvoices = (await fetchInvoices()).filter((inv) => inv.student_id === STUDENT_3_ID);
    // Adds to existing ISSUED invoice (no new invoice row created)
    expect(afterInvoices.length).toBe(beforeInvoices.length);
    const updatedIssued = afterInvoices.find((inv) => inv.id === issuedBefore!.id);
    expect(updatedIssued).toBeDefined();
    expect(updatedIssued?.status).toBe('ISSUED');
    expect(Number(updatedIssued?.total_amount)).toBe(totalBefore + 350);

    const { fines } = await listLibraryFines({ schoolId: TENANT_ID });
    const createdFine = fines.find((f) => f.loanId === loan.id);
    expect(createdFine?.status).toBe('INVOICED');
    expect(createdFine?.feeInvoiceLineId).toBe(issuedBefore?.id);
    expect(createdFine?.feeInvoiceNumber).toBe(issuedBefore?.invoice_number);

    // Calling postLibraryFineToFees again is idempotent and does not double-add the fine
    const idempotent = await postLibraryFineToFees(createdFine!.id, { schoolId: TENANT_ID });
    expect(idempotent.invoice.id).toBe(issuedBefore?.id);
    expect(Number(idempotent.invoice.total_amount)).toBe(totalBefore + 350);
  });

  it('adds fines to DRAFT and OVERDUE invoices, creates new invoices for PAID and VOID only, and safely waives added fines', async () => {
    const branchId = '20000001-0000-4000-8000-000000000001';

    async function createStudentAndFine(
      adm: string,
      firstName: string,
      amount: number,
      existingInv?: { status: 'DRAFT' | 'OVERDUE' | 'PAID' | 'VOID'; total: number; paid: number }
    ) {
      const studentId = crypto.randomUUID();
      await localData.from('students').insert({
        id: studentId,
        tenant_id: TENANT_ID,
        branch_id: branchId,
        admission_number: adm,
        first_name: firstName,
        last_name: 'Tester',
        status: 'ACTIVE',
      });

      let seededInvId: string | null = null;
      if (existingInv) {
        seededInvId = crypto.randomUUID();
        const { data: invNo } = await localData.rpc('next_invoice_number');
        await localData.from('invoices').insert({
          id: seededInvId,
          tenant_id: TENANT_ID,
          branch_id: branchId,
          student_id: studentId,
          invoice_number: String(invNo),
          currency: 'KES',
          total_amount: existingInv.total,
          paid_amount: existingInv.paid,
          status: existingInv.status,
          due_date: '2026-10-01',
        });
      }

      const { data: fineRow, error: fineErr } = await localData
        .from('library_fines')
        .insert({
          tenant_id: TENANT_ID,
          member_id: studentId,
          member_name: `${firstName} Tester`,
          member_identifier: adm,
          loan_id: null,
          type: 'OVERDUE',
          amount,
          accrued_days: 5,
          status: 'PENDING',
        })
        .select('id')
        .single();
      if (fineErr) throw new Error(fineErr.message);

      return { studentId, seededInvId, fineId: (fineRow as { id: string }).id };
    }

    // 1. DRAFT existing invoice -> adds amount onto draft invoice
    const draftCase = await createStudentAndFine('ADM-DRAFT-1', 'Draft', 150, {
      status: 'DRAFT',
      total: 5000,
      paid: 0,
    });
    const draftResult = await postLibraryFineToFees(draftCase.fineId, { schoolId: TENANT_ID });
    expect(draftResult.mode).toBe('ADDED');
    expect(draftResult.invoice.id).toBe(draftCase.seededInvId);
    expect(draftResult.invoice.status).toBe('DRAFT');
    expect(draftResult.invoice.total_amount).toBe(5150);
    expect((await fetchInvoices()).filter((i) => i.student_id === draftCase.studentId)).toHaveLength(1);

    // 2. OVERDUE existing invoice -> adds amount onto overdue invoice & posts balanced journal; waiving subtracts back without voiding tuition
    const overdueCase = await createStudentAndFine('ADM-OVERDUE-1', 'Overdue', 250, {
      status: 'OVERDUE',
      total: 10000,
      paid: 2000,
    });
    const overdueResult = await postLibraryFineToFees(overdueCase.fineId, { schoolId: TENANT_ID });
    expect(overdueResult.mode).toBe('ADDED');
    expect(overdueResult.invoice.id).toBe(overdueCase.seededInvId);
    expect(overdueResult.invoice.status).toBe('OVERDUE');
    expect(overdueResult.invoice.total_amount).toBe(10250);
    expect((await fetchInvoices()).filter((i) => i.student_id === overdueCase.studentId)).toHaveLength(1);

    const adjEntries = (await fetchJournalEntries()).filter(
      (e) => e.source_type === 'ADJUSTMENT' && e.source_id === overdueCase.fineId && e.status === 'POSTED'
    );
    expect(adjEntries).toHaveLength(1);

    await waiveLibraryFine(overdueCase.fineId, {
      reason: 'Book found in locker',
      waivedBy: 'Library Admin',
    });
    const overdueAfterWaive = (await fetchInvoices()).find((i) => i.id === overdueCase.seededInvId);
    expect(overdueAfterWaive?.status).toBe('OVERDUE');
    expect(Number(overdueAfterWaive?.total_amount)).toBe(10000);

    // 3. PAID-only invoice -> creates a brand-new ISSUED invoice
    const paidCase = await createStudentAndFine('ADM-PAID-1', 'PaidOnly', 300, {
      status: 'PAID',
      total: 8000,
      paid: 8000,
    });
    const paidResult = await postLibraryFineToFees(paidCase.fineId, { schoolId: TENANT_ID });
    expect(paidResult.mode).toBe('CREATED');
    expect(paidResult.invoice.id).not.toBe(paidCase.seededInvId);
    expect(paidResult.invoice.status).toBe('ISSUED');
    expect(paidResult.invoice.total_amount).toBe(300);
    expect((await fetchInvoices()).filter((i) => i.student_id === paidCase.studentId)).toHaveLength(2);

    // 4. VOID-only invoice -> creates a brand-new ISSUED invoice
    const voidCase = await createStudentAndFine('ADM-VOID-1', 'VoidOnly', 400, {
      status: 'VOID',
      total: 8000,
      paid: 0,
    });
    const voidResult = await postLibraryFineToFees(voidCase.fineId, { schoolId: TENANT_ID });
    expect(voidResult.mode).toBe('CREATED');
    expect(voidResult.invoice.id).not.toBe(voidCase.seededInvId);
    expect(voidResult.invoice.status).toBe('ISSUED');
    expect(voidResult.invoice.total_amount).toBe(400);
    expect((await fetchInvoices()).filter((i) => i.student_id === voidCase.studentId)).toHaveLength(2);
  });
});
