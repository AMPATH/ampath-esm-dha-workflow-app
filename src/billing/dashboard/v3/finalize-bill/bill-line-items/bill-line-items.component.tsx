import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { type LineItem } from '../types';
import { convertToCurrency, getLineItemTotal } from '../helpers';
import { humanize } from '../../../v2/shared/table-format';
import styles from './bill-line-items.scss';

interface BillLineItemsProps {
  lineItems: Array<LineItem> | undefined;
}

const itemName = (item: LineItem) =>
  item.billableService || item.billableDrug || item.item || item.billableDrugObj?.display || item.billableDrugObj?.name;

/** The bill's items, numbered, with amounts right-aligned. */
const BillLineItems: React.FC<BillLineItemsProps> = ({ lineItems }) => {
  const { t } = useTranslation();
  const items = lineItems ?? [];

  if (items.length === 0) {
    return <p className={styles.empty}>{t('noBillItems', 'This bill has no items.')}</p>;
  }

  return (
    <div className={styles.tableCard}>
      <Table size="sm" useZebraStyles aria-label={t('invoiceLineItems', 'Invoice line items')}>
        <TableHead>
          <TableRow>
            <TableHeader className={styles.numCol}>#</TableHeader>
            <TableHeader>{t('billItem', 'Bill item')}</TableHeader>
            <TableHeader>{t('status', 'Status')}</TableHeader>
            <TableHeader className={styles.amountCol}>{t('quantity', 'Qty')}</TableHeader>
            <TableHeader className={styles.amountCol}>{t('price', 'Price')}</TableHeader>
            <TableHeader className={styles.amountCol}>{t('total', 'Total')}</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item, index) => (
            <TableRow key={item.uuid ?? index}>
              <TableCell className={styles.numCol}>{index + 1}</TableCell>
              <TableCell>{itemName(item) || '—'}</TableCell>
              <TableCell className={styles.nowrap}>{humanize(item.status)}</TableCell>
              <TableCell className={styles.amountCol}>{item.quantity}</TableCell>
              <TableCell className={styles.amountCol}>{convertToCurrency(item.price, 'KES')}</TableCell>
              <TableCell className={styles.amountCol}>{convertToCurrency(getLineItemTotal(item), 'KES')}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export default BillLineItems;
