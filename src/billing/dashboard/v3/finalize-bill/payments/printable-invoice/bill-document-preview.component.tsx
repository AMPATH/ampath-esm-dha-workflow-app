import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, InlineLoading, SkeletonPlaceholder, SkeletonText } from '@carbon/react';
import { Download, Printer } from '@carbon/react/icons';
import DetailsModal from '../../../shared/details-modal.component';
import { openmrsFetch, restBaseUrl, usePatient } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { useDefaultFacility } from '../../finalize-bill.resource';
import { type MappedBill } from '../../types';
import PrintableInvoice from './printable-invoice.component';
import styles from './bill-document-preview.scss';

const downloadPdf = (url: string, filename: string) => {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
};

export const InvoicePreview: React.FC<{ bill: MappedBill; onClose: () => void }> = ({ bill, onClose }) => {
  const { t } = useTranslation();
  const { patient, isLoading, error } = usePatient(bill.patientUuid);
  const { data: facility } = useDefaultFacility();
  const invoiceRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [invoiceUrl, setInvoiceUrl] = useState<string>();
  const [generationError, setGenerationError] = useState(false);
  const patientReady = Boolean(patient) && !error;

  // Generate once per bill. The parent re-renders with new bill/patient/facility objects while
  // its data refreshes; restarting on each of those meant the PDF never finished.
  useEffect(() => {
    if (!patientReady || !invoiceRef.current) return;
    const invoiceElement = invoiceRef.current;
    let cancelled = false;
    let objectUrl: string;
    setInvoiceUrl(undefined);
    setGenerationError(false);

    const generateInvoice = async () => {
      try {
        const { default: html2pdf } = await import('html2pdf.js');
        const blob: Blob = await html2pdf()
          .set({ margin: 10, filename: `invoice_${bill.uuid}.pdf`, jsPDF: { unit: 'mm', format: 'a4' } })
          .from(invoiceElement)
          .outputPdf('blob');
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setInvoiceUrl(objectUrl);
      } catch (generationFailure) {
        if (!cancelled) setGenerationError(true);
      }
    };
    generateInvoice();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill.uuid, patientReady]);

  const failed = error || generationError || (!isLoading && !patient);

  const printInvoice = () => {
    const frameWindow = frameRef.current?.contentWindow;
    if (frameWindow) {
      frameWindow.focus();
      frameWindow.print();
    } else if (invoiceUrl) {
      window.open(invoiceUrl, '_blank', 'noopener');
    }
  };

  return createPortal(
    <DetailsModal
      open
      onClose={onClose}
      title={t('invoicePreview', 'Invoice preview')}
      className={styles.documentModal}
      bodyClassName={styles.documentBody}
      footerNote={
        invoiceUrl ? t('pdfViewerDownloadHint', 'Use the PDF viewer toolbar to download this document.') : null
      }
      actions={
        <Button kind="primary" size="sm" renderIcon={Printer} disabled={!invoiceUrl} onClick={printInvoice}>
          {t('print', 'Print')}
        </Button>
      }
    >
      {failed ? (
        <p role="alert" className={styles.documentError}>
          {t('invoiceLoadFailed', 'Could not load the invoice. Please try again.')}
        </p>
      ) : invoiceUrl ? (
        <iframe
          ref={frameRef}
          title={t('invoicePreview', 'Invoice preview')}
          src={invoiceUrl}
          className={styles.documentFrame}
        />
      ) : (
        <div className={styles.generating} aria-busy="true">
          <div className={styles.pageSkeleton} aria-hidden="true">
            <div className={styles.pageHeader}>
              <SkeletonPlaceholder className={styles.logo} />
              <div className={styles.pageHeaderText}>
                <SkeletonText width="60%" />
                <SkeletonText width="40%" />
              </div>
            </div>
            <SkeletonText paragraph lineCount={3} />
            <div className={styles.pageTable}>
              <SkeletonText paragraph lineCount={6} />
            </div>
            <SkeletonText width="35%" className={styles.pageTotal} />
          </div>
          <InlineLoading description={t('preparingInvoice', 'Preparing invoice...')} />
        </div>
      )}
      {patient && !error && (
        <div aria-hidden="true" className={styles.offscreen}>
          <PrintableInvoice bill={bill} patient={patient} defaultFacility={facility} componentRef={invoiceRef} />
        </div>
      )}
    </DetailsModal>,
    document.body,
  );
};

export const ReceiptPreview: React.FC<{ billUuid: string; onClose: () => void }> = ({ billUuid, onClose }) => {
  const { t } = useTranslation();
  const [receiptUrl, setReceiptUrl] = useState<string>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string;
    const loadReceipt = async () => {
      try {
        const response = await openmrsFetch(`${restBaseUrl}/billing/receipt?billUuid=${encodeURIComponent(billUuid)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/pdf' },
        });
        if (!response.headers.get('content-type')?.toLowerCase().includes('application/pdf')) {
          throw new Error('Receipt is not a PDF');
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setReceiptUrl(objectUrl);
      } catch (loadError) {
        if (!controller.signal.aborted) setError(true);
      }
    };
    loadReceipt();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [billUuid]);

  const downloadReceipt = () => {
    if (!receiptUrl) return;
    downloadPdf(receiptUrl, `receipt_${billUuid}.pdf`);
  };

  return createPortal(
    <DetailsModal
      open
      onClose={onClose}
      title={t('receiptPreview', 'Receipt preview')}
      className={styles.documentModal}
      bodyClassName={styles.documentBody}
      footerNote={receiptUrl ? t('pdfViewerPrintHint', 'Use the PDF viewer toolbar to print this document.') : null}
      actions={
        <Button kind="primary" size="sm" renderIcon={Download} disabled={!receiptUrl} onClick={downloadReceipt}>
          {t('downloadReceipt', 'Download receipt')}
        </Button>
      }
    >
      {error ? (
        <p role="alert" className={styles.documentError}>
          {t('receiptLoadFailed', 'Could not load the receipt. Please try again.')}
        </p>
      ) : receiptUrl ? (
        <>
          <p>{t('pdfViewerHint', 'Use the PDF viewer toolbar to print or download this document.')}</p>
          <iframe
            title={t('receiptPreview', 'Receipt preview')}
            src={receiptUrl}
            style={{ width: '100%', height: '65vh', border: 0 }}
          />
        </>
      ) : (
        <div className={styles.generating} aria-busy="true">
          <InlineLoading description={t('loadingReceipt', 'Loading receipt...')} />
        </div>
      )}
    </DetailsModal>,
    document.body,
  );
};
