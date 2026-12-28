import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  onboardSchool: vi.fn(),
  refresh: vi.fn(),
  workspace: {
    isAdmin: true,
    isPlatformAdmin: true,
  },
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    ...mocks.workspace,
    refresh: mocks.refresh,
  }),
}));

vi.mock('@/lib/api', () => ({
  onboardSchool: mocks.onboardSchool,
}));

import OnboardSchoolPage from './OnboardSchoolPage';

function renderPage(initialEntry: string | { pathname: string; search?: string; state?: unknown } = '/onboard') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/onboard" element={<OnboardSchoolPage />} />
        <Route path="/schools" element={<div>Schools directory page</div>} />
        <Route path="/school-profile" element={<div>School profile page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('OnboardSchoolPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspace.isPlatformAdmin = true;
    mocks.onboardSchool.mockResolvedValue({
      tenant_id: 'ten-new',
      tenant_name: 'Savannah Crest Academy',
      slug: 'savannah-crest-academy',
      school_type: 'STANDALONE',
      branch_count: 1,
      admin_email: 'head@savannah.ac.ke',
    });
    mocks.refresh.mockResolvedValue(undefined);
  });

  it('completes the 5-step school onboarding wizard and submits via onboardSchool', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage('/onboard');

    // Step 1: School information
    await user.type(screen.getByLabelText(/school name/i), 'Savannah Crest Academy');
    expect((screen.getByLabelText(/school slug/i) as HTMLInputElement).value).toBe(
      'savannah-crest-academy'
    );
    await user.type(screen.getByLabelText(/school motto/i), 'Wisdom and Courage');
    await user.type(screen.getByLabelText(/vision statement/i), 'Leading holistic learning in Kenya.');
    await user.type(
      screen.getByLabelText(/mission statement/i),
      'Cultivating excellence across academics and character.'
    );
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 2: Location details
    expect(await screen.findByLabelText(/^county$/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^county$/i), 'Nairobi');
    await user.type(screen.getByLabelText(/sub county/i), 'Langata');
    await user.type(screen.getByLabelText(/^ward/i), 'Karen');
    await user.type(screen.getByLabelText(/^area/i), 'Karen Hardy');
    await user.type(screen.getByLabelText(/latitude/i), '-1.3345');
    await user.type(screen.getByLabelText(/longitude/i), '36.7312');
    await user.type(screen.getByLabelText(/nearest landmark/i), 'Giraffe Centre');
    await user.type(screen.getByLabelText(/branch admin name/i), 'Grace Njoroge');
    await user.type(screen.getByLabelText(/branch admin email/i), 'branch@savannah.ac.ke');
    await user.type(screen.getByLabelText(/branch admin mobile/i), '+254712345678');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 3: Documents (verify required validation then upload both required files)
    expect(await screen.findByText(/school registration certificate/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /continue/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /school registration certificate and fire safety certificate/i
    );

    const regFile = new File(['reg'], 'registration.pdf', { type: 'application/pdf' });
    const fireFile = new File(['fire'], 'fire-safety.pdf', { type: 'application/pdf' });
    const regInput = document.getElementById('wizard-doc-registrationCertificate') as HTMLInputElement;
    const fireInput = document.getElementById('wizard-doc-fireSafetyCertificate') as HTMLInputElement;
    await user.upload(regInput, regFile);
    expect(await screen.findByText('registration.pdf')).toBeInTheDocument();
    await user.upload(fireInput, fireFile);
    expect(await screen.findByText('fire-safety.pdf')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 4: Contact & primary administrator
    expect(await screen.findByLabelText(/official phone number/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/official phone number/i), '+254711223344');
    await user.type(screen.getByLabelText(/school email/i), 'info@savannah.ac.ke');
    await user.type(screen.getByLabelText(/administrator full name/i), 'James Kariuki');
    await user.type(screen.getByLabelText(/administrator email/i), 'head@savannah.ac.ke');
    await user.type(screen.getByLabelText(/administrator mobile/i), '+254711223344');
    await user.type(screen.getByLabelText(/^password$/i), 'Secret1234!');
    await user.type(screen.getByLabelText(/confirm password/i), 'Secret1234!');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 5: Review and submit
    const confirmCheckbox = await screen.findByLabelText(/i confirm that all school details/i);
    await user.click(confirmCheckbox);
    await user.click(screen.getByRole('button', { name: /submit onboarding/i }));

    await waitFor(() => {
      expect(mocks.onboardSchool).toHaveBeenCalledTimes(1);
    });
    expect(mocks.onboardSchool).toHaveBeenCalledWith(
      expect.objectContaining({
        school: expect.objectContaining({
          name: 'Savannah Crest Academy',
          slug: 'savannah-crest-academy',
          school_type: 'STANDALONE',
          settings: expect.objectContaining({
            schoolMotto: 'Wisdom and Courage',
            officialPhone: '+254711223344',
            schoolEmail: 'info@savannah.ac.ke',
          }),
        }),
        admin: {
          first_name: 'James',
          last_name: 'Kariuki',
          email: 'head@savannah.ac.ke',
          password: 'Secret1234!',
        },
      })
    );
    expect(await screen.findByText(/onboarding complete/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view school profile/i })).toHaveAttribute(
      'href',
      '/school-profile?schoolId=ten-new'
    );
  }, 25000);

  it('restricts onboarding to platform administrators', () => {
    mocks.workspace.isPlatformAdmin = false;
    renderPage('/onboard');
    expect(screen.getByText(/platform administrator access required/i)).toBeInTheDocument();
  });

  it('uses and locks the demo request school name and auto-generates school code from demoRequestId', async () => {
    const user = userEvent.setup({ delay: null });
    window.localStorage.clear();

    renderPage('/onboard?demoRequestId=demo-req-1003');

    const schoolNameInput = screen.getByLabelText(/school name/i) as HTMLInputElement;
    expect(schoolNameInput.value).toBe('Lakeview International Academy');
    expect(schoolNameInput).toHaveAttribute('readonly');

    const schoolCodeInput = screen.getByLabelText(/^school code/i) as HTMLInputElement;
    expect(schoolCodeInput.value).toMatch(/^SCH-LIA\d{2,}$/);

    // Complete remaining required fields in Step 1 and verify we can continue without editing school name
    await user.type(screen.getByLabelText(/school motto/i), 'Excellence Through Knowledge');
    await user.type(screen.getByLabelText(/vision statement/i), 'Inspiring lifelong learners.');
    await user.type(screen.getByLabelText(/mission statement/i), 'Delivering holistic education.');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    expect(await screen.findByLabelText(/^county$/i)).toBeInTheDocument();
  });

  it('returns to the exact onboarding step with uploaded documents intact when closing document preview', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage('/onboard');

    // Step 1: School information
    await user.type(screen.getByLabelText(/school name/i), 'Savannah Crest Academy');
    await user.type(screen.getByLabelText(/school motto/i), 'Wisdom and Courage');
    await user.type(screen.getByLabelText(/vision statement/i), 'Leading holistic learning in Kenya.');
    await user.type(
      screen.getByLabelText(/mission statement/i),
      'Cultivating excellence across academics and character.'
    );
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 2: Location details
    expect(await screen.findByLabelText(/^county$/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^county$/i), 'Nairobi');
    await user.type(screen.getByLabelText(/sub county/i), 'Langata');
    await user.type(screen.getByLabelText(/^ward/i), 'Karen');
    await user.type(screen.getByLabelText(/^area/i), 'Karen Hardy');
    await user.type(screen.getByLabelText(/latitude/i), '-1.3345');
    await user.type(screen.getByLabelText(/longitude/i), '36.7312');
    await user.type(screen.getByLabelText(/nearest landmark/i), 'Giraffe Centre');
    await user.type(screen.getByLabelText(/branch admin name/i), 'Grace Njoroge');
    await user.type(screen.getByLabelText(/branch admin email/i), 'branch@savannah.ac.ke');
    await user.type(screen.getByLabelText(/branch admin mobile/i), '+254712345678');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 3: Documents — upload image file and preview it
    expect(await screen.findByText(/school registration certificate/i)).toBeInTheDocument();
    const regImg = new File(['png-bytes'], 'registration-cert.png', { type: 'image/png' });
    const fireImg = new File(['png-bytes'], 'fire-safety.png', { type: 'image/png' });
    const regInput = document.getElementById('wizard-doc-registrationCertificate') as HTMLInputElement;
    const fireInput = document.getElementById('wizard-doc-fireSafetyCertificate') as HTMLInputElement;
    await user.upload(regInput, regImg);
    expect(await screen.findByText('registration-cert.png')).toBeInTheDocument();
    await user.upload(fireInput, fireImg);
    expect(await screen.findByText('fire-safety.png')).toBeInTheDocument();

    // Open preview from School documents step and close it
    await user.click(
      screen.getByRole('button', { name: /preview school registration certificate/i })
    );
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'registration-cert.png' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /close document preview/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Should remain on School documents step with uploaded documents intact and continue forward
    expect(screen.getByRole('heading', { name: /school documents/i })).toBeInTheDocument();
    expect(screen.getByText('registration-cert.png')).toBeInTheDocument();
    expect(screen.getByText('fire-safety.png')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 4: Contact & primary administrator
    expect(await screen.findByLabelText(/official phone number/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/official phone number/i), '+254711223344');
    await user.type(screen.getByLabelText(/school email/i), 'info@savannah.ac.ke');
    await user.type(screen.getByLabelText(/administrator full name/i), 'James Kariuki');
    await user.type(screen.getByLabelText(/administrator email/i), 'head@savannah.ac.ke');
    await user.type(screen.getByLabelText(/administrator mobile/i), '+254711223344');
    await user.type(screen.getByLabelText(/^password$/i), 'Secret1234!');
    await user.type(screen.getByLabelText(/confirm password/i), 'Secret1234!');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 5: Review step — preview document and close, remaining on Review step
    expect(
      await screen.findByRole('heading', { name: /review and approval submission/i })
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /preview fire safety certificate/i })
    );
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close document preview/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole('heading', { name: /review and approval submission/i })
    ).toBeInTheDocument();
  }, 25000);
});
