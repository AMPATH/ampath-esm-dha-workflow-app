import React, { useState } from 'react';
import PayerPreviewModal from './payer-preview.modal';
import { type PayerPreviewResult } from '../../../../types';
import { Button, ButtonSkeleton, SkeletonText } from '@carbon/react';
import styles from './index.scss';
import { AccessibilityColor } from '@carbon/react/icons';

interface PayerPreviewTileProps {
  isLoadingPayerPreview: boolean;
  payerPreviewResult: PayerPreviewResult;
}

const PayerPreviewTile: React.FC<PayerPreviewTileProps> = ({ isLoadingPayerPreview, payerPreviewResult }) => {
  const [showPreview, setShowPreview] = useState(false);
  const handlePayerPreview = () => setShowPreview(true);

  if (isLoadingPayerPreview) {
    return (
      <section className={styles.card} aria-busy="true" aria-label="Loading payer preview">
        <div className={styles.cardHeader}>
          <SkeletonText width="7rem" className={styles.skeletonFlush} />
          <ButtonSkeleton size="sm" />
        </div>
        <div className={styles.detailsGrid}>
          {[0, 1].map((i) => (
            <div key={i} className={styles.detailRow}>
              <SkeletonText width="50%" className={styles.skeletonFlush} />
              <SkeletonText width="80%" className={styles.skeletonFlush} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!isLoadingPayerPreview && !payerPreviewResult) {
    return;
  }

  return (
    <section id="payer-preview" className={styles.card}>
      <div className={styles.cardHeader}>
        <h4 className={styles.cardTitle}>Payer preview</h4>
        <Button kind="tertiary" size="sm" renderIcon={AccessibilityColor} onClick={handlePayerPreview}>
          View
        </Button>
      </div>
      <dl className={styles.detailsGrid}>
        <div className={styles.detailRow}>
          <dt>Workflow state</dt>
          <dd>{payerPreviewResult.workflowState}</dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Workflow display name</dt>
          <dd>{payerPreviewResult.workflowDisplayName}</dd>
        </div>
      </dl>
      {showPreview && (
        <PayerPreviewModal
          open={showPreview}
          onClose={() => setShowPreview(false)}
          payerPreviewResult={payerPreviewResult}
        />
      )}
    </section>
  );
};

export default PayerPreviewTile;
