import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  fetchProfile: vi.fn(),
  fetchTenant: vi.fn(),
  touchLastLogin: vi.fn(),
}));

vi.mock('@/lib/local-data', () => ({
  localData: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: mocks.onAuthStateChange,
      signInWithPassword: mocks.signInWithPassword,
      signOut: mocks.signOut,
    },
  },
}));

vi.mock('@/lib/api', () => ({
  fetchProfile: mocks.fetchProfile,
  fetchTenant: mocks.fetchTenant,
  touchLastLogin: mocks.touchLastLogin,
}));

import { useState } from 'react';
import { AuthProvider, useAuth } from './AuthContext';

function TestConsumer() {
  const { signIn, profile, loading } = useAuth();
  const [authError, setAuthError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signIn('user@school.edu', 'password123');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in');
    }
  };

  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="profile">{profile?.email ?? 'none'}</span>
      <span data-testid="auth-error">{authError ?? 'none'}</span>
      <button type="button" onClick={() => void handleSignIn()}>
        Sign In
      </button>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    mocks.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.touchLastLogin.mockResolvedValue(undefined);
    mocks.fetchTenant.mockResolvedValue({ status: 'ACTIVE' });
  });

  it('signs in with password and loads active profile', async () => {
    const user = userEvent.setup();
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'user@school.edu' }, session: { user: { id: 'user-1' } } },
      error: null,
    });
    mocks.fetchProfile.mockResolvedValue({
      id: 'user-1',
      tenant_id: 'ten-1',
      email: 'user@school.edu',
      first_name: 'Amara',
      last_name: 'Wanjiku',
      role: 'admin',
      is_platform_admin: false,
      is_active: true,
      last_login_at: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });

    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(mocks.signInWithPassword).toHaveBeenCalledWith({
        email: 'user@school.edu',
        password: 'password123',
      });
      expect(screen.getByTestId('profile')).toHaveTextContent('user@school.edu');
    });
  });

  it('rejects sessions for deactivated profiles and signs out', async () => {
    const user = userEvent.setup();
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: { id: 'user-inactive', email: 'inactive@school.edu' }, session: null },
      error: null,
    });
    mocks.fetchProfile.mockResolvedValue({
      id: 'user-inactive',
      tenant_id: 'ten-1',
      email: 'inactive@school.edu',
      first_name: 'Inactive',
      last_name: 'User',
      role: 'user',
      is_platform_admin: false,
      is_active: false,
      last_login_at: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });

    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(mocks.signOut).toHaveBeenCalled();
      expect(screen.getByTestId('auth-error')).toHaveTextContent(
        'This account has been deactivated. Contact your administrator.'
      );
    });
    expect(screen.getByTestId('profile')).toHaveTextContent('none');
  });
});
