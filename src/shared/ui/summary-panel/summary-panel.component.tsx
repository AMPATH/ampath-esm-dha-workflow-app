import React from 'react';
import { SkeletonText } from '@carbon/react';
import styles from './summary-panel.scss';

export interface SummaryItem {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  /** Highlight the value when it needs attention (e.g. records missing details). */
  attention?: boolean;
  /** Makes the value a link-style button, e.g. to open the records behind it. */
  onClick?: () => void;
  /** Accessible name for that button; defaults to "Show {label}". */
  actionLabel?: string;
}

interface SummaryPanelProps {
  items: SummaryItem[];
  /** First load: labels stay, values and notes become skeletons. */
  loading?: boolean;
  ariaLabel?: string;
  /** Cells per row on wider screens: 3 (default) or 4, e.g. eight items in two rows. */
  columns?: 3 | 4;
  /** Two lines per cell: the label, then the value with its note beside it. */
  inline?: boolean;
}

/**
 * Grey panel of small summaries in a 3-column grid (label · value · note), like the Search client
 * form box. Used next to a main tile on Registration and the Dashboard.
 */
const SummaryPanel: React.FC<SummaryPanelProps> = ({
  items,
  loading = false,
  ariaLabel = 'Key summaries',
  columns = 3,
  inline = false,
}) => (
  <dl
    className={`${styles.summaries} ${columns === 4 ? styles.cols4 : ''} ${inline ? styles.inline : ''}`}
    aria-label={ariaLabel}
    aria-busy={loading || undefined}
  >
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
            <dd className={styles.value}>
              {item.onClick ? (
                <button
                  type="button"
                  className={styles.valueButton}
                  onClick={item.onClick}
                  aria-label={item.actionLabel ?? `Show ${item.label}`}
                >
                  {item.value}
                </button>
              ) : (
                item.value
              )}
            </dd>
            <dd className={styles.note}>{item.note ?? '\u00a0'}</dd>
          </>
        )}
      </div>
    ))}
  </dl>
);

export default SummaryPanel;
