import React, { useState } from 'react';
import { useBill, mapBillProperties, processBillPayment } from './finalize-bill.resource';
import { Button, Modal, ModalBody, ModalFooter, ModalHeader, NumberInput, SkeletonText, Tag } from '@carbon/react';
import { Printer } from '@carbon/react/icons';
import { useTranslation } from 'react-i18next';
import BillLineItems from './bill-line-items/bill-line-items.component';
import Payments from './payments/payments.component';
import { InvoicePreview, ReceiptPreview } from './payments/printable-invoice/bill-document-preview.component';
import { formatDate, parseDate, showModal, showSnackbar } from '@openmrs/esm-framework';
import { convertToCurrency } from './helpers';
import { BillStatus } from './types';
import { fetchPaymentModes } from '../../../../shared/services/billing.resource';
import styles from './finalize-bill.component.scss';
import SectionHeading from '../shared/section-heading.component';
import TableSkeleton from '../../v2/shared/table-skeleton.component';
import EmptyState from '../../v2/shared/empty-state.component';
import { humanize } from '../../v2/shared/table-format';

import modalStyles from '../../../../shared/ui/modal-standard/modal-standard.scss';
interface FinalizeBillProps {
  billUuid: string;
  closeModal: () => void;
}

/** One bill: summary and totals, actions, line items and payments. Shown in the patient bill
    drawer's "Open bill" tab, and in the finalize-bill modal. */
export const FinalizeBillContent: React.FC<{ billUuid: string }> = ({ billUuid }) => {
  const { bill, isLoading, isValidating, mutate } = useBill(billUuid);
  const { t } = useTranslation();
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [discountType, setDiscountType] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [discountPercentage, setDiscountPercentage] = useState('');
  const [discountAmount, setDiscountAmount] = useState('');
  const [isApplyingDiscount, setIsApplyingDiscount] = useState(false);
  const [documentPreview, setDocumentPreview] = useState<'invoice' | 'receipt' | null>(null);

  const handleFinalizeBill = () => {
    let dispose: () => void;
    dispose = showModal('finalize-bill-confirmation-modal', {
      billUuid,
      onMutate: mutate,
      closeModal: () => dispose(),
      size: 'md',
    });
  };

  const mappedBill = bill ? mapBillProperties(bill) : null;
  const subtotal = mappedBill?.totalAmount ?? 0;
  const netAmount = mappedBill?.netAmount ?? subtotal;
  const discount = Math.max(0, subtotal - netAmount);
  const tenderedAmount = mappedBill?.tenderedAmount ?? 0;
  const amountDue = netAmount - tenderedAmount;
  const isPaid = mappedBill?.status === BillStatus.PAID;

  const closeDiscountModal = () => {
    if (!isApplyingDiscount) {
      setIsDiscountModalOpen(false);
      setDiscountAmount('');
      setDiscountPercentage('');
    }
  };

  const applyDiscount = async () => {
    const percentage = Number(discountPercentage || 0);
    const fixedAmount = Number(discountAmount || 0);
    const appliedAmount = discountType === 'PERCENT' ? Math.round((amountDue * percentage) / 100) : fixedAmount;

    if (appliedAmount <= 0 || appliedAmount > amountDue) {
      showSnackbar({
        kind: 'error',
        title: t('invalidDiscount', 'Invalid discount'),
        subtitle: t('discountRangeInvalid', 'Discount must be greater than zero and not exceed the balance.'),
      });
      return;
    }

    setIsApplyingDiscount(true);
    try {
      const paymentModes = await fetchPaymentModes();
      const discountMode = paymentModes.find((mode) =>
        ['waiver', 'discount', 'waived'].includes(mode.name.trim().toLowerCase()),
      );

      if (!discountMode) {
        throw new Error(t('discountPaymentModeMissing', 'A waiver or discount payment mode was not found.'));
      }

      await processBillPayment(
        {
          instanceType: discountMode.uuid,
          amount: appliedAmount,
          amountTendered: appliedAmount,
        },
        billUuid,
      );
      await mutate();
      showSnackbar({
        kind: 'success',
        title: t('discountApplied', 'Discount applied'),
        subtitle: t('discountAppliedSuccessfully', 'The discount was applied successfully.'),
      });
      setDiscountAmount('');
      setDiscountPercentage('');
      setIsDiscountModalOpen(false);
    } catch (error: unknown) {
      showSnackbar({
        kind: 'error',
        title: t('discountApplicationFailed', 'Discount application failed'),
        subtitle: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsApplyingDiscount(false);
    }
  };

  const discountInputValid =
    discountType === 'PERCENT'
      ? discountPercentage !== '' && Number(discountPercentage) >= 1 && Number(discountPercentage) <= 100
      : discountAmount !== '' && Number(discountAmount) >= 1 && Number(discountAmount) <= amountDue;

  const statusTag = isPaid || amountDue <= 0 ? 'green' : mappedBill?.status === BillStatus.PENDING ? 'gray' : 'red';
  const invoiceDate = mappedBill?.dateCreated
    ? formatDate(parseDate(mappedBill.dateCreated), { noToday: true, time: false })
    : '—';

  if (!bill || !mappedBill) {
    return isLoading || isValidating ? (
      <div className={styles.content} aria-busy="true">
        <div className={styles.summaryCard}>
          <SkeletonText heading width="30%" />
          <SkeletonText width="50%" />
        </div>
        <TableSkeleton columns={6} rows={3} />
      </div>
    ) : (
      <EmptyState
        message={t('billUnavailable', 'Bill unavailable')}
        hint={t('billUnavailableHint', 'Close and open the patient again to retry.')}
      />
    );
  }

  return (
    <>
      <div className={styles.content}>
        <section className={styles.summaryCard} aria-label={t('billSummary', 'Bill summary')}>
          <div className={styles.summaryHead}>
            <div className={styles.billIdentity}>
              <div className={styles.titleRow}>
                <h3 className={styles.billTitle}>
                  {t('invoiceNo', 'Invoice')} {mappedBill.receiptNumber || '—'}
                </h3>
                <Tag size="sm" type={statusTag}>
                  {humanize(mappedBill.status)}
                </Tag>
              </div>
              <p className={styles.billMeta}>
                {[mappedBill.patientName, mappedBill.identifier, `${t('invoiceDate', 'Invoice date')} ${invoiceDate}`]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className={styles.receiptActions}>
              {mappedBill.status === BillStatus.PENDING && (
                <Button size="sm" kind="primary" onClick={handleFinalizeBill}>
                  {t('finalizeBill', 'Finalize bill')}
                </Button>
              )}
              {amountDue > 0 && !isPaid ? (
                <Button size="sm" kind="tertiary" onClick={() => setIsDiscountModalOpen(true)}>
                  {t('applyDiscount', 'Apply discount')}
                </Button>
              ) : null}
              <Button size="sm" kind="ghost" renderIcon={Printer} onClick={() => setDocumentPreview('invoice')}>
                {t('printInvoice', 'Print invoice')}
              </Button>
              {isPaid || tenderedAmount > 0 ? (
                <Button size="sm" kind="ghost" renderIcon={Printer} onClick={() => setDocumentPreview('receipt')}>
                  {t('printReceipt', 'Print receipt')}
                </Button>
              ) : null}
            </div>
          </div>

          <dl className={styles.totals}>
            <div className={styles.total}>
              <dt>{t('subtotal', 'Subtotal')}</dt>
              <dd>{convertToCurrency(subtotal, 'KES')}</dd>
            </div>
            {discount > 0 ? (
              <div className={styles.total}>
                <dt>{t('discount', 'Discount')}</dt>
                <dd className={styles.discountValue}>-{convertToCurrency(discount, 'KES')}</dd>
              </div>
            ) : null}
            <div className={styles.total}>
              <dt>{t('totalAmount', 'Total amount')}</dt>
              <dd>{convertToCurrency(netAmount, 'KES')}</dd>
            </div>
            <div className={styles.total}>
              <dt>{t('totalPaid', 'Paid')}</dt>
              <dd>{convertToCurrency(tenderedAmount, 'KES')}</dd>
            </div>
            <div className={`${styles.total} ${amountDue > 0 ? styles.balanceDue : styles.balanceClear}`}>
              <dt>{t('amountDue', 'Balance')}</dt>
              <dd>{convertToCurrency(amountDue, 'KES')}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.section}>
          <SectionHeading title={t('lineItems', 'Line items')} count={bill.lineItems?.length ?? 0} />
          <BillLineItems lineItems={bill.lineItems} />
        </section>

        <section className={styles.section}>
          <SectionHeading title={t('payments', 'Payments')} count={bill.payments?.length ?? 0} />
          <Payments bill={bill} mutate={mutate} onFinalizeBill={handleFinalizeBill} />
        </section>
      </div>

      <Modal
        className={modalStyles.standardModal}
        open={isDiscountModalOpen}
        modalHeading={t('applyDiscount', 'Apply Discount')}
        primaryButtonText={isApplyingDiscount ? t('applying', 'Applying...') : t('submit', 'Submit')}
        secondaryButtonText={t('cancel', 'Cancel')}
        primaryButtonDisabled={isApplyingDiscount || !discountInputValid}
        onRequestClose={closeDiscountModal}
        onRequestSubmit={applyDiscount}
        size="sm"
      >
        <div className={styles.discountTypeOptions}>
          <label htmlFor="discount-type-amount">
            <input
              type="radio"
              id="discount-type-amount"
              name="discount-type"
              value="AMOUNT"
              checked={discountType === 'AMOUNT'}
              onChange={() => setDiscountType('AMOUNT')}
            />{' '}
            {t('amount', 'Amount')}
          </label>
          <label htmlFor="discount-type-percent">
            <input
              type="radio"
              id="discount-type-percent"
              name="discount-type"
              value="PERCENT"
              checked={discountType === 'PERCENT'}
              onChange={() => setDiscountType('PERCENT')}
            />{' '}
            {t('percentage', 'Percentage')}
          </label>
        </div>

        {discountType === 'PERCENT' ? (
          <NumberInput
            id="discount-percentage"
            label={t('discountPercentage', 'Discount Percentage')}
            min={0}
            max={100}
            value={discountPercentage}
            invalid={discountPercentage !== '' && (Number(discountPercentage) < 1 || Number(discountPercentage) > 100)}
            invalidText={t('discountPercentageInvalid', 'Percentage must be between 1 and 100')}
            onChange={(_event, state) => setDiscountPercentage(String(state.value))}
          />
        ) : (
          <NumberInput
            id="discount-amount"
            label={t('discountAmount', 'Discount Amount')}
            min={0}
            max={amountDue}
            value={discountAmount}
            invalid={discountAmount !== '' && (Number(discountAmount) < 1 || Number(discountAmount) > amountDue)}
            invalidText={t('discountAmountInvalid', 'Amount must be greater than zero and not exceed the balance')}
            onChange={(_event, state) => setDiscountAmount(String(state.value))}
          />
        )}
      </Modal>
      {documentPreview === 'invoice' && mappedBill && (
        <InvoicePreview bill={mappedBill} onClose={() => setDocumentPreview(null)} />
      )}
      {documentPreview === 'receipt' && <ReceiptPreview billUuid={billUuid} onClose={() => setDocumentPreview(null)} />}
    </>
  );
};

/** The registered finalize-bill-modal: the same content in a modal. */
const FinalizeBill: React.FC<FinalizeBillProps> = ({ billUuid, closeModal }) => {
  const { t } = useTranslation();
  return (
    <>
      <ModalHeader closeModal={closeModal} title={t('bill', 'Bill')} />
      <ModalBody className={modalStyles.standardModal}>
        <FinalizeBillContent billUuid={billUuid} />
      </ModalBody>
      <ModalFooter className={modalStyles.standardModal}>
        <Button kind="secondary" onClick={closeModal}>
          {t('close', 'Close')}
        </Button>
      </ModalFooter>
    </>
  );
};

export default FinalizeBill;
