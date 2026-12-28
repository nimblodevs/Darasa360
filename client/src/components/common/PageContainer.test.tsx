import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageContainer } from './PageContainer';

describe('PageContainer', () => {
  it('applies unified width variants and custom element tag', () => {
    const { rerender } = render(<PageContainer data-testid="pc">Default content</PageContainer>);
    expect(screen.getByTestId('pc')).toHaveClass('mx-auto', 'w-full', 'max-w-[80rem]');

    rerender(
      <PageContainer data-testid="pc" width="wide" as="main" className="px-3">
        Wide content
      </PageContainer>
    );
    const wideEl = screen.getByTestId('pc');
    expect(wideEl.tagName).toBe('MAIN');
    expect(wideEl).toHaveClass('mx-auto', 'w-full', 'max-w-[100rem]', 'px-3');

    rerender(
      <PageContainer data-testid="pc" width="narrow" as="section">
        Narrow content
      </PageContainer>
    );
    const narrowEl = screen.getByTestId('pc');
    expect(narrowEl.tagName).toBe('SECTION');
    expect(narrowEl).toHaveClass('mx-auto', 'w-full', 'max-w-[56rem]');
  });
});
