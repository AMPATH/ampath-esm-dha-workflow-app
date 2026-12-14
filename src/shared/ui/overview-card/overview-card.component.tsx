import React from 'react';
import styles from './overview-card.scss';

interface OverviewCardProps {
  /** e.g. "Registration overview" */
  title: string;
  /** Carbon icon shown before the title, e.g. <ChartColumn size={20} /> */
  icon?: React.ReactNode;
  /** Right side of the header: live status, Refresh, date range… */
  actions?: React.ReactNode;
  /** Accessible name for the section; defaults to the title. */
  ariaLabel?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * The page-section card used on Registration and the Dashboard, matching the Search client card:
 *   [icon] Title ..................................... actions
 *   ──────────────────────────────────────────────────────────
 *   content
 */
const OverviewCard: React.FC<OverviewCardProps> = ({ title, icon, actions, ariaLabel, className, children }) => (
  <section className={`${styles.card} ${className ?? ''}`} aria-label={ariaLabel ?? title}>
    <div className={styles.toolbar}>
      <div className={styles.heading}>
        {icon && (
          <span className={styles.icon} aria-hidden>
            {icon}
          </span>
        )}
        <h5 className={styles.title}>{title}</h5>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
    {children}
  </section>
);

export default OverviewCard;
