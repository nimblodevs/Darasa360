import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import BulkSmsHistoryPage from '@/pages/BulkSmsHistoryPage';
import BulkSmsPage from '@/pages/BulkSmsPage';
import BulkSmsSettingsPage from '@/pages/BulkSmsSettingsPage';
import {
  fetchBrilioSmsConfig,
  fetchBrilioSmsState,
  resolveBrilioSmsAudience,
  saveBrilioSmsConfig,
  sendBrilioBulkSms,
} from '@/lib/api';
import { localData } from '@/lib/local-data';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';

const mockWorkspaceValue = vi.hoisted(() => ({
  tenant: {
    id: '10000001-0000-4000-8000-000000000001',
    name: 'Acacia Ridge Academy',
    slug: 'acacia-ridge',
    domain: null,
    status: 'ACTIVE' as const,
    school_type: 'MULTI_BRANCH' as const,
    settings: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  branches: [],
  roles: [],
  assignments: [],
  profiles: [],
  schools: [],
  guardian: null,
  homeTenantId: '10000001-0000-4000-8000-000000000001',
  isPlatformAdmin: false,
  isAdmin: true,
  loading: false,
  currentBranchId: 'all',
  setCurrentBranchId: vi.fn(),
  allowedBranchIds: [],
  scopedBranches: [],
  permissions: ['dashboard', 'communications', 'invoices', 'finance', 'students'],
  can: () => true,
  canAction: () => true,
  canWallet: () => true,
  canPar: () => true,
  canManageTenantModule: () => true,
  branchName: () => 'All branches',
  switchSchool: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: () => true,
  useWorkspace: () => mockWorkspaceValue,
}));

describe('Brilio Technologies Bulk SMS Integration', () => {
  beforeAll(async () => {
    await localData.auth.signInWithPassword({
      email: 'admin@acaciaridge.edu',
      password: 'demo-password',
    });
  });

  it('saves school Sender ID configuration and validates 11-character Sender ID limit', async () => {
    await expect(
      saveBrilioSmsConfig({
        tenantId: TENANT_ID,
        senderId: 'TOOLONGSENDER12',
        defaultSmsType: 'transactional',
        savedContactGroups: [],
        isEnabled: true,
      })
    ).rejects.toThrow(/INVALID_SENDER_ID/i);

    const saved = await saveBrilioSmsConfig({
      tenantId: TENANT_ID,
      senderId: 'ACACIA',
      defaultSmsType: 'transactional',
      savedContactGroups: [{ id: 'grp_parents_all', name: 'Acacia All Parents' }],
      isEnabled: true,
    });

    expect(saved.config?.sender_id).toBe('ACACIA');
    const fetched = await fetchBrilioSmsConfig(TENANT_ID);
    expect(fetched.config?.sender_id).toBe('ACACIA');
  });

  it('auto-chunks direct sends exceeding 50 recipients and normalizes Kenyan phones', async () => {
    const recipients = Array.from({ length: 55 }, (_, i) =>
      `0712${String(100000 + i).slice(0, 6)}`
    );

    const res = await sendBrilioBulkSms({
      tenantId: TENANT_ID,
      campaignName: 'Overdue Fee Batch Test',
      audienceSource: 'CUSTOM_NUMBERS',
      sendPath: 'direct',
      smsType: 'transactional',
      senderId: 'ACACIA',
      message: 'Dear Parent, please clear your Term 2 invoice via Paybill.',
      recipients,
    });

    expect(res.totalRecipients).toBe(55);
    expect(res.campaign.batch_count).toBe(2);
    expect(res.batchIds).toHaveLength(2);
    expect(res.transactionIds).toHaveLength(2);
    expect(Number(res.costKes)).toBeGreaterThan(0);

    const state = await fetchBrilioSmsState(TENANT_ID);
    const campRecipients = state.recipients.filter((r) => r.campaign_id === res.campaign.id);
    expect(campRecipients).toHaveLength(55);
    expect(campRecipients[0].phone_number).toMatch(/^\+254/);
  });

  it('supports CSV file_upload and scheduled promotional contact_group_id dispatches', async () => {
    const csvRes = await sendBrilioBulkSms({
      tenantId: TENANT_ID,
      campaignName: 'CSV Upload Test',
      audienceSource: 'CSV_UPLOAD',
      sendPath: 'file_upload',
      smsType: 'transactional',
      senderId: 'ACACIA',
      message: 'School bus route 3 departs 15 minutes early today.',
      csvFileName: 'route3.csv',
      csvContent: 'name,phone\nAmina,0711223344\nBrian,+254722334455\n',
    });

    expect(csvRes.totalRecipients).toBe(2);
    expect(csvRes.campaign.send_path).toBe('file_upload');

    const groupRes = await sendBrilioBulkSms({
      tenantId: TENANT_ID,
      campaignName: 'Term Opening Promo',
      audienceSource: 'CONTACT_GROUP',
      sendPath: 'group',
      smsType: 'promotional',
      senderId: 'ACACIA',
      message: 'Term 3 opens Monday! Check portal for stationery list.',
      contactGroupId: 'grp_parents_all',
      schedule: true,
      date: '2026-12-20',
      sendTime: '08:00',
    });

    expect(groupRes.campaign.status).toBe('SCHEDULED');
    expect(groupRes.campaign.scheduled).toBe(true);
    expect(groupRes.campaign.contact_group_id).toBe('grp_parents_all');
  });

  it('resolves guardian audiences for overdue fee balances and all guardians', async () => {
    const allRes = await resolveBrilioSmsAudience({
      tenantId: TENANT_ID,
      audienceSource: 'ALL_GUARDIANS',
    });
    expect(allRes.totalRecipients).toBeGreaterThan(0);

    const overdueRes = await resolveBrilioSmsAudience({
      tenantId: TENANT_ID,
      audienceSource: 'OVERDUE_FEES',
    });
    expect(overdueRes.totalRecipients).toBeGreaterThan(0);
  });

  it('renders BulkSmsPage compose view and dispatches a live-simulated campaign from UI', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/communications/sms?audience=OVERDUE_FEES']}>
        <BulkSmsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Bulk SMS & Parent Alerts/i)).toBeInTheDocument();
    expect(await screen.findByDisplayValue('ACACIA')).toBeInTheDocument();

    const docsLink = screen.getByRole('link', { name: /Brilio API Docs/i });
    expect(docsLink).toHaveAttribute('href', 'https://developer.briliotechnologies.com/docs/overview');

    expect(screen.getByRole('link', { name: /Campaign History/i })).toHaveAttribute(
      'href',
      '/communications/sms/history'
    );
    expect(screen.getByRole('link', { name: /Sender ID & Groups/i })).toHaveAttribute(
      'href',
      '/communications/sms/settings'
    );

    const templateBtn = await screen.findByRole('button', { name: /Fee Balance Reminder/i });
    await user.click(templateBtn);

    const sendBtn = await screen.findByRole('button', { name: /Send Bulk SMS/i });
    await user.click(sendBtn);

    await waitFor(() => {
      expect(screen.getByText(/Latest Brilio Dispatch Receipt/i)).toBeInTheDocument();
    });
  });

  it("supports switching to Africa's Talking SDK gateway and inspecting split history/settings pages", async () => {
    const user = userEvent.setup();

    await expect(
      sendBrilioBulkSms({
        tenantId: TENANT_ID,
        provider: 'africastalking',
        audienceSource: 'CONTACT_GROUP',
        sendPath: 'group',
        smsType: 'transactional',
        senderId: 'ACACIA',
        contactGroupId: 'grp_parents_all',
        message: 'Group sends are Brilio-only.',
      })
    ).rejects.toThrow(/direct recipient sends/i);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/communications/sms?audience=OVERDUE_FEES']}>
        <BulkSmsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Bulk SMS & Parent Alerts/i)).toBeInTheDocument();

    const atProviderBtn = await screen.findByRole('button', { name: /Africa's Talking SDK/i });
    await user.click(atProviderBtn);

    expect(screen.getByText(/AT SDK \/version1\/messaging/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /CSV Upload/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Saved Group/i })).toBeDisabled();

    const templateBtn = await screen.findByRole('button', { name: /Fee Balance Reminder/i });
    await user.click(templateBtn);

    const sendBtn = await screen.findByRole('button', { name: /Send Bulk SMS/i });
    await user.click(sendBtn);

    await waitFor(() => {
      expect(screen.getByText(/Latest Africa's Talking Dispatch Receipt/i)).toBeInTheDocument();
    });

    unmount();

    const historyRender = render(
      <MemoryRouter initialEntries={['/communications/sms/history']}>
        <BulkSmsHistoryPage />
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: /SMS Campaign History/i })).toBeInTheDocument();
    expect((await screen.findAllByText(/Overdue & Unpaid Fee Balances/i)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/^Africa's Talking$/i)).toBeInTheDocument();
    historyRender.unmount();

    render(
      <MemoryRouter initialEntries={['/communications/sms/settings']}>
        <BulkSmsSettingsPage />
      </MemoryRouter>
    );
    expect(
      await screen.findByRole('heading', { name: /Sender ID & Contact Groups/i })
    ).toBeInTheDocument();
    expect(await screen.findByDisplayValue('ACACIA')).toBeInTheDocument();
    expect(await screen.findByText('Acacia All Parents')).toBeInTheDocument();
  });
});
