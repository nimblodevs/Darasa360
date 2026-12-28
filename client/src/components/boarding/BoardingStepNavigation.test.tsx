import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BoardingStepNavigation } from './BoardingStepNavigation';

const steps = [
  { id: 'hostels', label: 'Hostels', description: 'Gender and branch' },
  { id: 'rooms', label: 'Rooms & beds', description: 'Capacity from beds' },
];

describe('BoardingStepNavigation', () => {
  it('marks the active step and reports step changes', () => {
    const onStepChange = vi.fn();

    render(
      <BoardingStepNavigation
        steps={steps}
        activeStep="hostels"
        completedSteps={['hostels']}
        onStepChange={onStepChange}
      />
    );

    expect(screen.getByRole('button', { name: /Hostels/ })).toHaveAttribute(
      'aria-current',
      'step'
    );
    fireEvent.click(screen.getByRole('button', { name: /Rooms & beds/ }));
    expect(onStepChange).toHaveBeenCalledWith('rooms');
  });
});
