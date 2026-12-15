import React, { useState } from 'react';
import { Pagination } from '@carbon/react';
import styles from './paginated.scss';

const PAGE_SIZES = [10, 20, 50];

interface PaginatedProps<T> {
  items: T[];
  /** Renders the current page; `offset` is the index of its first item, for a running "No." column. */
  children: (pageItems: T[], offset: number) => React.ReactNode;
  itemsPerPageText?: string;
}

/**
 * Client-side pagination under a table, the same as the Triage queue: 10 / 20 / 50 per page,
 * and the page stays valid when the list shrinks after a refresh.
 */
function Paginated<T>({ items, children, itemsPerPageText = 'Patients per page:' }: PaginatedProps<T>) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const total = items?.length ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, lastPage);
  const offset = (currentPage - 1) * pageSize;

  return (
    <>
      {children((items ?? []).slice(offset, offset + pageSize), offset)}
      {total > 0 && (
        <Pagination
          className={styles.pagination}
          size="md"
          page={currentPage}
          pageSize={pageSize}
          pageSizes={PAGE_SIZES}
          totalItems={total}
          itemsPerPageText={itemsPerPageText}
          onChange={({ page: nextPage, pageSize: nextSize }) => {
            if (nextSize !== pageSize) {
              setPageSize(nextSize);
              setPage(1);
            } else {
              setPage(nextPage);
            }
          }}
        />
      )}
    </>
  );
}

export default Paginated;
