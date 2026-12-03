import { useMemo, useState } from 'react';

export const PAGE_SIZE_OPTIONS = [25, 50, 100, 250] as const;

export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

export function usePagination<T>(
  items: readonly T[],
  initialPageSize: PageSizeOption = 25
) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState<PageSizeOption>(initialPageSize);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  const pageItems = useMemo(
    () => items.slice(startIndex, startIndex + pageSize),
    [items, startIndex, pageSize]
  );

  const setPageSize = (nextSize: PageSizeOption) => {
    setPageSizeState(nextSize);
    setPage(1);
  };

  return {
    page: safePage,
    pageSize,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
    pageItems,
    setPage,
    setPageSize,
  };
}
