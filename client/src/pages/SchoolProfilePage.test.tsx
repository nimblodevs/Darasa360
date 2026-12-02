import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  updateTenant: vi.fn(),
  updateBranch: vi.fn(),
  createBranch: vi.fn(),
  logAudit: vi.fn(),
  switchSchool: vi.fn(),
  refresh: vi.fn(),
  workspace: {
    loading: false,
    isPlatformAdmin: true,
    can: () => true,
    tenant: {
      id: 'ten-1',
      name: 'Riverside International School',
      slug: 'riverside-international-school',
      domain: 'riverside-intl.edu',
      status: 'ACTIVE' as const,
      school_type: 'MULTI_BRANCH' as const,
      settings: {
        schoolCode: 'SCH-RIS01',
        schoolNemisNo: 'NEMIS-47291',
        schoolKraPin: 'P051948201K',
        schoolMotto: 'Striving for Excellence in Every Learner',
        visionStatement: 'To nurture curious global citizens.',
        missionStatement: 'Delivering holistic education across campuses.',
        officialPhone: '+254 712 345 678',
        schoolEmail: 'info@riverside-intl.edu',
        website: 'https://riverside-intl.edu',
        headOfficeAddress: '14 Riverside Drive, Westlands',
        ownershipType: 'private',
        ownerships: [
          {
            id: 'own-1',
            isPrimary: true,
            ownershipType: 'private',
            schoolAdminName: 'Amina Ochieng',
            schoolAdminEmail: 'admin@riverside-intl.edu',
            schoolAdminMobile: '+254 712 345 678',
            alternativeMobile: '',
          },
        ],
        documents: [
          {
            id: 'doc-reg-1',
            key: 'registrationCertificate',
            label: 'School Registration Certificate',
            originalName: 'riverside-registration.pdf',
            mimeType: 'application/pdf',
            size: 12000,
            url: '',
          },
        ],
      },
      created_at: '2026-01-10T08:00:00.000Z',
      updated_at: '2026-01-10T08:00:00.000Z',
    },
    branches: [
      {
        id: 'br-1',
        tenant_id: 'ten-1',
        name: 'Main Campus',
        code: 'BR-01',
        timezone: 'Africa/Nairobi',
        currency: 'KES',
        address: {
          city: 'Nairobi',
          line1: '14 Riverside Drive',
          county: 'Nairobi',
          subCounty: 'Westlands',
          ward: 'Kitisuru',
          area: 'Riverside',
          latitude: '-1.2697',
          longitude: '36.8018',
          nearestLandmark: 'Riverside Square',
          branchAdminTitle: 'PRINCIPAL',
          branchAdminName: 'Amina Ochieng',
          branchAdminEmail: 'admin@riverside-intl.edu',
          branchAdminMobile: '+254 712 345 678',
          branchAdminAlternativeMobile: '',
        },
        is_active: true,
        created_at: '2026-01-10T08:00:00.000Z',
        updated_at: '2026-01-10T08:00:00.000Z',
      },
    ],
    profiles: [
      {
        id: 'usr-1',
        tenant_id: 'ten-1',
        email: 'admin@riverside-intl.edu',
        first_name: 'Amina',
        last_name: 'Ochieng',
        role: 'admin' as const,
        is_platform_admin: true,
        is_active: true,
        last_login_at: null,
        created_at: '2026-01-10T08:00:00.000Z',
        updated_at: '2026-01-10T08:00:00.000Z',
      },
    ],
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
  updateTenant: mocks.updateTenant,
  updateBranch: mocks.updateBranch,
  createBranch: mocks.createBranch,
  logAudit: mocks.logAudit,
}));

import SchoolProfilePage from './SchoolProfilePage';

function renderProfile(initialPath = '/school-profile') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/school-profile" element={<SchoolProfilePage />} />
        <Route path="/schools" element={<div>Schools directory</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('SchoolProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateTenant.mockResolvedValue(undefined);
    mocks.updateBranch.mockResolvedValue(undefined);
    mocks.createBranch.mockResolvedValue(undefined);
    mocks.logAudit.mockResolvedValue(undefined);
    mocks.switchSchool.mockResolvedValue(undefined);
    mocks.refresh.mockResolvedValue(undefined);
  });

  it('displays school profile details and saves updates in edit mode', async () => {
    const user = userEvent.setup();
    renderProfile('/school-profile');

    expect(screen.getAllByText('Riverside International School').length).toBeGreaterThan(0);
    expect(screen.getByText('Striving for Excellence in Every Learner')).toBeInTheDocument();
    expect(screen.getByText('SCH-RIS01')).toBeInTheDocument();
    expect(screen.getByText('NEMIS-47291')).toBeInTheDocument();
    expect(screen.getByText(/riverside-registration\.pdf/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /edit school profile/i }));

    const mottoInput = await screen.findByLabelText(/school motto/i);
    await user.clear(mottoInput);
    await user.type(mottoInput, 'Calm Excellence Always');

    expect(screen.getByText(/you have unsaved changes/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mocks.updateTenant).toHaveBeenCalledWith(
        'ten-1',
        expect.objectContaining({
          settings: expect.objectContaining({
            schoolMotto: 'Calm Excellence Always',
          }),
        })
      );
    });
    expect(mocks.updateBranch).toHaveBeenCalled();
  });

  it('keeps the edit header sticky and scrolls #edit-locations into view when opened with hash', () => {
    const scrollIntoViewMock = vi.fn();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    try {
      renderProfile('/school-profile?mode=edit#edit-locations');

      const headerSection = screen.getByRole('region', {
        name: /edit school profile header/i,
      });
      expect(headerSection.className).toContain('sticky');
      expect(headerSection.className).toContain('z-20');

      const locationsCard = document.getElementById('edit-locations');
      expect(locationsCard).not.toBeNull();
      expect(locationsCard?.className).toContain('scroll-mt-');
      expect(scrollIntoViewMock).toHaveBeenCalledWith({ block: 'start' });
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });
});
