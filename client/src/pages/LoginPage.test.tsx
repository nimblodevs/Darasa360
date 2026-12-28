import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './LoginPage';

const mockSignIn = vi.fn();
const mockSignUp = vi.fn();
const mockSendPasswordReset = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    signUp: mockSignUp,
    sendPasswordReset: mockSendPasswordReset,
  }),
}));

function renderLoginPage() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    mockSignUp.mockReset();
    mockSendPasswordReset.mockReset();
  });

  it('shows React Hook Form + Zod validation errors when submitting an empty sign-in form', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('submits valid credentials, supports password visibility toggle, and surfaces server errors', async () => {
    const user = userEvent.setup();
    mockSignIn.mockRejectedValueOnce(new Error('Invalid login credentials'));
    renderLoginPage();

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.type(screen.getByLabelText('Email address'), 'admin@school.edu');
    await user.type(passwordInput, 'secret123');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith('admin@school.edu', 'secret123');
    });
    expect(await screen.findByText('Invalid login credentials')).toBeInTheDocument();
  });

  it('shows clear loading feedback while signing in', async () => {
    const user = userEvent.setup();
    let resolveSignIn: (() => void) | undefined;
    mockSignIn.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveSignIn = resolve;
        })
    );
    renderLoginPage();

    await user.type(screen.getByLabelText('Email address'), 'admin@school.edu');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    const loadingButton = await screen.findByRole('button', { name: 'Signing you in…' });
    expect(loadingButton).toBeDisabled();
    expect(loadingButton).toHaveAttribute('aria-busy', 'true');

    resolveSignIn?.();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
    });
  });

  it('switches to Book demo mode and validates request fields', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(screen.getByRole('button', { name: 'Book a live demo' }));

    const regPassword = screen.getByLabelText('Password');
    const regConfirm = screen.getByLabelText('Confirm password');
    expect(regPassword).toHaveAttribute('type', 'password');
    expect(regConfirm).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    await user.click(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(regPassword).toHaveAttribute('type', 'text');
    expect(regConfirm).toHaveAttribute('type', 'text');

    await user.type(screen.getByLabelText('First name'), 'Amina');
    await user.type(screen.getByLabelText('Last name'), 'Okoro');
    await user.type(screen.getByLabelText('Work email address'), 'amina@school.edu');
    await user.type(screen.getByLabelText('School / Institution name'), 'Amina Academy');
    await user.type(screen.getByLabelText('Role / Title (e.g., Principal, Bursar)'), 'Principal');
    await user.type(regPassword, 'password123');
    await user.type(regConfirm, 'different123');
    await user.click(screen.getByRole('button', { name: 'Request live demo' }));

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
  });

  it('switches to Forgot password mode, sends reset link, and shows confirmation', async () => {
    const user = userEvent.setup();
    mockSendPasswordReset.mockResolvedValueOnce(undefined);
    renderLoginPage();

    await user.type(screen.getByLabelText('Email address'), 'staff@school.edu');
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));

    expect(screen.getByRole('heading', { name: 'Reset password.' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => {
      expect(mockSendPasswordReset).toHaveBeenCalledWith('staff@school.edu');
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      /Password reset was simulated for staff@school\.edu\. No email was sent in the local demo/i
    );
  });
});
