import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { describe, expect, it, vi } from 'vitest';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { FORM_SHAKE_CLASS, failFormValidation, initGlobalFormShake } from './form-shake';

const mockToastError = vi.hoisted(() => vi.fn());

vi.mock('sonner', () => ({
  toast: {
    error: mockToastError,
    success: vi.fn(),
  },
}));

const testSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.'),
});

function RhfTestForm({ onValid = vi.fn() }: { onValid?: () => void }) {
  const form = useForm<{ title: string }>({
    resolver: zodResolver(testSchema),
    mode: 'onTouched',
    defaultValues: { title: '' },
  });

  return (
    <Form {...form}>
      <form aria-label="RHF test form" onSubmit={form.handleSubmit(onValid)} noValidate>
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Submit RHF</Button>
      </form>
    </Form>
  );
}

describe('form-shake', () => {
  it('shakes a React Hook Form on invalid submission and clears after animationend', async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    render(<RhfTestForm onValid={onValid} />);

    const form = screen.getByRole('form', { name: 'RHF test form' });
    expect(form).not.toHaveClass(FORM_SHAKE_CLASS);

    await user.click(screen.getByRole('button', { name: 'Submit RHF' }));

    expect(await screen.findByText('Title is required.')).toBeInTheDocument();
    expect(form).toHaveClass(FORM_SHAKE_CLASS);
    expect(onValid).not.toHaveBeenCalled();

    fireEvent.animationEnd(form, { animationName: 'form-shake' });
    expect(form).not.toHaveClass(FORM_SHAKE_CLASS);

    await user.click(screen.getByRole('button', { name: 'Submit RHF' }));
    await waitFor(() => {
      expect(form).toHaveClass(FORM_SHAKE_CLASS);
    });
  });

  it('does not shake on valid React Hook Form submission', async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    render(<RhfTestForm onValid={onValid} />);

    const form = screen.getByRole('form', { name: 'RHF test form' });
    await user.type(screen.getByLabelText('Title'), 'Mathematics');
    await user.click(screen.getByRole('button', { name: 'Submit RHF' }));

    await waitFor(() => {
      expect(onValid).toHaveBeenCalledTimes(1);
    });
    expect(form).not.toHaveClass(FORM_SHAKE_CLASS);
  });

  it('shakes native forms when HTML5 constraint validation fires invalid', () => {
    initGlobalFormShake();
    render(
      <form aria-label="Native form">
        <input aria-label="Required field" required />
        <button type="submit">Save</button>
      </form>
    );

    const form = screen.getByRole('form', { name: 'Native form' });
    const input = screen.getByLabelText('Required field');

    fireEvent.invalid(input);
    expect(form).toHaveClass(FORM_SHAKE_CLASS);
  });

  it('shakes custom-validated forms and shows toast error via failFormValidation', () => {
    mockToastError.mockReset();
    render(
      <form
        aria-label="Custom form"
        onSubmit={(event) => {
          event.preventDefault();
          failFormValidation(event.currentTarget, 'Enter a valid name.');
        }}
      >
        <button type="submit">Create</button>
      </form>
    );

    const form = screen.getByRole('form', { name: 'Custom form' });
    fireEvent.submit(form);

    expect(form).toHaveClass(FORM_SHAKE_CLASS);
    expect(mockToastError).toHaveBeenCalledWith('Enter a valid name.');
  });
});
