import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { NotificationBell } from './NotificationBell';

function renderBell() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<NotificationBell />} />
        <Route path="/invoices" element={<div>Invoices Page</div>} />
        <Route path="/audit-logs" element={<div>Audit Logs Page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('NotificationBell', () => {
  it('opens the system alerts popover, filters unread items, and toggles read status', async () => {
    const user = userEvent.setup();
    renderBell();

    const trigger = screen.getByRole('button', { name: /system alerts \(4 unread\)/i });
    await user.click(trigger);

    const dialog = await screen.findByRole('dialog', { name: /system alerts/i });
    expect(within(dialog).getByText('4 unread of 5')).toBeInTheDocument();

    // Filter to Unread tab
    await user.click(within(dialog).getByRole('tab', { name: /Unread \(4\)/i }));
    expect(within(dialog).queryByText('Monthly compliance log archived')).not.toBeInTheDocument();

    // Mark first unread alert as read
    const readButtons = within(dialog).getAllByRole('button', { name: /mark as read/i });
    await user.click(readButtons[0]);

    expect(within(dialog).getByRole('tab', { name: /Unread \(3\)/i })).toBeInTheDocument();

    // Mark all read shows empty unread state and allows resetting back to All
    await user.click(within(dialog).getByRole('button', { name: /mark all read/i }));
    expect(within(dialog).getByText('No unread alerts')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /show all alerts/i }));
    expect(within(dialog).getByText('Monthly compliance log archived')).toBeInTheDocument();

    // Escape closes dialog and returns focus to trigger
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('marks an alert as read and navigates when clicking an alert link', async () => {
    const user = userEvent.setup();
    renderBell();

    await user.click(screen.getByRole('button', { name: /system alerts \(4 unread\)/i }));
    const dialog = await screen.findByRole('dialog', { name: /system alerts/i });

    await user.click(within(dialog).getByRole('link', { name: /overdue fee invoices flagged/i }));
    expect(await screen.findByText('Invoices Page')).toBeInTheDocument();
  });
});
