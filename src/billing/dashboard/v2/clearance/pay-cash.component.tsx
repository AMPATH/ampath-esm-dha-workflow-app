import React, { useMemo, useState } from 'react';
import {
  Button,
  InlineNotification,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSelectAll,
  TableSelectRow,
  Tile,
} from '@carbon/react';

import { showSnackbar, Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { type PendingLineItem } from '../types';

import styles from './pay-cash.scss';
import { useMaximizedWorkspace } from '../../../../shared/utils/workspace-window';
import { payBillItem } from '../../../billing-claims.resource';

interface PayCashComponentProps {
  lineItems?: PendingLineItem[];
  billUuid: string;
  paymentModeUuid: string;
  paymentMethod: string;
  onPaymentSuccess?: () => void;
  /** Open the drawer maximised (Pending clearance); otherwise it opens at its normal width. */
  openMaximized?: boolean;
}

const PayCashComponent: React.FC<Workspace2DefinitionProps<PayCashComponentProps>> = ({
  workspaceProps,
  closeWorkspace,
  windowName,
}) => {
  useMaximizedWorkspace(workspaceProps?.openMaximized ? windowName : undefined);
  const {
    lineItems = [],
    billUuid,
    paymentModeUuid,
    paymentMethod,
    onPaymentSuccess,
  } = workspaceProps ?? ({} as PayCashComponentProps);
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [amountTendered, setAmountTendered] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const toggleRow = (index: number) => {
    setSelectedRows((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]));
  };

  const toggleAllRows = () => {
    if (selectedRows.length === lineItems.length) {
      setSelectedRows([]);
    } else {
      setSelectedRows(lineItems.map((_, index) => index));
    }
  };

  const selectedLineItems = useMemo(() => selectedRows.map((index) => lineItems[index]), [selectedRows, lineItems]);

  const totalAmount = useMemo(
    () => selectedLineItems.reduce((sum, item) => sum + (item?.quantity ?? 0) * (item?.price ?? 0), 0),
    [selectedLineItems],
  );

  const amountDue = totalAmount;

  const hasSelection = selectedRows.length > 0;

  const onCancel = () => {
    if (isProcessing) return;
    void closeWorkspace();
  };
  const payForBillItem = async (billItem: PendingLineItem) => {
    const payload = {
      instanceType: paymentModeUuid,
      amountTendered: (billItem.quantity ?? 0) * (billItem.price ?? 0),
      amount: (billItem.quantity ?? 0) * (billItem.price ?? 0),
    };

    return payBillItem(billUuid, payload);
  };

  const onProcessPayment = async () => {
    if (isProcessing) {
      return;
    }

    if (!paymentModeUuid) {
      showSnackbar({
        kind: 'error',
        title: 'Payment method unavailable',
        subtitle: 'Could not determine the payment mode for this transaction.',
      });
      return;
    }

    setIsProcessing(true);

    try {
      const paymentResponses = await Promise.all(selectedLineItems.map((item) => payForBillItem(item)));

      // const statusResponses = await Promise.all(
      //   selectedLineItems.map((item) => updateBillItemStatus(billUuid, item.bill_item_uuid, cashModeUuid)),
      // );

      await closeWorkspace({ discardUnsavedChanges: true });

      showSnackbar({
        kind: 'success',
        title: 'Payment successful',
        subtitle: `${selectedLineItems.length} bill item(s) paid successfully.`,
      });

      onPaymentSuccess?.();
    } catch (error) {
      console.error('Error processing payment:', error);

      showSnackbar({
        kind: 'error',
        title: 'Payment failed',
        subtitle: 'An error occurred while processing the selected bill items.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Workspace2 title={`Pay ${paymentMethod}`}>
      <div>
        {!paymentModeUuid ? (
          <InlineNotification
            kind="error"
            title="Payment method unavailable"
            subtitle="Could not determine the payment mode for this transaction."
            lowContrast
            hideCloseButton
          />
        ) : null}
        <Table aria-label={`Pending ${paymentMethod} bill items`} size="sm">
          <TableHead>
            <TableRow>
              <TableSelectAll
                id="select-all-bill-items"
                name="select-all-bill-items"
                checked={lineItems.length > 0 && selectedRows.length === lineItems.length}
                indeterminate={selectedRows.length > 0 && selectedRows.length < lineItems.length}
                onSelect={toggleAllRows}
              />

              <TableHeader>Index</TableHeader>
              <TableHeader>Bill Item</TableHeader>
              <TableHeader>Status</TableHeader>
              <TableHeader>Quantity</TableHeader>
              <TableHeader>Price</TableHeader>
              <TableHeader>Total</TableHeader>
            </TableRow>
          </TableHead>

          <TableBody>
            {lineItems.map((item, index) => {
              const rowTotal = (item.quantity ?? 0) * (item.price ?? 0);

              return (
                <TableRow key={index}>
                  <TableSelectRow
                    id={`bill-item-${index}`}
                    name={`bill-item-${index}`}
                    checked={selectedRows.includes(index)}
                    onSelect={() => toggleRow(index)}
                  />

                  <TableCell>{index + 1}</TableCell>
                  <TableCell>{item.billable_service}</TableCell>
                  <TableCell>{item.status}</TableCell>
                  <TableCell>{item.quantity ?? 0}</TableCell>
                  <TableCell>{item.price ?? 0}</TableCell>
                  <TableCell>{rowTotal}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {hasSelection && (
          <Tile className={styles.summaryCard}>
            <div className={styles.summaryRow}>
              <span>Total Amount</span>
              <strong>
                KES{' '}
                {totalAmount.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </strong>
            </div>

            <div className={styles.summaryRow}>
              <span>Amount Due</span>
              <strong>
                KES{' '}
                {amountDue.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </strong>
            </div>

            <div className={styles.actions}>
              <Button kind="secondary" size="sm" onClick={onCancel} disabled={isProcessing}>
                Cancel
              </Button>

              <Button
                kind="primary"
                size="sm"
                disabled={!hasSelection || isProcessing || !paymentModeUuid}
                onClick={onProcessPayment}
              >
                {isProcessing ? 'Processing...' : 'Process Payment'}
              </Button>
            </div>
          </Tile>
        )}
      </div>
    </Workspace2>
  );
};
export default PayCashComponent;
