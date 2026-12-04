import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import FeePlansPage from '@/pages/FeePlansPage';
import { fetchInvoices, fetchTenant } from '@/lib/api';
import { supabase } from '@/lib/supabase';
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
    await supabase.auth.signInWithPassword({
      email: 'admin@acaciaridge.edu',
      password: 'demo-password',
    });
    const t = await fetchTenant();
    if (t) {
      currentTenantState = t;
    }
  });

  it('completes the 3-step fee setup workspace, previews parent letter inline, and bills linked classes', async () => {
    const user = userEvent.setup();
    const initialInvoicesCount = (await fetchInvoices()).length;

    render(
      <MemoryRouter initialEntries={['/finance/fees']}>
        <FeePlansPage />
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

    // Opens FeePlanDetailView for saved plan
    expect(await screen.findByText('Fee schedule')).toBeInTheDocument();
    expect(screen.getByText('Linked classes')).toBeInTheDocument();

    // Return to Fee Plans populated dashboard via inline breadcrumb button
    const feePlansButtons = screen.getAllByRole('button', { name: /^Fee plans$/i });
    await user.click(feePlansButtons[feePlansButtons.length - 1]);
    expect(await screen.findByText('1 fee plan')).toBeInTheDocument();
    expect(screen.getByText('Ready to bill linked classes')).toBeInTheDocument();

    // Open inline Generate Term Invoices workspace under Billing sub-tab
    await user.click(screen.getByRole('button', { name: /Create invoices/i }));
    const billWorkspace = await screen.findByRole('region', {
      name: /Generate term invoices/i,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(billWorkspace).getByText('Generate term invoices')).toBeInTheDocument();

    const dueInput = within(billWorkspace).getByLabelText(/Payment due date/i);
    await user.type(dueInput, '2026-10-15');

    await user.click(within(billWorkspace).getByRole('button', { name: /^Generate$/i }));

    await waitFor(async () => {
      const nextCount = (await fetchInvoices()).length;
      expect(nextCount).toBeGreaterThan(initialInvoicesCount);
    });
  }, 20000);
});
