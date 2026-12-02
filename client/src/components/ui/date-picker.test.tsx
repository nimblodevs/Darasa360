import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DatePicker } from './date-picker';

describe('DatePicker', () => {
  it('opens calendar dialog, selects a date, and clears it', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <DatePicker
        label="Date of birth"
        defaultValue="2026-05-10"
        onChange={handleChange}
      />
    );

    const trigger = screen.getByRole('button', { name: /Date of birth/i });
    await user.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Date of birth calendar' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /May 15, 2026/i }));
    expect(handleChange).toHaveBeenCalledWith('2026-05-15');
    expect(
      screen.queryByRole('dialog', { name: 'Date of birth calendar' })
    ).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Clear date' }));
    expect(handleChange).toHaveBeenLastCalledWith('');
  });
});
