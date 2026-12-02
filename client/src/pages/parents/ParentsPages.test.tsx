import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PAR_ERROR_COPY } from '@/lib/par-errors';
import { hasParPermission } from '@/lib/par-permissions';
import AdminLinkGuardianPage from '@/pages/admin/AdminLinkGuardianPage';
import AdminParentDetailPage from '@/pages/admin/AdminParentDetailPage';
import AdminParentsPage from '@/pages/admin/AdminParentsPage';
import AdminStudentGuardiansPage from '@/pages/admin/AdminStudentGuardiansPage';
import GuardianChildDetailPage from '@/pages/profile/GuardianChildDetailPage';
import GuardianChildrenPage from '@/pages/profile/GuardianChildrenPage';
import GuardianProfilePage from '@/pages/profile/GuardianProfilePage';
import type { GuardianPermission, WalletPermission } from '@/types/types';

const mockFetchMyParentProfile = vi.fn();
const mockFetchMyChildren = vi.fn();
const mockFetchMyChildDetail = vi.fn();
const mockFetchGuardiansForStudent = vi.fn();
const mockFetchAdminParents = vi.fn();
const mockFetchAdminParentDetail = vi.fn();
const mockCreateGuardianProfile = vi.fn();
const mockUpdateGuardianProfile = vi.fn();
const mockLinkGuardianToStudent = vi.fn();
const mockUpdateGuardianLinkFlags = vi.fn();
const mockTransferPrimaryGuardianRole = vi.fn();
const mockRevokeGuardianLinkAccess = vi.fn();
const mockUnlinkGuardianLink = vi.fn();

let workspaceState = {
  isPlatformAdmin: false,
  isAdmin: false,
  permissions: [] as string[],
  guardian: {
    id: 'guard-1',
    tenant_id: 'ten-1',
    user_id: 'user-guard-1',
    first_name: 'Samuel',
    last_name: 'Njoroge',
    phone: '+254712345678',
    email: 'samuel@darasa360.edu',
    occupation: 'Architect',
    employer: 'Nairobi Civic Partners',
    address: 'Kilimani, Nairobi',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  } as Record<string, unknown> | null,
  tenant: {
    id: 'ten-1',
    name: 'Cedar Grove Schools',
    settings: { currency: 'KES', locale: 'en-KE' },
  },
  scopedBranches: [{ id: 'br-1', name: 'Main Campus', currency: 'KES' }],
  refresh: vi.fn().mockResolvedValue(undefined),
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: { id: 'actor-1', email: 'admin@darasa360.edu' },
  }),
}));

vi.mock('@/contexts/WorkspaceContext', () => {
  const getCtx = () => {
    const can = (mod: string) => workspaceState.permissions.includes(mod);
    return {
      ...workspaceState,
      can,
      canPar: (perm: GuardianPermission) =>
        hasParPermission(
          {
            isPlatformAdmin: workspaceState.isPlatformAdmin,
            isAdmin: workspaceState.isAdmin,
            can,
            hasOwnProfile: Boolean(workspaceState.guardian),
          },
          perm
        ),
      canWallet: (perm: WalletPermission) =>
        workspaceState.isPlatformAdmin ||
        workspaceState.isAdmin ||
        (perm === 'WALLET_READ_ALL' && can('finance')),
    };
  };
  return {
    useWorkspace: getCtx,
    useOptionalWorkspace: getCtx,
  };
});

vi.mock('@/lib/api', () => ({
  fetchMyParentProfile: () => mockFetchMyParentProfile(),
  fetchMyChildren: () => mockFetchMyChildren(),
  fetchMyChildDetail: (id: string) => mockFetchMyChildDetail(id),
  fetchGuardiansForStudent: (id: string) => mockFetchGuardiansForStudent(id),
  fetchAdminParents: (args: unknown) => mockFetchAdminParents(args),
  fetchAdminParentDetail: (id: string) => mockFetchAdminParentDetail(id),
  createGuardianProfile: (args: unknown) => mockCreateGuardianProfile(args),
  updateGuardianProfile: (args: unknown) => mockUpdateGuardianProfile(args),
  linkGuardianToStudent: (args: unknown) => mockLinkGuardianToStudent(args),
  updateGuardianLinkFlags: (args: unknown) => mockUpdateGuardianLinkFlags(args),
  transferPrimaryGuardianRole: (args: unknown) => mockTransferPrimaryGuardianRole(args),
  revokeGuardianLinkAccess: (args: unknown) => mockRevokeGuardianLinkAccess(args),
  unlinkGuardianLink: (args: unknown) => mockUnlinkGuardianLink(args),
}));

function renderWithQuery(initialEntry: string, element: React.ReactNode, path = '*') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={path} element={element} />
          <Route
            path="/admin/students/:studentId/guardians"
            element={<div>Guardians List Redirected</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Module 5 Parents & Guardians (PAR)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    workspaceState = {
      isPlatformAdmin: false,
      isAdmin: false,
      permissions: [],
      guardian: {
        id: 'guard-1',
        tenant_id: 'ten-1',
        user_id: 'user-guard-1',
        first_name: 'Samuel',
        last_name: 'Njoroge',
        phone: '+254712345678',
        email: 'samuel@darasa360.edu',
        occupation: 'Architect',
        employer: 'Nairobi Civic Partners',
        address: 'Kilimani, Nairobi',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      tenant: {
        id: 'ten-1',
        name: 'Cedar Grove Schools',
        settings: { currency: 'KES', locale: 'en-KE' },
      },
      scopedBranches: [{ id: 'br-1', name: 'Main Campus', currency: 'KES' }],
      refresh: vi.fn().mockResolvedValue(undefined),
    };
  });

  it('enforces the PAR permission matrix across Guardian, Bursar, School Admin, and Platform Admin', () => {
    const guardianCtx = {
      isPlatformAdmin: false,
      isAdmin: false,
      can: () => false,
      hasOwnProfile: true,
    };
    expect(hasParPermission(guardianCtx, 'PAR_READ_OWN')).toBe(true);
    expect(hasParPermission(guardianCtx, 'PAR_READ_ALL')).toBe(false);
    expect(hasParPermission(guardianCtx, 'PAR_LINK')).toBe(false);
    expect(hasParPermission(guardianCtx, 'PAR_REVOKE')).toBe(false);

    const bursarCtx = {
      isPlatformAdmin: false,
      isAdmin: false,
      can: (mod: string) => mod === 'finance' || mod === 'invoices',
      hasOwnProfile: false,
    };
    expect(hasParPermission(bursarCtx, 'PAR_READ_ALL')).toBe(true);
    expect(hasParPermission(bursarCtx, 'PAR_LINK')).toBe(true);
    expect(hasParPermission(bursarCtx, 'PAR_UPDATE_FLAGS')).toBe(true);
    expect(hasParPermission(bursarCtx, 'PAR_TRANSFER_PRIMARY')).toBe(true);
    expect(hasParPermission(bursarCtx, 'PAR_REVOKE')).toBe(false);
    expect(hasParPermission(bursarCtx, 'PAR_HARD_UNLINK')).toBe(false);

    const adminCtx = {
      isPlatformAdmin: false,
      isAdmin: true,
      can: () => true,
      hasOwnProfile: false,
    };
    expect(hasParPermission(adminCtx, 'PAR_REVOKE')).toBe(true);
    expect(hasParPermission(adminCtx, 'PAR_HARD_UNLINK')).toBe(false);

    const platformCtx = {
      isPlatformAdmin: true,
      isAdmin: true,
      can: () => true,
      hasOwnProfile: false,
    };
    expect(hasParPermission(platformCtx, 'PAR_HARD_UNLINK')).toBe(true);
  });

  it('strictly omits disabled visibility tiles on /profile/children and hides Pay CTA unless financial guardian', async () => {
    mockFetchMyChildren.mockResolvedValueOnce([
      {
        student_id: 'stu-1',
        admission_number: 'ADM-001',
        first_name: 'Amara',
        last_name: 'Njoroge',
        status: 'ACTIVE',
        branch_id: 'br-1',
        branch_name: 'Main Campus',
        relationship: 'MOTHER',
        is_primary_communication: false,
        is_primary_fee_payer: false,
        can_view_grades: true,
        can_view_attendance: true,
        can_view_finance: false,
        can_view_behavior: false,
        is_financial_guardian: false,
        outstanding_balance: null,
        currency: null,
      },
      {
        student_id: 'stu-2',
        admission_number: 'ADM-002',
        first_name: 'Zuri',
        last_name: 'Njoroge',
        status: 'ACTIVE',
        branch_id: 'br-1',
        branch_name: 'Main Campus',
        relationship: 'FATHER',
        is_primary_communication: true,
        is_primary_fee_payer: true,
        can_view_grades: false,
        can_view_attendance: false,
        can_view_finance: true,
        can_view_behavior: false,
        is_financial_guardian: false,
        outstanding_balance: 15000,
        currency: 'KES',
      },
    ]);

    renderWithQuery('/profile/children', <GuardianChildrenPage />, '/profile/children');

    expect(await screen.findByText('Amara Njoroge')).toBeInTheDocument();
    expect(screen.getByText('Attendance')).toBeInTheDocument();
    expect(screen.getByText('Grades')).toBeInTheDocument();
    expect(screen.queryByText('Behaviour')).not.toBeInTheDocument();
    expect(screen.getByText('Finance & fees')).toBeInTheDocument();
    expect(screen.getByText('View-only finance')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Pay from wallet/i })).not.toBeInTheDocument();
  });

  it('shows primary missing alert, disables Revoke on primary role, and requires name + reason to revoke non-primary guardian', async () => {
    const user = userEvent.setup();
    workspaceState.isAdmin = true;

    mockFetchGuardiansForStudent.mockResolvedValue({
      student: {
        id: 'stu-3',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        admission_number: 'ADM-003',
        first_name: 'Kamau',
        last_name: 'Njoroge',
        status: 'ACTIVE',
      },
      has_primary_fee_payer: false,
      has_primary_communication: true,
      links: [
        {
          id: 'lnk-1',
          tenant_id: 'ten-1',
          student_id: 'stu-3',
          guardian_id: 'guard-1',
          relationship: 'FATHER',
          is_primary_communication: true,
          is_primary_fee_payer: false,
          can_view_grades: true,
          can_view_attendance: true,
          can_view_finance: true,
          can_view_behavior: true,
          is_financial_guardian: true,
          access_revoked_at: null,
          revoked_reason: null,
          created_at: '2026-01-01T00:00:00Z',
          guardian: {
            id: 'guard-1',
            tenant_id: 'ten-1',
            user_id: null,
            first_name: 'Samuel',
            last_name: 'Njoroge',
            phone: '+254712345678',
            email: 'samuel@darasa360.edu',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        },
        {
          id: 'lnk-2',
          tenant_id: 'ten-1',
          student_id: 'stu-3',
          guardian_id: 'guard-2',
          relationship: 'MOTHER',
          is_primary_communication: false,
          is_primary_fee_payer: false,
          can_view_grades: true,
          can_view_attendance: true,
          can_view_finance: true,
          can_view_behavior: true,
          is_financial_guardian: false,
          access_revoked_at: null,
          revoked_reason: null,
          created_at: '2026-01-01T00:00:00Z',
          guardian: {
            id: 'guard-2',
            tenant_id: 'ten-1',
            user_id: null,
            first_name: 'Fatuma',
            last_name: 'Hassan',
            phone: '+254722111222',
            email: 'fatuma@darasa360.edu',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        },
      ],
    });
    mockRevokeGuardianLinkAccess.mockResolvedValueOnce(undefined);

    renderWithQuery(
      '/admin/students/stu-3/guardians',
      <AdminStudentGuardiansPage />,
      '/admin/students/:studentId/guardians'
    );

    expect(await screen.findByText(PAR_ERROR_COPY.PAR_NO_PRIMARY_FEE_PAYER)).toBeInTheDocument();

    const revokeButtons = screen.getAllByRole('button', { name: /Revoke access/i });
    expect(revokeButtons[0]).toBeDisabled(); // Primary contact cannot be revoked directly
    expect(revokeButtons[1]).toBeEnabled();

    await user.click(revokeButtons[1]);
    const confirmBtn = await screen.findByRole('button', { name: 'Confirm revoke' });
    expect(confirmBtn).toBeDisabled();

    await user.type(screen.getByLabelText('Revocation reason'), 'Court custody order');
    await user.type(screen.getByPlaceholderText('Fatuma Hassan'), 'Fatuma Hassan');
    await waitFor(() => expect(confirmBtn).toBeEnabled());

    await user.click(confirmBtn);
    await waitFor(() => {
      expect(mockRevokeGuardianLinkAccess).toHaveBeenCalledWith({
        studentId: 'stu-3',
        parentId: 'guard-2',
        reason: 'Court custody order',
      });
    });
  });

  it('requires typing student full name guardrail on AdminLinkGuardianPage', async () => {
    const user = userEvent.setup();
    workspaceState.isAdmin = true;

    mockFetchGuardiansForStudent.mockResolvedValueOnce({
      student: {
        id: 'stu-3',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        admission_number: 'ADM-003',
        first_name: 'Kamau',
        last_name: 'Njoroge',
        status: 'ACTIVE',
      },
      has_primary_fee_payer: true,
      has_primary_communication: true,
      links: [],
    });
    mockFetchAdminParents.mockResolvedValue({
      items: [
        {
          id: 'guard-9',
          tenant_id: 'ten-1',
          user_id: null,
          first_name: 'Amina',
          last_name: 'Kariuki',
          phone: '+254799888777',
          email: 'amina@darasa360.edu',
          active_children_count: 1,
          fee_payer_count: 0,
          wallet_balance_cents: 0,
          wallet_currency: 'KES',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      total_count: 1,
    });
    mockLinkGuardianToStudent.mockResolvedValueOnce({});

    renderWithQuery(
      '/admin/students/stu-3/guardians/link',
      <AdminLinkGuardianPage />,
      '/admin/students/:studentId/guardians/link'
    );

    const parentBtn = await screen.findByText('Amina Kariuki');
    await user.click(parentBtn);

    // Primary fee payer toggle disabled when primary already exists
    expect(screen.getByRole('switch', { name: 'Primary fee payer' })).toBeDisabled();

    const submitBtn = screen.getByRole('button', { name: 'Link guardian' });
    expect(submitBtn).toBeDisabled();

    await user.type(screen.getByPlaceholderText('Kamau Njoroge'), 'Kamau Njoroge');
    await waitFor(() => expect(submitBtn).toBeEnabled());

    await user.click(submitBtn);
    await waitFor(() => {
      expect(mockLinkGuardianToStudent).toHaveBeenCalledWith(
        expect.objectContaining({
          studentId: 'stu-3',
          parentId: 'guard-9',
        })
      );
    });
  });

  it('grants platform admin access across all 7 PAR routes', async () => {
    workspaceState.isPlatformAdmin = true;
    workspaceState.isAdmin = true;
    workspaceState.guardian = null;

    mockFetchAdminParents.mockResolvedValue({
      items: [
        {
          id: 'guard-1',
          tenant_id: 'ten-1',
          user_id: null,
          first_name: 'Samuel',
          last_name: 'Njoroge',
          phone: '+254712345678',
          email: 'samuel@darasa360.edu',
          active_children_count: 1,
          fee_payer_count: 1,
          wallet_balance_cents: 500_000,
          wallet_currency: 'KES',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      total_count: 1,
    });
    mockFetchAdminParentDetail.mockResolvedValue({
      guardian: {
        id: 'guard-1',
        tenant_id: 'ten-1',
        user_id: null,
        first_name: 'Samuel',
        last_name: 'Njoroge',
        phone: '+254712345678',
        email: 'samuel@darasa360.edu',
        occupation: 'Architect',
        employer: 'Nairobi Civic Partners',
        address: 'Kilimani',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      wallet: null,
      children: [],
    });
    mockFetchGuardiansForStudent.mockResolvedValue({
      student: {
        id: 'stu-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        admission_number: 'ADM-001',
        first_name: 'Amara',
        last_name: 'Njoroge',
        status: 'ACTIVE',
      },
      has_primary_fee_payer: true,
      has_primary_communication: true,
      links: [],
    });

    const r1 = renderWithQuery('/profile', <GuardianProfilePage />, '/profile');
    expect(screen.getByText('My profile')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r1.unmount();

    const r2 = renderWithQuery('/profile/children', <GuardianChildrenPage />, '/profile/children');
    expect(screen.getByText('My children')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r2.unmount();

    const r3 = renderWithQuery(
      '/profile/children/stu-1',
      <GuardianChildDetailPage />,
      '/profile/children/:studentId'
    );
    expect(screen.getByText('No guardian profile attached')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r3.unmount();

    const r4 = renderWithQuery('/admin/parents', <AdminParentsPage />, '/admin/parents');
    expect(await screen.findByText('Samuel Njoroge')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r4.unmount();

    const r5 = renderWithQuery(
      '/admin/parents/guard-1',
      <AdminParentDetailPage />,
      '/admin/parents/:parentId'
    );
    expect(await screen.findByText('Samuel Njoroge')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r5.unmount();

    const r6 = renderWithQuery(
      '/admin/students/stu-1/guardians',
      <AdminStudentGuardiansPage />,
      '/admin/students/:studentId/guardians'
    );
    expect(await screen.findByText(/Guardians · Amara Njoroge/)).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r6.unmount();

    const r7 = renderWithQuery(
      '/admin/students/stu-1/guardians/link',
      <AdminLinkGuardianPage />,
      '/admin/students/:studentId/guardians/link'
    );
    expect(await screen.findByText(/Link guardian · Amara Njoroge/)).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r7.unmount();
  });
});
