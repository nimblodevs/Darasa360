import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SchoolRegistrationPage from './SchoolRegistrationPage';
import { validateRegistrationInvite } from '@/lib/school-approvals';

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

function renderRegistration(initialEntry = '/register?token=INV-LAKEVIEW-2026') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/register" element={<SchoolRegistrationPage />} />
        <Route path="/demo/status" element={<div>Demo Status Page</div>} />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('SchoolRegistrationPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('validates a single-use invite token, locks demo school name, verifies OTP contacts & docs, and redeems token', async () => {
    const user = userEvent.setup({ delay: null });
    renderRegistration('/register?token=INV-LAKEVIEW-2026');

    expect(screen.getByText(/Valid single-use invite for/i)).toBeInTheDocument();

    const schoolNameInput = screen.getByLabelText(/Official school name/i) as HTMLInputElement;
    expect(schoolNameInput.value).toBe('Lakeview International Academy');
    expect(schoolNameInput).toHaveAttribute('readonly');

    await user.type(
      screen.getByLabelText(/Ministry of Education \/ NEMIS/i),
      'MOE/KSM/PR/77412'
    );
    await user.type(
      screen.getByLabelText(/Physical street \/ estate address/i),
      'Milimani Road, Kisumu'
    );

    // Email OTP verification
    await user.click(screen.getByRole('button', { name: /Send email OTP/i }));
    await user.type(screen.getByLabelText(/6-digit email OTP/i), '482910');
    await user.click(screen.getByRole('button', { name: /Verify email OTP/i }));
    expect(screen.getByText('Email verified')).toBeInTheDocument();

    // Phone OTP verification
    await user.click(screen.getByRole('button', { name: /Send phone OTP/i }));
    await user.type(screen.getByLabelText(/6-digit SMS OTP/i), '739104');
    await user.click(screen.getByRole('button', { name: /Verify phone OTP/i }));
    expect(screen.getByText('Phone verified')).toBeInTheDocument();

    // Upload mandatory school registration proof & registrant proof
    const pngFile = new File(['dummy-png'], 'moe_cert.png', { type: 'image/png' });
    const authFile = new File(['dummy-auth'], 'principal_auth.png', { type: 'image/png' });

    const schoolFileInput = screen.getByLabelText(/Proof of school/i);
    await user.upload(schoolFileInput, pngFile);
    expect(await screen.findByText('moe_cert.png')).toBeInTheDocument();

    const registrantFileInput = screen.getByLabelText(/Proof of registrant/i);
    await user.upload(registrantFileInput, authFile);
    expect(await screen.findByText('principal_auth.png')).toBeInTheDocument();

    // Preview document and close back to the registration form
    const previewButtons = screen.getAllByRole('button', { name: /^Preview$/i });
    await user.click(previewButtons[0]);
    const closeBtns = await screen.findAllByRole('button', { name: /Close document preview/i });
    await user.click(closeBtns[closeBtns.length - 1]);
    expect(screen.getByRole('button', { name: /Submit school registration/i })).toBeInTheDocument();

    // Opt into Transport module and accept DPA + Terms
    await user.click(screen.getByLabelText('School Transport'));
    await user.click(screen.getByLabelText('Accept Terms and Data Processing Agreement'));

    await user.click(screen.getByRole('button', { name: /Submit school registration/i }));

    expect(
      await screen.findByText(/Lakeview International Academy is registered/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Unlocked immediately \(Pending-Approval Mode\)/i)
    ).toBeInTheDocument();

    // Single-use invite token should now evaluate as USED
    await waitFor(() => {
      expect(validateRegistrationInvite('INV-LAKEVIEW-2026').status).toBe('USED');
    });
  }, 15000);

  it('detects already redeemed single-use invite links', () => {
    renderRegistration('/register?token=INV-KILIMANI-2026');
    expect(
      screen.getByText(/This single-use registration link was already redeemed/i)
    ).toBeInTheDocument();
  });
});
