import React, { forwardRef } from 'react';
import { interpolateUrl } from '@openmrs/esm-framework';
import DischargeSummaryDocument from './discharge-summary-document.component';
import { useDischargeSummary } from './use-discharge-summary';

/**
 * The discharge summary as a claim attachment: rendered off screen by the billing attachment
 * generator, which turns it into a PDF. When there is nothing to attach the element says why in
 * `data-pdf-unavailable`, and the generator shows that instead of attaching an empty page.
 */
const DischargeSummaryAttachment = forwardRef<HTMLDivElement, { patientUuid: string }>(({ patientUuid }, ref) => {
  const { data, error, isLoading } = useDischargeSummary({ patientUuid });

  const unavailable = isLoading
    ? 'The discharge summary is still loading. Try again in a moment.'
    : error
      ? `Could not load the discharge summary: ${error.message}`
      : !data
        ? 'No discharge summary has been saved for this patient. Complete the ward discharge form first.'
        : undefined;

  return (
    <div ref={ref} data-pdf-unavailable={unavailable} data-pdf-footer={data?.footerText} style={{ width: '820px' }}>
      {data && <DischargeSummaryDocument model={data} resolveUrl={interpolateUrl} />}
    </div>
  );
});

export default DischargeSummaryAttachment;
