import React from 'react';
import { SkeletonText } from '@carbon/react';
import styles from './stat-card.component.scss';

interface StatCardProps {
  title: string;
  count?: number | string;
  /** Unit after the number, e.g. "%". */
  other?: string;
  /** Small label above the number, e.g. "Today" (O3 summary-tile anatomy). */
  label?: string;
  /** One short supporting line under the number, e.g. "38 without a number". */
  footnote?: React.ReactNode;
  /** First load: skeleton number instead of a value. */
  loading?: boolean;
}

/** O3 summary tile: heading, small label, large number. Shared by queue pages and admissions. */
const StatCard: React.FC<StatCardProps> = ({ title, count, other, label, footnote, loading = false }) => {
  if (!title) {
    return <></>;
  }
  return (
    <div className={styles.statsCard} aria-busy={loading || undefined}>
      <div className={styles.header}>
        <span className={styles.headerLabel}>{title}</span>
      </div>
      <div>
        {label && <span className={styles.totalsLabel}>{label}</span>}
        {loading ? (
          <SkeletonText heading className={styles.valueSkeleton} />
        ) : (
          <p className={styles.totalsValue}>
            {count ?? 0}
            {other && <span className={styles.unit}>{other}</span>}
          </p>
        )}
        {footnote && !loading && <div className={styles.footnote}>{footnote}</div>}
      </div>
    </div>
  );
};

export default StatCard;
