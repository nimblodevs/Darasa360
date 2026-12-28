import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import FeePlansPage from '@/pages/FeePlansPage';
import FeeSetupPage from '@/pages/FeeSetupPage';
import { fetchTenant } from '@/lib/api';
import { localData } from '@/lib/local-data';
import type { Tenant } from '@/types/types';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';

const initialTenant: Tenant = {
  id: TENANT_ID,
  name: 'Acacia Ridge Academy',
  slug: 'acacia-ridge',
  domain: null,
  status: 'ACTIVE',
  school_type: 'MULTI_BRANCH',
  settings: {},
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

let currentTenantState: Tenant = initialTenant;

const mockRefresh = vi.fn(async () => {
  const latest = await fetchTenant();
  if (latest) {
    currentTenantState = latest;
  }
});

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: () => true,
  useWorkspace: () => {
    const [, setTick] = useState(0);
    return {
      tenant: currentTenantState,
      branches: [],
      roles: [],
      assignments: [],
      profiles: [],
      schools: [],
      guardian: null,
      homeTenantId: TENANT_ID,
      isPlatformAdmin: false,
      isAdmin: true,
      loading: false,
      currentBranchId: 'all',
      setCurrentBranchId: vi.fn(),
      allowedBranchIds: [],
      scopedBranches: [
        {
          id: '20000001-0000-4000-8000-000000000001',
          tenant_id: TENANT_ID,
          name: 'Main Campus',
          code: 'MAIN',
          timezone: 'Africa/Nairobi',
          currency: 'KES',
          address: {},
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      permissions: ['dashboard', 'finance', 'invoices', 'students', 'organization'],
      can: () => true,
      canAction: () => true,
      canWallet: () => true,
      canPar: () => true,
      canManageTenantModule: () => true,
      branchName: () => 'All branches',
      switchSchool: vi.fn(),
      refresh: async () => {
        await mockRefresh();
        setTick((t) => t + 1);
      },
    };
  },
}));

describe('FeePlansPage under Finance', () => {
  beforeAll(async () => {
    await localData.auth.signInWithPassword({
      email: 'admin@acaciaridge.edu',
      password: 'demo-password',
    });
    const t = await fetchTenant();
    if (t) {
      currentTenantState = t;
    }
  });

  it('completes fee setup, previews the parent letter, and opens the saved plan', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/finance/fees']}>
        <Routes>
          <Route path="/finance/fees" element={<FeePlansPage />} />
          <Route path="/finance/fees/setup" element={<FeeSetupPage />} />
        </Routes>
      </MemoryRouter>
    );

    // 1. Empty state rendered
    expect(await screen.findByText("Set this year's fees")).toBeInTheDocument();
    expect(screen.getByText('HOW IT WORKS', { exact: false })).toBeInTheDocument();

    // Open inline 3-step Fee Setup workspace (no modal)
    await user.click(screen.getByRole('button', { name: /Start fee setup/i }));
    const setupWorkspace = await screen.findByRole('region', {
      name: /Fee plan setup workspace/i,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Step 1: Select 50,000 term total and add Lunch, Transport, Boarding
    await user.click(within(setupWorkspace).getByRole('button', { name: '50,000' }));
    await user.click(within(setupWorkspace).getByRole('button', { name: /Lunch/i }));
    await user.click(within(setupWorkspace).getByRole('button', { name: /Transport/i }));
    await user.click(within(setupWorkspace).getByRole('button', { name: /Boarding/i }));

    await user.click(within(setupWorkspace).getByRole('button', { name: /Continue to fee lines/i }));

    // Step 2: Percentage split auto-populates Remaining = 0 and Split evenly works
    expect(
      await within(setupWorkspace).findByText('Split the total across fee lines')
    ).toBeInTheDocument();
    await user.click(within(setupWorkspace).getByRole('button', { name: 'Split evenly' }));
    await user.click(within(setupWorkspace).getByRole('button', { name: 'Apply this split' }));
    await user.click(within(setupWorkspace).getByRole('button', { name: /Continue to letter/i }));

    // Step 3: Preview letter inline & Save fee plan
    expect(await within(setupWorkspace).findByText('Fee letter')).toBeInTheDocument();
    await user.click(within(setupWorkspace).getByRole('button', { name: /Kenya circular/i }));
    await user.click(within(setupWorkspace).getByRole('button', { name: /^Preview$/i }));

    const letterPreview = await screen.findByRole('region', {
      name: /Parent fee structure letter preview/i,
    });
    expect(letterPreview).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(within(setupWorkspace).getByRole('button', { name: /Save fee plan/i }));

    // Saving returns to the plans dashboard; open the saved plan from its row.
    const feePlanTable = await screen.findByRole('table');
    await user.click(within(feePlanTable).getAllByRole('row')[1]);
    expect(await screen.findByText('Fee schedule')).toBeInTheDocument();
    expect(screen.getByText('Linked classes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bill' })).toBeInTheDocument();
  }, 20000);
});
