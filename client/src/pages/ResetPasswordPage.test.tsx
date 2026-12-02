import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResetPasswordPage from './ResetPasswordPage';

const mockUpdatePassword = vi.fn();
let mockSession: { user: { id: string } } | null = { user: { id: 'user-1' } };
let mockLoading = false;

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    session: mockSession,
    loading: mockLoading,
    updatePassword: mockUpdatePassword,
  }),
}));

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    mockUpdatePassword.mockReset();
    mockUpdatePassword.mockResolvedValue(undefined);
    mockSession = { user: { id: 'user-1' } };
    mockLoading = false;
  });

  it('shows an expired-link notice when there is no recovery session', () => {
    mockSession = null;
    render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/This recovery link is invalid or has expired/i)
    ).toBeInTheDocument();
  });

  it('validates password length and confirmation match before updating', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('New password'), 'short');
    await user.type(screen.getByLabelText('Confirm new password'), 'other');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(
      await screen.findByText('Password must be at least 8 characters long.')
    ).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(mockUpdatePassword).not.toHaveBeenCalled();
  });

  it('calls updatePassword when passwords are valid and match', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('New password'), 'newStrongPass123');
    await user.type(screen.getByLabelText('Confirm new password'), 'newStrongPass123');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => {
      expect(mockUpdatePassword).toHaveBeenCalledWith('newStrongPass123');
    });
  });

  it('prevents pasting into the confirm new password field', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    const confirmInput = screen.getByLabelText('Confirm new password') as HTMLInputElement;
    await user.click(confirmInput);
    await user.paste('pastedSecret123');

    expect(confirmInput.value).toBe('');
  });
});
