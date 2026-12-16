import { showModal } from '@openmrs/esm-framework';

export const DISCHARGE_SUMMARY_MODAL = 'ward-discharge-summary-modal';

export interface DischargeSummaryTarget {
  patientUuid: string;
  /** Show this summary encounter. */
  encounterUuid?: string;
  /** Otherwise the latest summary at or before this time (e.g. the final discharge), or the latest overall. */
  before?: string;
  /** Or the summary of the stay covering this day (e.g. a claim's visit date); none if no stay covers it. */
  visitDate?: string;
}

/** Opens the discharge summary (view / print / download PDF) from anywhere, e.g. after the form has closed. */
export function openDischargeSummary(target: DischargeSummaryTarget) {
  const dispose = showModal(DISCHARGE_SUMMARY_MODAL, { ...target, closeModal: () => dispose(), size: 'lg' });
}
