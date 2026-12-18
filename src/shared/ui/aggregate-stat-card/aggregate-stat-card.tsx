import React from 'react';
import { SkeletonText } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import styles from './aggregate-stat-card.scss';

interface AgregateStatCardProps {
  title: string;
  totalCount: number | string;
  stats?: { title: string; count: number }[];
  /** Omit to hide the link (e.g. nothing to list yet). */
  onStatDetailsRequest?: () => void;
  /** Link text; defaults to "View patients". */
  detailsLabel?: string;
  /** Small label above the number, e.g. "Today". */
  label?: string;
  /** One short supporting line under the number, e.g. a comparison pill. */
  footnote?: React.ReactNode;
  /** Custom right-hand content instead of the per-room breakdown (e.g. a small trend chart). */
  aside?: React.ReactNode;
  /** Extra class for page-specific tweaks (e.g. square corners inside a card). */
  className?: string;
  /** First load: skeleton number and breakdown instead of values. */
  loading?: boolean;
  /** Accessible name for the breakdown list; defaults to "{title} by room". */
  breakdownLabel?: string;
}

/** O3 summary tile with a "View patients" link and a per-room breakdown on the right. */
const AgregateStatCard: React.FC<AgregateStatCardProps> = ({
  title,
  totalCount,
  stats = [],
  onStatDetailsRequest,
  detailsLabel = 'View patients',
  label,
  footnote,
  aside,
  className,
  loading = false,
  breakdownLabel,
}) => {
  if (!title) {
    return <></>;
  }
  return (
    <div className={`${styles.aggregateStatsCard} ${className ?? ''}`} aria-busy={loading || undefined}>
      <div className={styles.header}>
        <span className={styles.headerLabel}>{title}</span>
        {onStatDetailsRequest && !loading && (
          <button type="button" className={styles.detailsLink} onClick={onStatDetailsRequest}>
            {detailsLabel} <ArrowRight size={16} />
          </button>
        )}
      </div>
      <div className={styles.body}>
        <div>
          {label && <span className={styles.totalsLabel}>{label}</span>}
          {loading ? (
            <SkeletonText heading className={styles.valueSkeleton} />
          ) : (
            <p className={styles.totalsValue}>{totalCount}</p>
          )}
          {footnote && !loading && <div className={styles.footnote}>{footnote}</div>}
        </div>
        {loading ? (
          <div className={styles.breakdownSkeleton} aria-hidden>
            <SkeletonText />
            <SkeletonText width="80%" />
          </div>
        ) : aside ? (
          <div className={styles.aside}>{aside}</div>
        ) : (
          stats.length > 0 && (
            <ul className={styles.breakdown} aria-label={breakdownLabel ?? `${title} by room`}>
              {stats.map((s) => (
                <li key={s.title}>
                  <span className={styles.room}>{s.title}</span>
                  <strong>{s.count}</strong>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
    </div>
  );
};

export default AgregateStatCard;
