import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import InvoicesPage from '@/pages/InvoicesPage';
import { fetchInvoices, fetchTenant } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { Tenant } from '@/types/types';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';

let currentTenantState: Tenant = {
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

const mockRefresh = vi.fn(async () => {
  const latest = await fetchTenant();
  if (latest) {
    currentTenantState = latest;
  }
});

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: {
      id: 'usr-1',
      email: 'admin@acaciaridge.edu',
      first_name: 'Amina',
      last_name: 'Ochieng',
    },
  }),
}));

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
      branchName: () => 'Main Campus',
      switchSchool: vi.fn(),
      refresh: async () => {
        await mockRefresh();
        setTick((t) => t + 1);
      },
    };
  },
}));

describe('InvoicesPage', () => {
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

  it('renders connected Fee Cycle navigation, invoice ledger, and inline invoice & new-invoice workspaces', async () => {
    const user = userEvent.setup();
    const invoices = await fetchInvoices();
    const firstInv = invoices[0];
    expect(firstInv).toBeDefined();

    render(
      <MemoryRouter initialEntries={['/invoices']}>
        <InvoicesPage />
      </MemoryRouter>
    );

    // Connected 3-stage cycle header
    expect(await screen.findByText('Total billed')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /Fee billing cycle/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /01.*Fee plans/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /03.*Fee payments/i })).toBeInTheDocument();

    // Status sub-tabs
    expect(screen.getByRole('tablist', { name: /Invoice status sub-tabs/i })).toBeInTheDocument();

    // Invoice row and inline inspector with payment receipts section (no modal)
    const invButton = await screen.findByRole('button', { name: firstInv.invoice_number });
    await user.click(invButton);

    const inspector = await screen.findByRole('region', {
      name: new RegExp(`^Invoice ${firstInv.invoice_number}$`, 'i'),
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(inspector).getByText(firstInv.invoice_number)).toBeInTheDocument();
    expect(within(inspector).getByRole('heading', { name: /Payment receipts/i })).toBeInTheDocument();
    expect(within(inspector).getByRole('link', { name: /Open in Fee payments/i })).toBeInTheDocument();

    // Switch to inline New invoice tab/workspace
    await user.click(screen.getByRole('button', { name: /New invoice/i }));
    const createWorkspace = await screen.findByRole('region', {
      name: /New invoice workspace/i,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(createWorkspace).getByText('Invoice number')).toBeInTheDocument();
  });
});
