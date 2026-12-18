import React, { forwardRef } from 'react';
import dayjs from 'dayjs';
import { interpolateUrl } from '@openmrs/esm-framework';
import DischargeSummaryDocument from './discharge-summary-document.component';
import { useDischargeSummary } from './use-discharge-summary';

/** Marks an element for the paginated renderer (`renderElementToPdf`). */
export const PAGED_PDF_LAYOUT = 'paged';

interface DischargeSummaryAttachmentProps {
  patientUuid: string;
  /** The claim's visit date: the summary must be from the stay covering it. */
  visitDate?: string;
}

/**
 * The discharge summary as a claim attachment: rendered off screen by the billing attachment
 * generator, which turns it into a PDF. With `visitDate` it is the summary of the stay that
 * covers that date, never another stay's. When there is nothing to attach the element says why
 * in `data-pdf-unavailable`, and the generator shows that instead of attaching an empty page.
 */
const DischargeSummaryAttachment = forwardRef<HTMLDivElement, DischargeSummaryAttachmentProps>(
  ({ patientUuid, visitDate }, ref) => {
    const { data, error, isLoading } = useDischargeSummary({ patientUuid, visitDate }, { pollWhileMissing: true });

    let unavailable: string | undefined;
    if (isLoading) {
      unavailable = 'The discharge summary is still loading. Try again in a moment.';
    } else if (error) {
      unavailable = `Could not load the discharge summary: ${error.message}`;
    } else if (!data) {
      unavailable = visitDate
        ? `No discharge summary has been saved for the admission covering ${dayjs(visitDate).format('DD MMM YYYY')}. Complete the ward or maternity discharge form for that admission first.`
        : 'No discharge summary has been saved for this patient. Complete the ward or maternity discharge form first.';
    }

    return (
      <div
        ref={ref}
        data-pdf-layout={PAGED_PDF_LAYOUT}
        data-pdf-unavailable={unavailable}
        data-pdf-footer={data?.footerText}
        style={{ width: '820px' }}
      >
        {data && <DischargeSummaryDocument model={data} resolveUrl={interpolateUrl} />}
      </div>
    );
  },
);

export default DischargeSummaryAttachment;
