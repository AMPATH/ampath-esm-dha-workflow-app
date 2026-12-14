import React from 'react';
import { SkeletonText } from '@carbon/react';
import styles from './summary-panel.scss';

export interface SummaryItem {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  /** Highlight the value when it needs attention (e.g. records missing details). */
  attention?: boolean;
}

interface SummaryPanelProps {
  items: SummaryItem[];
  /** First load: labels stay, values and notes become skeletons. */
  loading?: boolean;
  ariaLabel?: string;
}

/**
 * Grey panel of small summaries in a 3-column grid (label · value · note), like the Search client
 * form box. Used next to a main tile on Registration and the Dashboard.
 */
const SummaryPanel: React.FC<SummaryPanelProps> = ({ items, loading = false, ariaLabel = 'Key summaries' }) => (
  <dl className={styles.summaries} aria-label={ariaLabel} aria-busy={loading || undefined}>
    {items.map((item) => (
      <div key={item.label} className={`${styles.summary} ${item.attention ? styles.attention : ''}`}>
        <dt className={styles.label}>{item.label}</dt>
        {loading ? (
          <>
            <dd className={styles.value}>
              <SkeletonText heading className={styles.valueSkeleton} />
            </dd>
            <dd className={styles.note}>
              <SkeletonText className={styles.noteSkeleton} />
            </dd>
          </>
        ) : (
          <>
            <dd className={styles.value}>{item.value}</dd>
            <dd className={styles.note}>{item.note ?? '\u00a0'}</dd>
          </>
        )}
      </div>
    ))}
  </dl>
);

export default SummaryPanel;
