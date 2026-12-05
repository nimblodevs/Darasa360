import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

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

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: {
      id: 'admin-1',
      first_name: 'Amara',
      last_name: 'Wanjiku',
      email: 'amara@darasa360.app',
    },
  }),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    isPlatformAdmin: true,
  }),
}));

import AdminRegistrationInvitesPage from './AdminRegistrationInvitesPage';

describe('AdminRegistrationInvitesPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('lists registration invites and dispatches Day 3 / Day 7 reminders', async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <MemoryRouter>
        <AdminRegistrationInvitesPage />
      </MemoryRouter>
    );

    expect(screen.getByText('INV-LAKEVIEW-2026')).toBeInTheDocument();
    expect(screen.getByText('INV-KILIMANI-2026')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Day 7 WA/i }));
    expect(screen.getByText(/Day 7 \(WHATSAPP\)/i)).toBeInTheDocument();
  });
});
