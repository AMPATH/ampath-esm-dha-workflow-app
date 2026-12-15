import React from 'react';
import { DocumentBlank } from '@carbon/react/icons';
import styles from './empty-state.component.scss';

/** Hint for lists filtered by the dashboard date. */
export const DATE_HINT = 'Pick another date to see a different day.';

interface EmptyStateProps {
  message: string;
  /** One short line on what to try next. */
  hint?: string;
}

/**
 * The one "nothing here" state for every billing list: a box the size of the loading skeleton,
 * so the tab keeps its shape whether it is loading, empty or full.
 */
const EmptyState: React.FC<EmptyStateProps> = ({ message, hint }) => (
  <div className={styles.emptyState} role="status">
    <span className={styles.emptyIcon} aria-hidden="true">
      <DocumentBlank size={20} />
    </span>
    <p className={styles.emptyText}>{message}</p>
    {hint ? <p className={styles.emptyHint}>{hint}</p> : null}
  </div>
);

export default EmptyState;
