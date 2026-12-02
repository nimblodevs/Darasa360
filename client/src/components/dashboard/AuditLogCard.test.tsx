import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuditLogCard } from './AuditLogCard';
import type { AuditLog, Profile } from '@/types/types';

const PROFILES: Profile[] = [
  {
    id: 'usr-admin',
    tenant_id: 'ten-1',
    email: 'admin@riverside-intl.edu',
    first_name: 'Amina',
    last_name: 'Ochieng',
    role: 'admin',
    is_platform_admin: true,
    is_active: true,
    last_login_at: null,
    created_at: '2026-01-10T08:00:00.000Z',
    updated_at: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'usr-bursar',
    tenant_id: 'ten-1',
    email: 'bursar@riverside-intl.edu',
    first_name: 'Daniel',
    last_name: 'Mwangi',
    role: 'user',
    is_platform_admin: false,
    is_active: true,
    last_login_at: null,
    created_at: '2026-01-10T08:00:00.000Z',
    updated_at: '2026-01-10T08:00:00.000Z',
  },
];

const LOGS: AuditLog[] = [
  {
    id: 'aud-1',
    tenant_id: 'ten-1',
    branch_id: 'br-1',
    actor_id: 'usr-bursar',
    action: 'RECORD_PAYMENT',
    entity_type: 'invoice',
    entity_id: 'inv-002',
    old_values: { paid_amount: 0 },
    new_values: { paid_amount: 25000 },
    ip_address: '127.0.0.1',
    created_at: '2026-05-07T14:20:00.000Z',
  },
  {
    id: 'aud-2',
    tenant_id: 'ten-1',
    branch_id: 'br-1',
    actor_id: 'usr-admin',
    action: 'CREATE',
    entity_type: 'student',
    entity_id: 'stu-002',
    old_values: null,
    new_values: { admission_number: 'ADM-2026-002' },
    ip_address: '127.0.0.1',
    created_at: '2026-05-06T12:00:00.000Z',
  },
  {
    id: 'aud-3',
    tenant_id: 'ten-1',
    branch_id: 'br-2',
    actor_id: 'usr-admin',
    action: 'DELETE',
    entity_type: 'classroom',
    entity_id: 'cls-draft',
    old_values: { name: 'Draft Stream' },
    new_values: null,
    ip_address: '127.0.0.1',
    created_at: '2026-05-05T09:15:00.000Z',
  },
  {
    id: 'aud-4',
    tenant_id: 'ten-1',
    branch_id: null,
    actor_id: null,
    action: 'UPDATE',
    entity_type: 'academic_term',
    entity_id: 'term-2',
    old_values: { is_current: false },
    new_values: { is_current: true },
    ip_address: null,
    created_at: '2026-05-04T00:05:00.000Z',
  },
];

function branchName(id: string | null | undefined) {
  if (id === 'br-1') return 'Main Campus';
  if (id === 'br-2') return 'Westlands Annex';
  return 'All branches';
}

function renderCard(props?: Partial<React.ComponentProps<typeof AuditLogCard>>) {
  return render(
    <MemoryRouter>
      <AuditLogCard
        logs={LOGS}
        profiles={PROFILES}
        branchName={branchName}
        {...props}
      />
    </MemoryRouter>
  );
}

describe('AuditLogCard', () => {
  it('renders audit entries in a table with resolved user names and action badges', () => {
    renderCard();

    expect(screen.getByText('Audit Log')).toBeInTheDocument();
    const table = screen.getByRole('table');
    const tbody = table.querySelector('tbody')!;
    expect(within(tbody).getByText('Daniel Mwangi')).toBeInTheDocument();
    expect(within(tbody).getAllByText('Amina Ochieng')).toHaveLength(2);
    expect(within(tbody).getByText('System')).toBeInTheDocument();
    expect(within(tbody).getByText('RECORD_PAYMENT')).toBeInTheDocument();
    expect(within(tbody).getByText('CREATE')).toBeInTheDocument();
    expect(within(tbody).getByText('DELETE')).toBeInTheDocument();
    expect(within(tbody).getByText('UPDATE')).toBeInTheDocument();
    expect(screen.getByText('4 entries')).toBeInTheDocument();
  });

  it('filters rows by the User column filter including System entries', async () => {
    const user = userEvent.setup();
    renderCard();

    const userFilter = screen.getByLabelText('Filter by user');
    await user.selectOptions(userFilter, 'usr-bursar');

    const tbody = screen.getByRole('table').querySelector('tbody')!;
    expect(within(tbody).getByText('Daniel Mwangi')).toBeInTheDocument();
    expect(within(tbody).queryByText('Amina Ochieng')).not.toBeInTheDocument();
    expect(within(tbody).queryByText('System')).not.toBeInTheDocument();
    expect(screen.getByText('1 entry')).toBeInTheDocument();

    await user.selectOptions(userFilter, 'SYSTEM');
    expect(within(tbody).getByText('System')).toBeInTheDocument();
    expect(within(tbody).queryByText('Daniel Mwangi')).not.toBeInTheDocument();
    expect(within(tbody).getByText('academic_term')).toBeInTheDocument();
  });

  it('filters rows by the Action type column filter and combines with User filter', async () => {
    const user = userEvent.setup();
    renderCard();

    const userFilter = screen.getByLabelText('Filter by user');
    const actionFilter = screen.getByLabelText('Filter by action type');

    await user.selectOptions(actionFilter, 'CREATE');
    const tbody = screen.getByRole('table').querySelector('tbody')!;
    expect(within(tbody).getByText('student')).toBeInTheDocument();
    expect(within(tbody).queryByText('invoice')).not.toBeInTheDocument();
    expect(screen.getByText('1 entry')).toBeInTheDocument();

    await user.selectOptions(userFilter, 'usr-bursar');
    expect(
      within(tbody).getByText('No audit entries match these filters.')
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('4 entries')).toBeInTheDocument();
    expect(within(tbody).getByText('Daniel Mwangi')).toBeInTheDocument();
  });

  it('expands row change payloads when Inspect is clicked', async () => {
    const user = userEvent.setup();
    renderCard();

    const inspectButton = screen.getByRole('button', {
      name: 'Inspect details for RECORD_PAYMENT invoice',
    });
    await user.click(inspectButton);

    expect(screen.getByText('Previous values')).toBeInTheDocument();
    expect(screen.getByText('Updated values')).toBeInTheDocument();
    expect(screen.getByText(/"paid_amount": 25000/)).toBeInTheDocument();
  });

  it('does not render for non-admin users', () => {
    const { container } = renderCard({ isAdmin: false });
    expect(container).toBeEmptyDOMElement();
  });
});
