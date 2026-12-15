import React from 'react';
import styles from './section-heading.component.scss';

interface SectionHeadingProps {
  title: string;
  /** How many rows the section holds; shown as a small count after the title. */
  count?: number;
  /** Buttons for the section, on the right. */
  actions?: React.ReactNode;
}

/** The title row of a section in the patient bill drawer: same look in every tab. */
const SectionHeading: React.FC<SectionHeadingProps> = ({ title, count, actions }) => (
  <div className={styles.heading}>
    <h4 className={styles.title}>
      {title}
      {count !== undefined ? <span className={styles.count}>{count}</span> : null}
    </h4>
    {actions ? <div className={styles.actions}>{actions}</div> : null}
  </div>
);

export default SectionHeading;
