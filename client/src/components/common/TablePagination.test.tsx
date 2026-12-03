import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
import { TablePagination } from './TablePagination';
import { PAGE_SIZE_OPTIONS, usePagination } from '@/hooks/use-pagination';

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

function PaginatedList({ count }: { count: number }) {
  const items = Array.from({ length: count }, (_, idx) => `Row ${idx + 1}`);
  const pagination = usePagination(items);

  return (
    <div>
      <ul>
        {pagination.pageItems.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <TablePagination
        page={pagination.page}
        pageSize={pagination.pageSize}
        totalItems={pagination.totalItems}
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
        itemLabel="items"
      />
    </div>
  );
}

describe('TablePagination & usePagination', () => {
  it('exposes 25, 50, 100, 250 page size options with 25 default', () => {
    expect(PAGE_SIZE_OPTIONS).toEqual([25, 50, 100, 250]);
  });

  it('paginates records and allows switching page size to 50, 100, or 250', async () => {
    const user = userEvent.setup();
    render(<PaginatedList count={120} />);

    expect(screen.getByText('Showing 1–25 of 120 items')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 5')).toBeInTheDocument();
    expect(screen.getByText('Row 1')).toBeInTheDocument();
    expect(screen.getByText('Row 25')).toBeInTheDocument();
    expect(screen.queryByText('Row 26')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Showing 26–50 of 120 items')).toBeInTheDocument();
    expect(screen.getByText('Row 26')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Rows per page' }));
    expect(screen.getByRole('option', { name: '25' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '50' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '100' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '250' })).toBeInTheDocument();

    await user.click(screen.getByRole('option', { name: '100' }));
    expect(screen.getByText('Showing 1–100 of 120 items')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Row 100')).toBeInTheDocument();
  });

  it('renders nothing when totalItems is zero', () => {
    const { container } = render(
      <TablePagination
        page={1}
        pageSize={25}
        totalItems={0}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
