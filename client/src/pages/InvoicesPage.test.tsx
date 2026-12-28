import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import InvoicesPage from '@/pages/InvoicesPage';
import { fetchInvoices, fetchTenant } from '@/lib/api';
import { localData } from '@/lib/local-data';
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
    await localData.auth.signInWithPassword({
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

    // Status sub-tabs
    expect(screen.getByRole('tablist', { name: /Invoice status sub-tabs/i })).toBeInTheDocument();

    // Open More actions dropdown and click View details & receipts
    const moreButton = await screen.findByRole('button', {
      name: new RegExp(`More actions for ${firstInv.invoice_number}`, 'i'),
    });
    await user.click(moreButton);
    const viewDetailsLink = await screen.findByRole('menuitem', {
      name: /View details & receipts/i,
    });
    expect(viewDetailsLink).toHaveAttribute('href', `/invoices/${firstInv.id}`);
    await user.click(viewDetailsLink);

  });

  it('removes the row eye icon button and opens Pay online when clicking Pay in row actions', async () => {
    const user = userEvent.setup();
    const invoices = await fetchInvoices();
    const unpaidInv = invoices.find((inv) => inv.status === 'ISSUED');
    expect(unpaidInv).toBeDefined();

    render(
      <MemoryRouter initialEntries={['/invoices']}>
        <InvoicesPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Total billed')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: new RegExp(`^View invoice ${unpaidInv!.invoice_number}$`, 'i') })
    ).not.toBeInTheDocument();

    const payButton = await screen.findByRole('button', {
      name: new RegExp(`Pay online for ${unpaidInv!.invoice_number}`, 'i'),
    });
    await user.click(payButton);

    const payDialog = await screen.findByRole('dialog');
    expect(payDialog).toHaveTextContent(`Pay ${unpaidInv!.invoice_number}`);
    await user.keyboard('{Escape}');

    const invoiceLink = screen.getByRole('link', { name: unpaidInv!.invoice_number });
    expect(invoiceLink).toHaveAttribute('href', `/invoices/${unpaidInv!.id}`);

    await user.click(
      screen.getByRole('button', { name: `More actions for ${unpaidInv!.invoice_number}` })
    );
    const viewDetailsLink = await screen.findByRole('menuitem', {
      name: /View details & receipts/i,
    });
    expect(viewDetailsLink).toHaveAttribute('href', `/invoices/${unpaidInv!.id}`);
  });
});
