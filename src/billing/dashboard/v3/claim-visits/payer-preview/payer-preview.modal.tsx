import React from 'react';
import { type PayerPreviewResult } from '../../../../types';
import DetailsModal from '../../shared/details-modal.component';
import { PayerPreviewContent } from './payer-preview-workspace.component';
import styles from './index.scss';

interface PayerPreviewModalProps {
  open: boolean;
  onClose: () => void;
  payerPreviewResult: PayerPreviewResult;
}

/** Payer preview details over the patient bill drawer, so the drawer stays open underneath. */
const PayerPreviewModal: React.FC<PayerPreviewModalProps> = ({ open, onClose, payerPreviewResult }) => (
  <DetailsModal open={open} onClose={onClose} title="Payer preview details" bodyClassName={styles.modalBody}>
    <PayerPreviewContent payerPreviewResult={payerPreviewResult} />
  </DetailsModal>
);

export default PayerPreviewModal;
