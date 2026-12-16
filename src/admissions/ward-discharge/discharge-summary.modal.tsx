import React, { useRef, useState } from 'react';
import dayjs from 'dayjs';
import { useReactToPrint } from 'react-to-print';
import { Button, InlineLoading, InlineNotification, ModalBody, ModalHeader } from '@carbon/react';
import { DocumentDownload, Printer } from '@carbon/react/icons';
import { interpolateUrl, showSnackbar } from '@openmrs/esm-framework';
import { type DischargeSummaryTarget } from './open-discharge-summary';
import { downloadElementAsPdf } from '../../shared/utils/download-element-as-pdf';
import { useDischargeSummary } from './use-discharge-summary';
import DischargeSummaryDocument from './discharge-summary-document.component';
import styles from './discharge-summary.scss';

interface DischargeSummaryModalProps extends DischargeSummaryTarget {
  closeModal: () => void;
}

/** View, print or download a patient's ward discharge summary. Registered as a framework modal. */
const DischargeSummaryModal: React.FC<DischargeSummaryModalProps> = ({
  closeModal,
  patientUuid,
  encounterUuid,
  before,
}) => {
  const { data, error, isLoading } = useDischargeSummary({ patientUuid, encounterUuid, before });
  const documentRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);

  const name = data?.biodata.fullName || patientUuid;
  const fileName = `Discharge-summary-${name}-${data ? dayjs(data.recordedAtIso).format('YYYY-MM-DD') : ''}`
    .replace(/[^\w-]+/g, '-')
    .replace(/-+/g, '-');

  const print = useReactToPrint({
    contentRef: documentRef,
    documentTitle: fileName,
    pageStyle: '@page { size: A4; margin: 10mm; }',
  });

  const download = async () => {
    if (!documentRef.current) return;
    setDownloading(true);
    try {
      await downloadElementAsPdf(documentRef.current, fileName, { footerText: data?.footerText });
    } catch (e) {
      showSnackbar({ kind: 'error', title: 'Could not create the PDF', subtitle: (e as Error)?.message ?? '' });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <ModalHeader title="Discharge summary" closeModal={closeModal} />
      <ModalBody>
        {isLoading && <InlineLoading description="Loading discharge summary…" />}
        {error && (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load the discharge summary."
            subtitle={(error as Error).message}
          />
        )}
        {!isLoading && !error && data === null && (
          <InlineNotification
            kind="info"
            lowContrast
            hideCloseButton
            title="No discharge summary found."
            subtitle="A summary appears here once the discharge form has been saved for this patient."
          />
        )}
        {data && (
          <>
            <div className={styles.actions}>
              <Button kind="tertiary" size="sm" renderIcon={Printer} onClick={() => print()}>
                Print
              </Button>
              <Button
                kind="primary"
                size="sm"
                renderIcon={DocumentDownload}
                disabled={downloading}
                onClick={() => void download()}
              >
                {downloading ? 'Preparing PDF…' : 'Download PDF'}
              </Button>
            </div>
            <DischargeSummaryDocument ref={documentRef} model={data} resolveUrl={interpolateUrl} />
          </>
        )}
      </ModalBody>
    </>
  );
};

export default DischargeSummaryModal;
