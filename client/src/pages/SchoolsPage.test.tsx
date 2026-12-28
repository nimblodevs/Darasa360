import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

const mocks = vi.hoisted(() => ({
  fetchSchoolDirectory: vi.fn(),
  updateTenant: vi.fn(),
  createBranch: vi.fn(),
  logAudit: vi.fn(),
  switchSchool: vi.fn(),
  refresh: vi.fn(),
  workspace: {
    isAdmin: true,
    isPlatformAdmin: true,
    tenant: {
      id: 'ten-1',
    },
  },
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    ...mocks.workspace,
    switchSchool: mocks.switchSchool,
    refresh: mocks.refresh,
  }),
}));

vi.mock('@/lib/api', () => ({
  fetchSchoolDirectory: mocks.fetchSchoolDirectory,
  updateTenant: mocks.updateTenant,
  createBranch: mocks.createBranch,
  logAudit: mocks.logAudit,
}));

import SchoolsPage from './SchoolsPage';

const DIRECTORY_ENTRIES = [
  {
    school_id: 'ten-1',
    school_name: 'Riverside International School',
    school_code: 'SCH-RIS01',
    school_slug: 'riverside-international-school',
    school_domain: 'riverside-intl.edu',
    school_status: 'ACTIVE' as const,
    ownership_type: 'private' as const,
    structure: 'MULTI_BRANCH' as const,
    onboarded_at: '2026-01-10T08:00:00.000Z',
    branch_count: 2,
    active_branch_count: 2,
    admin_count: 1,
    student_count: 120,
    subscription_status: 'ACTIVE' as const,
    subscription_tier: 'MULTI_BRANCH_GROWTH' as const,
    trial_ends_at: null,
  },
  {
    school_id: 'ten-2',
    school_name: 'Highland Academy Group',
    school_slug: 'highland-academy-group',
    school_domain: 'highland-academy.edu',
    school_status: 'ACTIVE' as const,
    ownership_type: 'public' as const,
    structure: 'STANDALONE' as const,
    onboarded_at: '2026-01-12T08:00:00.000Z',
    branch_count: 1,
    active_branch_count: 1,
    admin_count: 1,
    student_count: 45,
    subscription_status: 'TRIALING' as const,
    subscription_tier: 'CAMPUS_CORE' as const,
    trial_ends_at: '2026-12-31T08:00:00.000Z',
  },
];

function renderDirectory() {
  return render(
    <MemoryRouter initialEntries={['/schools']}>
      <Routes>
        <Route path="/schools" element={<SchoolsPage />} />
        <Route path="/school-profile" element={<div>School profile route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('SchoolsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchSchoolDirectory.mockResolvedValue(DIRECTORY_ENTRIES);
    mocks.updateTenant.mockResolvedValue(undefined);
    mocks.createBranch.mockResolvedValue(undefined);
    mocks.logAudit.mockResolvedValue(undefined);
    mocks.switchSchool.mockResolvedValue(undefined);
    mocks.refresh.mockResolvedValue(undefined);
  });

  it('filters the directory, adds a branch, and toggles school activation', async () => {
    const user = userEvent.setup();
    renderDirectory();

    expect(await screen.findByText('Riverside International School')).toBeInTheDocument();
    expect(screen.getByText('Highland Academy Group')).toBeInTheDocument();
    expect(screen.getByText('1 private · 1 public')).toBeInTheDocument();
    expect(screen.getByText('1 on trial · 50% paid')).toBeInTheDocument();
    expect(screen.getByText('1 standalone · 1 multi-branch')).toBeInTheDocument();
    expect(screen.getByText('Avg 83 per school')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /ownership/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /subscription/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /join date/i })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /onboarded/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /admins/i })).not.toBeInTheDocument();

    expect(screen.getByRole('table')).toHaveClass('text-xs');

    const riversideRow = screen
      .getByText('Riverside International School')
      .closest('tr') as HTMLTableRowElement;
    expect(within(riversideRow).getByText('SCH-RIS01')).toBeInTheDocument();
    expect(within(riversideRow).getByText('Private')).toBeInTheDocument();
    expect(within(riversideRow).queryByText(/Onboarded/i)).not.toBeInTheDocument();
    const riversideJoinDate = within(riversideRow).getByText('10-Jan-2026');
    expect(riversideJoinDate).toBeInTheDocument();
    expect(riversideJoinDate).toHaveClass('text-[11px]');
    expect(within(riversideRow).queryByText(/riverside-international-school/i)).not.toBeInTheDocument();
    expect(within(riversideRow).queryByText(/riverside-intl\.edu/i)).not.toBeInTheDocument();

    const highlandRow = screen
      .getByText('Highland Academy Group')
      .closest('tr') as HTMLTableRowElement;
    expect(within(highlandRow).getByText('SCH-HAG01')).toBeInTheDocument();
    expect(within(highlandRow).getByText('Public')).toBeInTheDocument();
    expect(within(highlandRow).queryByText(/Onboarded/i)).not.toBeInTheDocument();
    expect(within(highlandRow).getByText('12-Jan-2026')).toHaveClass('text-[11px]');
    expect(within(highlandRow).getByText('Active')).toBeInTheDocument();
    expect(within(highlandRow).getByText('Trial')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /filter by ownership/i }));
    await user.click(await screen.findByRole('option', { name: /^Public$/i }));
    expect(screen.getByText('Highland Academy Group')).toBeInTheDocument();
    expect(screen.queryByText('Riverside International School')).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /filter by ownership/i }));
    await user.click(await screen.findByRole('option', { name: /All ownership/i }));

    await user.click(screen.getByRole('combobox', { name: /filter by subscription status/i }));
    await user.click(await screen.findByRole('option', { name: /^Trial$/i }));
    expect(screen.getByText('Highland Academy Group')).toBeInTheDocument();
    expect(screen.queryByText('Riverside International School')).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /filter by subscription status/i }));
    await user.click(await screen.findByRole('option', { name: /All subscriptions/i }));

    await user.type(screen.getByLabelText(/search school directory/i), 'Highland');
    expect(screen.getByText('Highland Academy Group')).toBeInTheDocument();
    expect(screen.queryByText('Riverside International School')).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText(/search school directory/i));

    // Add branch dialog
    await user.click(
      screen.getByRole('button', { name: /add branch to riverside international school/i })
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/branch name/i), 'Karen Campus');
    await user.type(within(dialog).getByLabelText(/^county$/i), 'Nairobi');
    await user.type(within(dialog).getByLabelText(/sub county/i), 'Langata');
    await user.type(within(dialog).getByLabelText(/^ward/i), 'Karen');
    await user.type(within(dialog).getByLabelText(/^area/i), 'Karen');
    await user.type(within(dialog).getByLabelText(/nearest landmark/i), 'Hub Karen');
    await user.type(within(dialog).getByLabelText(/branch admin name/i), 'Paul Kamau');
    await user.type(within(dialog).getByLabelText(/branch admin email/i), 'paul@riverside.edu');
    await user.type(within(dialog).getByLabelText(/branch admin mobile/i), '+254722111333');
    await user.click(within(dialog).getByRole('button', { name: /add branch/i }));

    await waitFor(() => {
      expect(mocks.createBranch).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: 'ten-1',
          name: 'Karen Campus',
        })
      );
    });

    // Deactivate school confirmation
    await user.click(
      screen.getByRole('button', { name: /deactivate riverside international school/i })
    );
    const confirmDialog = await screen.findByRole('alertdialog');
    await user.click(within(confirmDialog).getByRole('button', { name: /deactivate school/i }));

    await waitFor(() => {
      expect(mocks.updateTenant).toHaveBeenCalledWith('ten-1', { status: 'SUSPENDED' });
    });
  }, 15000);
});
