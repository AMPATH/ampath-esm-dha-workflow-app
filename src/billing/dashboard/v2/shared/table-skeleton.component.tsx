import React from 'react';
import { DataTableSkeleton } from '@carbon/react';
import styles from './table-skeleton.component.scss';

interface TableSkeletonProps {
  /** Match the real table's columns so nothing jumps when it loads. */
  columns?: number;
  rows?: number;
}

/**
 * The one loading state for every Accounting table: rows only, in the same bordered box as the
 * table it stands in for (no fake heading or toolbar, which the real view draws itself).
 */
const TableSkeleton: React.FC<TableSkeletonProps> = ({ columns = 6, rows = 5 }) => (
  <div className={styles.card} aria-busy="true" aria-label="Loading">
    <DataTableSkeleton columnCount={columns} rowCount={rows} showHeader={false} showToolbar={false} />
  </div>
);

export default TableSkeleton;
