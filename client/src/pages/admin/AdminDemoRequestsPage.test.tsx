import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { SchoolDirectoryEntry } from '@/types/types';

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
  workspace: {
    isPlatformAdmin: true,
    schools: [] as SchoolDirectoryEntry[],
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
}));

import { updateDemoRequest } from '@/lib/demo-requests';
import AdminDemoRequestsPage from './AdminDemoRequestsPage';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/demo-requests']}>
      <Routes>
        <Route path="/admin/demo-requests" element={<AdminDemoRequestsPage />} />
        <Route path="/onboard" element={<div>Onboard school page</div>} />
        <Route path="/demo/status" element={<div>Demo status preview</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('AdminDemoRequestsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.logAudit.mockReset();
    mocks.logAudit.mockResolvedValue(undefined);
    mocks.workspace.isPlatformAdmin = true;
    mocks.workspace.schools = [];
  });

  it('renders all 5 pipeline stages and filters requests by stage', async () => {
    const user = userEvent.setup();
    renderPage();

    const pipelineRegion = screen.getByRole('region', { name: 'Demo approval pipeline stages' });
    expect(within(pipelineRegion).getByText('Pending review')).toBeInTheDocument();
    expect(within(pipelineRegion).getByText('Demo scheduled')).toBeInTheDocument();
    expect(within(pipelineRegion).getByText('Contacted')).toBeInTheDocument();
    expect(within(pipelineRegion).getByText('Approved')).toBeInTheDocument();
    expect(within(pipelineRegion).getByText('Declined')).toBeInTheDocument();

    expect(screen.getByRole('columnheader', { name: 'Application' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'School Name' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Applicant Details' })).toBeInTheDocument();

    expect(screen.getByText('Highland Preparatory School')).toBeInTheDocument();
    expect(screen.getByText('DEMO-2026-1041')).toBeInTheDocument();
    expect(screen.getByText('Beatrice Njoroge')).toBeInTheDocument();
    expect(screen.getByText("St. Mark's Senior Academy")).toBeInTheDocument();

    expect(screen.getByRole('combobox', { name: 'Filter by status' })).toBeInTheDocument();

    await user.click(within(pipelineRegion).getByRole('button', { name: /Contacted/i }));

    expect(screen.getByText("St. Mark's Senior Academy")).toBeInTheDocument();
    expect(screen.queryByText('Highland Preparatory School')).not.toBeInTheDocument();
  });

  it('opens modal directly from the displayed row action button and locks completed/current stages in dropdown', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.queryByRole('button', { name: /Manage/i })).not.toBeInTheDocument();

    const rowFor = (name: string) =>
      screen.getByText(name).closest('tr') as HTMLTableRowElement;

    // Pending review -> clicking "Schedule demo" opens modal with Demo scheduled selected in dropdown
    await user.click(within(rowFor('Highland Preparatory School')).getByRole('button', { name: /Schedule demo/i }));
    let dialog = await screen.findByRole('dialog');
    let stageSelect = within(dialog).getByRole('combobox', { name: /Next action \/ status/i });
    expect(stageSelect).toHaveTextContent(/02 · Demo scheduled/i);
    await user.click(stageSelect);
    expect(screen.getByRole('option', { name: /Pending review \(Current\)/i })).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    // Demo scheduled -> clicking "Mark contacted" opens modal with Contacted selected and earlier steps disabled
    await user.click(within(rowFor('Rift Valley Group of Schools')).getByRole('button', { name: /Mark contacted/i }));
    dialog = await screen.findByRole('dialog');
    stageSelect = within(dialog).getByRole('combobox', { name: /Next action \/ status/i });
    expect(stageSelect).toHaveTextContent(/03 · Contacted/i);
    await user.click(stageSelect);
    expect(screen.getByRole('option', { name: /Pending review \(Completed\)/i })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: /Demo scheduled \(Current\)/i })).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    // Contacted -> clicking "Approve" opens modal with Approved selected
    await user.click(within(rowFor("St. Mark's Senior Academy")).getByRole('button', { name: /^Approve$/i }));
    dialog = await screen.findByRole('dialog');
    stageSelect = within(dialog).getByRole('combobox', { name: /Next action \/ status/i });
    expect(stageSelect).toHaveTextContent(/04 · Approved/i);
  });

  it('enforces required fields in the modal and progresses forward through Approval to /onboard redirect', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    const getRow = () =>
      screen.getByText('Highland Preparatory School').closest('tr') as HTMLTableRowElement;

    // 1) Schedule demo: requires walkthrough notes
    await user.click(within(getRow()).getByRole('button', { name: /Schedule demo/i }));
    let dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: /Save & schedule demo/i }));
    expect(
      await within(dialog).findByText(/Provide walkthrough agenda or triage notes/i)
    ).toBeInTheDocument();

    await user.type(
      within(dialog).getByLabelText(/Walkthrough & triage notes/i),
      'Principal requested CBC & boarding walkthrough.'
    );
    await user.click(within(dialog).getByRole('button', { name: /Save & schedule demo/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(getRow()).getByText('Demo scheduled')).toBeInTheDocument();

    // 2) Mark contacted: requires outreach & contact log
    await user.click(within(getRow()).getByRole('button', { name: /Mark contacted/i }));
    dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: /Mark as contacted/i }));
    expect(
      await within(dialog).findByText(/Record outreach and call follow-up notes/i)
    ).toBeInTheDocument();

    await user.type(
      within(dialog).getByLabelText(/Outreach & contact log/i),
      'Walkthrough completed with Principal; ready to approve.'
    );
    await user.click(within(dialog).getByRole('button', { name: /Mark as contacted/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(getRow()).getByText('Contacted')).toBeInTheDocument();

    // 3) Approve via modal
    await user.click(within(getRow()).getByRole('button', { name: /^Approve$/i }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Approve request/i }));

    await waitFor(() => {
      expect(within(getRow()).getByText('Approved')).toBeInTheDocument();
    });

    // Approved row shows ONLY Onboard school and status link, and Onboard school redirects to /onboard
    const row = getRow();
    const onboardLink = within(row).getByRole('link', { name: /Onboard school/i });
    expect(
      within(row).getByRole('link', { name: 'Open status page for Highland Preparatory School' })
    ).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /Decline/i })).not.toBeInTheDocument();

    await user.click(onboardLink);
    expect(await screen.findByText('Onboard school page')).toBeInTheDocument();
  }, 15000);

  it('prevents direct backward workflow transitions and only allows returning via the Return action', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(() =>
      updateDemoRequest('demo-req-1005', { status: 'DEMO_SCHEDULED' })
    ).toThrow(/Cannot move backward/i);

    expect(() =>
      updateDemoRequest('demo-req-1005', { status: 'PENDING' })
    ).toThrow(/Return action/i);

    const getRow = () =>
      screen.getByText('Test Inquiry Academy').closest('tr') as HTMLTableRowElement;

    await user.click(within(getRow()).getByRole('button', { name: /Return to review/i }));

    const confirmBtn = screen.getByRole('button', { name: 'Return to pending review' });
    expect(confirmBtn).toBeDisabled();

    await user.type(
      screen.getByLabelText(/Resubmission review note/i),
      'Applicant updated to official school domain email.'
    );
    expect(confirmBtn).toBeEnabled();
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(within(getRow()).getByText('Pending resubmission review')).toBeInTheDocument();
    });
  });

  it('replaces actions with a read-only View button once an approved school passes school approval and is active', async () => {
    const user = userEvent.setup();

    window.localStorage.setItem(
      'darasa360.school_approvals.v1',
      JSON.stringify([
        {
          id: 'appr-lakeview',
          tenant_id: 'ten-lakeview',
          school_name: 'Lakeview International Academy',
          school_slug: 'lakeview-international',
          school_code: 'SCH-LIA-2026',
          school_type: 'MULTI_BRANCH',
          requested_status: 'ACTIVE',
          branch_count: 2,
          admin_name: 'Miriam Achieng',
          admin_email: 'director@lakeviewacademy.edu',
          official_phone: '+254700000000',
          school_email: 'director@lakeviewacademy.edu',
          county: 'Kisumu',
          documents_count: 2,
          document_names: ['Cert.pdf'],
          status: 'APPROVED',
          reviewer_name: 'Amara Wanjiku',
          review_notes: 'Activated',
          rejection_reason: null,
          submitted_by: 'Amara Wanjiku',
          submitted_at: new Date().toISOString(),
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ])
    );

    mocks.workspace.schools = [
      {
        school_id: 'ten-lakeview',
        school_name: 'Lakeview International Academy',
        school_slug: 'lakeview-international',
        school_domain: 'lakeviewacademy.edu',
        school_status: 'ACTIVE',
        structure: 'MULTI_BRANCH',
        onboarded_at: new Date().toISOString(),
        branch_count: 2,
        active_branch_count: 2,
        admin_count: 1,
        student_count: 0,
      },
    ];

    renderPage();

    const row = screen.getByText('Lakeview International Academy').closest('tr') as HTMLTableRowElement;
    expect(within(row).getByText('School active')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /View/i })).toBeInTheDocument();
    expect(within(row).queryByRole('link', { name: /Onboard school/i })).not.toBeInTheDocument();
    expect(
      within(row).queryByRole('link', { name: /Open status page for Lakeview International Academy/i })
    ).not.toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: /View/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Lakeview International Academy')).toBeInTheDocument();
    expect(within(dialog).getByText('Miriam Achieng')).toBeInTheDocument();
    expect(within(dialog).getByText('director@lakeviewacademy.edu')).toBeInTheDocument();

    const closeButtons = within(dialog).getAllByRole('button', { name: 'Close' });
    await user.click(closeButtons[0]);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('requires a reason to decline a request', async () => {
    const user = userEvent.setup();
    renderPage();

    const getRow = () =>
      screen.getByText('Highland Preparatory School').closest('tr') as HTMLTableRowElement;

    await user.click(
      within(getRow()).getByRole('button', { name: 'Decline Highland Preparatory School' })
    );

    const confirmBtn = screen.getByRole('button', { name: 'Decline request' });
    expect(confirmBtn).toBeDisabled();

    await user.type(
      screen.getByLabelText(/Reason for declining/i),
      'Duplicate submission from school branch.'
    );
    expect(confirmBtn).toBeEnabled();
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(within(getRow()).getByText('Declined')).toBeInTheDocument();
    });
    expect(within(getRow()).getByText('Duplicate submission from school branch.')).toBeInTheDocument();
  });

  it('normalizes legacy UNDER_REVIEW records from localStorage to Demo scheduled', () => {
    window.localStorage.setItem(
      'darasa360.demo_requests.v1',
      JSON.stringify([
        {
          id: 'legacy-1',
          reference_code: 'DEMO-2026-0999',
          first_name: 'John',
          last_name: 'Kamau',
          email: 'j.kamau@legacy.ac.ke',
          school_name: 'Legacy High School',
          role_title: 'Principal',
          status: 'UNDER_REVIEW',
          assigned_specialist: 'Dr. Sarah Lin',
          review_notes: null,
          rejection_reason: null,
          scheduled_for: null,
          reviewed_by: null,
          reviewed_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ])
    );

    renderPage();

    const row = screen.getByText('Legacy High School').closest('tr') as HTMLTableRowElement;
    expect(within(row).getByText('Demo scheduled')).toBeInTheDocument();
  });
});
