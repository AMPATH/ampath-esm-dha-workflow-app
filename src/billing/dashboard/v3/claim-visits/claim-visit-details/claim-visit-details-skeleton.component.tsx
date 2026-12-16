import React from 'react';
import { ButtonSkeleton, SkeletonText } from '@carbon/react';
import TableSkeleton from '../../../v2/shared/table-skeleton.component';
import styles from './claim-visit-details.component.scss';

/** The Claim tab's shape while it loads: heading and actions, provider preview, then the tables. */
const ClaimVisitDetailsSkeleton: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => (
  <div
    className={`${styles.cvLayout} ${embedded ? styles.embedded : ''}`}
    aria-busy="true"
    aria-label="Loading claim details"
  >
    <div className={styles.cvHeaderSection}>
      <SkeletonText heading width="11rem" className={styles.skeletonFlush} />
      <div className={styles.headerAction}>
        <ButtonSkeleton size="sm" />
        <ButtonSkeleton size="sm" />
        <ButtonSkeleton size="sm" />
      </div>
    </div>

    <section className={styles.section}>
      <SkeletonText width="8rem" className={styles.skeletonFlush} />
      <div className={`${styles.detailsGrid} ${styles.detailsBox}`}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className={styles.detailRow}>
            <SkeletonText width="50%" className={styles.skeletonFlush} />
            <SkeletonText width="80%" className={styles.skeletonFlush} />
          </div>
        ))}
      </div>
    </section>

    <div className={styles.cvContentSection}>
      {[12, 12, 5].map((columns, i) => (
        <section key={i} className={styles.section}>
          <SkeletonText width="7rem" className={styles.skeletonFlush} />
          <TableSkeleton columns={columns} rows={2} />
        </section>
      ))}
    </div>
  </div>
);

export default ClaimVisitDetailsSkeleton;
