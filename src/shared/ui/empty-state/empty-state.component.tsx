import React from 'react';
import { WarningAltFilled } from '@carbon/react/icons';
import styles from './empty-state.scss';

interface EmptyStateProps {
  title: string;
  text?: string;
  /** Carbon icon in the tinted circle, e.g. <UserMultiple size={20} />. */
  icon?: React.ReactNode;
  /** Red variant, for a list that failed to load. */
  error?: boolean;
}

/** Centred message for an empty list (icon · title · one line), as in the Triage room table. */
const EmptyState: React.FC<EmptyStateProps> = ({ title, text, icon, error = false }) => (
  <div className={`${styles.empty} ${error ? styles.error : ''}`} role="status">
    {(icon || error) && (
      <span className={styles.icon} aria-hidden>
        {error ? <WarningAltFilled size={20} /> : icon}
      </span>
    )}
    <p className={styles.title}>{title}</p>
    {text && <p className={styles.text}>{text}</p>}
  </div>
);

export default EmptyState;
