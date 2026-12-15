import React, { useState } from 'react';
import { Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tag } from '@carbon/react';
import { TrashCan } from '@carbon/react/icons';
import { formatDate, parseDate, showSnackbar, useSession } from '@openmrs/esm-framework';
import { type ClaimInvoiceLine } from '../../types';
import { removeClaimItem, useInvalidateProviderClaimPreview } from '../../../../billing-claims.resource';
import { formatKes } from '../../../v2/shared/table-format';
import styles from './claim-invoice-line-details.component.scss';

interface claimLineDetailsProps {
  claimInvoiceLines: ClaimInvoiceLine[];
  consentToken: string;
}

/** The SHA flags on a line, as tags; only the ones that are set (Active shows either way). */
const LineFlags: React.FC<{ line: ClaimInvoiceLine }> = ({ line }) => (
  <div className={styles.flags}>
    <Tag size="sm" type={line.is_active ? 'green' : 'gray'}>
      {line.is_active ? 'Active' : 'Inactive'}
    </Tag>
    {line.is_cancellation ? (
      <Tag size="sm" type="red">
        Cancellation
      </Tag>
    ) : null}
    {line.is_return ? (
      <Tag size="sm" type="purple">
        Return
      </Tag>
    ) : null}
    {line.uhc_exceeded ? (
      <Tag size="sm" type="magenta">
        UHC exceeded
      </Tag>
    ) : null}
  </div>
);

const ClaimInvoiceLineDetails: React.FC<claimLineDetailsProps> = ({ claimInvoiceLines, consentToken }) => {
  const sessionLocation = useSession();
  const invalidateProviderClaimPreview = useInvalidateProviderClaimPreview();
  const [removingId, setRemovingId] = useState<string | null>(null);

  const handleRemoveClaimLine = async (claimInvoiceLine: ClaimInvoiceLine) => {
    setRemovingId(claimInvoiceLine.id);
    try {
      const payload = {
        consentToken,
        lineGuid: claimInvoiceLine.id,
        locationUuid: sessionLocation?.sessionLocation?.uuid,
      };
      await removeClaimItem(payload);
      invalidateProviderClaimPreview();
      showSnackbar({
        title: 'Success removing claim line',
        subtitle: 'Claim line removed successfully',
        kind: 'success',
      });
    } catch (error) {
      showSnackbar({
        title: 'Error removing claim line',
        subtitle: error instanceof Error ? error.message : String(error),
        kind: 'error',
      });
    } finally {
      setRemovingId(null);
    }
  };

  if (!claimInvoiceLines?.length) {
    return <p className={styles.empty}>This invoice has no lines.</p>;
  }

  return (
    <div className={styles.tableCard}>
      <Table size="sm" useZebraStyles aria-label="Invoice lines">
        <TableHead>
          <TableRow>
            <TableHeader className={styles.numCol}>#</TableHeader>
            <TableHeader>Item</TableHeader>
            <TableHeader>Intervention code</TableHeader>
            <TableHeader className={styles.amountCol}>Qty</TableHeader>
            <TableHeader className={styles.amountCol}>Unit price</TableHeader>
            <TableHeader className={styles.amountCol}>Line total</TableHeader>
            <TableHeader className={styles.amountCol}>Line net</TableHeader>
            <TableHeader className={styles.amountCol}>Discount</TableHeader>
            <TableHeader>Flags</TableHeader>
            <TableHeader>Charge date</TableHeader>
            <TableHeader>Scheme</TableHeader>
            <TableHeader className={styles.rowAction}>
              <span className={styles.srOnly}>Actions</span>
            </TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {claimInvoiceLines.map((line, index) => (
            <TableRow key={line.id}>
              <TableCell className={styles.numCol}>{index + 1}</TableCell>
              <TableCell>
                <div className={styles.primary}>{line.item_name || '—'}</div>
                <div className={styles.secondary}>
                  {[line.item_code, line.line_number ? `Line ${line.line_number}` : null].filter(Boolean).join(' · ')}
                </div>
              </TableCell>
              <TableCell className={styles.nowrap}>{line.intervention_code || '—'}</TableCell>
              <TableCell className={styles.amountCol}>
                {line.quantity}
                {line.unit ? <span className={styles.secondary}> {line.unit}</span> : null}
              </TableCell>
              <TableCell className={styles.amountCol}>{formatKes(line.unit_price)}</TableCell>
              <TableCell className={styles.amountCol}>{formatKes(line.line_total_amount)}</TableCell>
              <TableCell className={styles.amountCol}>{formatKes(line.line_net_amount)}</TableCell>
              <TableCell className={styles.amountCol}>{formatKes(line.discount)}</TableCell>
              <TableCell>
                <LineFlags line={line} />
              </TableCell>
              <TableCell className={styles.nowrap}>
                {line.charge_date ? formatDate(parseDate(line.charge_date)) : '—'}
              </TableCell>
              <TableCell>
                <div className={styles.primary}>{line.scheme_code || '—'}</div>
                {line.scheme_name ? <div className={styles.secondary}>{line.scheme_name}</div> : null}
              </TableCell>
              <TableCell className={styles.rowAction}>
                <Button
                  hasIconOnly
                  iconDescription="Remove claim line"
                  tooltipPosition="left"
                  size="sm"
                  kind="danger--ghost"
                  renderIcon={TrashCan}
                  disabled={removingId !== null}
                  onClick={() => void handleRemoveClaimLine(line)}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export default ClaimInvoiceLineDetails;
