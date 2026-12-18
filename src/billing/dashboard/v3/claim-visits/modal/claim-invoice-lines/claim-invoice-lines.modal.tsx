import React from 'react';
import { type ClaimInvoiceLine } from '../../../types';
import ClaimInvoiceLineDetails from '../../claim-invoice-line-details/claim-invoice-line-details.component';
import { formatKes } from '../../../../v2/shared/table-format';
import DetailsModal from '../../../shared/details-modal.component';
import styles from './claim-invoice-lines.modal.scss';

interface claimInvoiceLinesModalProps {
  open: boolean;
  handleClose: () => void;
  claimInvoiceLines: ClaimInvoiceLine[];
  consentToken: string;
  /** Shown under the title, so it's clear which invoice these lines belong to. */
  invoiceNumber?: string;
}

const sum = (lines: ClaimInvoiceLine[], key: 'line_total_amount' | 'line_net_amount') =>
  lines.reduce((total, line) => total + (Number(line[key]) || 0), 0);

/** An invoice's lines: count and totals on top, then the lines table. */
const ClaimInvoiceLinesModal: React.FC<claimInvoiceLinesModalProps> = ({
  open,
  handleClose,
  claimInvoiceLines,
  consentToken,
  invoiceNumber,
}) => {
  const lines = claimInvoiceLines ?? [];
  return (
    <DetailsModal open={open} onClose={handleClose} title="Invoice lines" label={invoiceNumber}>
      <dl className={styles.summary}>
        <div className={styles.stat}>
          <dt>Lines</dt>
          <dd>{lines.length}</dd>
        </div>
        <div className={styles.stat}>
          <dt>Total</dt>
          <dd>{formatKes(sum(lines, 'line_total_amount'))}</dd>
        </div>
        <div className={styles.stat}>
          <dt>Net</dt>
          <dd>{formatKes(sum(lines, 'line_net_amount'))}</dd>
        </div>
      </dl>
      <ClaimInvoiceLineDetails claimInvoiceLines={lines} consentToken={consentToken} />
    </DetailsModal>
  );
};
export default ClaimInvoiceLinesModal;
