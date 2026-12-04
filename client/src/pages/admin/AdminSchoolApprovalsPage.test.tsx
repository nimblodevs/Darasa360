import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { SchoolDirectoryEntry, Tenant } from '@/types/types';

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
  logAudit: vi.fn(),
  updateTenant: vi.fn(),
  switchSchool: vi.fn(),
  refresh: vi.fn(),
  workspace: {
    isPlatformAdmin: true,
    schools: [] as SchoolDirectoryEntry[],
    tenant: null as Tenant | null,
    switchSchool: vi.fn(),
    refresh: vi.fn(),
  },
  auth: {
    profile: {
      id: 'admin-1',
      first_name: 'Amara',
      last_name: 'Wanjiku',
      email: 'amara@darasa360.app',
    },
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  logAudit: mocks.logAudit,
  updateTenant: mocks.updateTenant,
}));

import { getDemoRequestById } from '@/lib/demo-requests';
import {
  getTenantApprovalGate,
  listApprovalEvents,
  resubmitSchoolApproval,
} from '@/lib/school-approvals';
import {
  PendingApprovalBanner,
  PendingApprovalGuardNotice,
} from '@/components/common/PendingApprovalBanner';
import AdminSchoolApprovalsPage from './AdminSchoolApprovalsPage';

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminSchoolApprovalsPage />
    </MemoryRouter>
  );
}

describe('AdminSchoolApprovalsPage & Approval Workflow', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.logAudit.mockReset();
    mocks.logAudit.mockResolvedValue(undefined);
    mocks.updateTenant.mockReset();
    mocks.updateTenant.mockResolvedValue(undefined);
    mocks.switchSchool.mockReset();
    mocks.refresh.mockReset();
    mocks.workspace = {
      isPlatformAdmin: true,
      schools: [],
      tenant: null,
      switchSchool: mocks.switchSchool,
      refresh: mocks.refresh,
    };
  });

  it('renders pipeline SLA metrics, separation-of-duties info, and approval queue', () => {
    renderPage();

    expect(screen.getByText('Review Queue')).toBeInTheDocument();
    expect(screen.getByText('Demo → Registration')).toBeInTheDocument();
    expect(screen.getByText('Reg → Approval SLA')).toBeInTheDocument();
    expect(screen.getByText('Provisioned & Active')).toBeInTheDocument();

    expect(screen.getByText('Kilimani Heritage School')).toBeInTheDocument();
    expect(screen.getByText('Eldoret Sunrise Academy')).toBeInTheDocument();
    expect(screen.getByText('Mombasa Coastal Academy')).toBeInTheDocument();
  });

  it('logs DOC_VIEWED when previewing a document and updates verification checklist', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    const row = screen.getByText('Kilimani Heritage School').closest('tr') as HTMLTableRowElement;
    await user.click(within(row).getByRole('button', { name: /Open review/i }));

    const dialog = await screen.findByRole('dialog', { name: /Kilimani Heritage School/i });
    const previewButtons = within(dialog).getAllByRole('button', { name: /^Preview$/i });
    await user.click(previewButtons[0]);

    // Inline document preview appears, close it to return to step
    expect(screen.getByText('Document preview')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close preview & return to step/i }));

    // Verify document view event logged
    const eventsAfterPreview = listApprovalEvents('school-appr-2001');
    expect(eventsAfterPreview.some((e) => e.action === 'DOC_VIEWED')).toBe(true);

    // Verify first document inside review dialog
    const reviewDialog = await screen.findByRole('dialog', { name: /Kilimani Heritage School/i });
    const verifyButtons = within(reviewDialog).getAllByRole('button', { name: /^Verify$/i });
    await user.click(verifyButtons[0]);

    await user.click(within(reviewDialog).getByRole('tab', { name: /Audit & Comms/i }));
    expect(within(reviewDialog).getByText(/Opened and inspected document/i)).toBeInTheDocument();
  }, 15000);

  it('enforces separation of duties for lead owners unless overridden by Platform Admin', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    // Switch acting reviewer to Dr. Sarah Lin (who is sales_owner on Kilimani Heritage School)
    await user.click(screen.getByRole('combobox', { name: /Acting reviewer/i }));
    await user.click(await screen.findByRole('option', { name: 'Dr. Sarah Lin' }));

    // Switch role to Platform Reviewer
    await user.click(screen.getByRole('combobox', { name: /Governance role/i }));
    await user.click(await screen.findByRole('option', { name: 'Platform reviewer' }));

    const row = screen.getByText('Kilimani Heritage School').closest('tr') as HTMLTableRowElement;
    await user.click(within(row).getByRole('button', { name: /Open review/i }));

    const dialog = await screen.findByRole('dialog', { name: /Kilimani Heritage School/i });
    expect(
      within(dialog).getByText(/Separation-of-duties control triggered/i)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: /Approve & provision/i })
    ).toBeDisabled();

    // Close and switch role back to Platform Admin
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Kilimani Heritage School/i })).not.toBeInTheDocument());

    await user.click(screen.getByRole('combobox', { name: /Governance role/i }));
    await user.click(await screen.findByRole('option', { name: 'Platform admin' }));

    await user.click(within(row).getByRole('button', { name: /Open review/i }));
    const adminDialog = await screen.findByRole('dialog', { name: /Kilimani Heritage School/i });
    const approveBtn = within(adminDialog).getByRole('button', { name: /Approve & provision/i });
    expect(approveBtn).toBeDisabled();

    await user.type(
      within(adminDialog).getByLabelText(/Platform Admin override justification/i),
      'Secondary verification reviewer is out of office; verified MOE cert directly.'
    );
    expect(approveBtn).toBeEnabled();
  }, 15000);

  it('requires a reason for Request info, pauses SLA clock, and runs idempotent provisioning on approval', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    const row = screen.getByText('Kilimani Heritage School').closest('tr') as HTMLTableRowElement;
    await user.click(within(row).getByRole('button', { name: /Open review/i }));
    const dialog = await screen.findByRole('dialog');

    // Request info without reason keeps status unchanged
    await user.click(within(dialog).getByRole('button', { name: /Request info/i }));
    expect(within(row).getByText('Registered')).toBeInTheDocument();

    // Provide reason & Request info
    await user.type(
      within(dialog).getByLabelText(/Decision reason/i),
      'Need clearer Principal stamp on the authorization letter.'
    );
    await user.click(within(dialog).getByRole('button', { name: /Request info/i }));
    expect(within(row).getByText('Info requested')).toBeInTheDocument();

    // Resubmit from school side
    resubmitSchoolApproval('school-appr-2001', {
      note: 'Uploaded high-res stamped authorization letter.',
      actor: 'Grace Muthoni',
    });
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Refresh/i }));

    const refreshedRow = screen
      .getByText('Kilimani Heritage School')
      .closest('tr') as HTMLTableRowElement;
    expect(within(refreshedRow).getByText('Resubmitted for review')).toBeInTheDocument();

    // Re-open, configure partial failure test on Provisioning tab, then approve
    await user.click(within(refreshedRow).getByRole('button', { name: /Open review/i }));
    const reviewDialog = await screen.findByRole('dialog');
    await user.click(within(reviewDialog).getByRole('tab', { name: /Provisioning Job/i }));

    await user.click(within(reviewDialog).getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /Test partial fail: Seed defaults/i }));

    await user.click(within(reviewDialog).getByRole('tab', { name: /6-Point Checklist/i }));
    await user.click(within(reviewDialog).getByRole('button', { name: /Approve & provision/i }));

    // Provisioning tab shows PARTIAL_FAILURE and Re-run button
    expect(await within(reviewDialog).findByText(/PARTIAL_FAILURE/i)).toBeInTheDocument();
    const rerunBtn = within(reviewDialog).getByRole('button', { name: /Re-run provisioning/i });
    await user.click(rerunBtn);

    expect(await within(reviewDialog).findByText(/Job status: COMPLETED/i)).toBeInTheDocument();
    expect(within(refreshedRow).getByText('Provisioned (trial)')).toBeInTheDocument();

    // Linked demo request should now be marked converted
    const linkedDemo = getDemoRequestById('demo-req-1001');
    expect(linkedDemo?.converted_at).toBeTruthy();
  }, 15000);

  it('manages single-use invites and Day 3 / Day 7 reminders in the Invites tab', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    await user.click(screen.getByRole('tab', { name: /Registration Invites/i }));
    expect(screen.getByText('INV-LAKEVIEW-2026')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Day 7 WhatsApp/i }));
    expect(screen.getByText(/Day 7 \(WHATSAPP\)/i)).toBeInTheDocument();
  });

  it('enforces Pending-Approval Mode gate and renders PendingApprovalBanner & guard notices', () => {
    const pendingTenant: Tenant = {
      id: 'pending-tenant-kilimani',
      name: 'Kilimani Heritage School',
      slug: 'kilimani-heritage-school',
      domain: null,
      school_type: 'MULTI_BRANCH',
      status: 'TRIAL',
      settings: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const gate = getTenantApprovalGate(pendingTenant);
    expect(gate.isPendingApproval).toBe(true);
    expect(gate.canPerform('SEND_PARENT_MESSAGES')).toBe(false);
    expect(gate.canPerform('COLLECT_PAYMENTS')).toBe(false);
    expect(gate.canPerform('ISSUE_REAL_INVOICES')).toBe(false);
    expect(gate.canPerform('IMPORT_REAL_STUDENTS')).toBe(false);
    expect(gate.canPerform('CREATE_PARENT_LOGINS')).toBe(false);

    mocks.workspace.tenant = pendingTenant;

    render(
      <MemoryRouter>
        <PendingApprovalBanner />
        <PendingApprovalGuardNotice action="COLLECT_PAYMENTS" />
      </MemoryRouter>
    );

    expect(screen.getByText('Pending-approval mode')).toBeInTheDocument();
    expect(screen.getByText('Live fee collection held')).toBeInTheDocument();

    const activeTenant: Tenant = {
      id: '10000001-0000-4000-8000-000000000001',
      name: 'Acacia Ridge Academy',
      slug: 'acacia-ridge',
      domain: 'acaciaridge.edu',
      school_type: 'MULTI_BRANCH',
      status: 'ACTIVE',
      settings: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const activeGate = getTenantApprovalGate(activeTenant);
    expect(activeGate.isPendingApproval).toBe(false);
    expect(activeGate.canPerform('COLLECT_PAYMENTS')).toBe(true);
  });
});
