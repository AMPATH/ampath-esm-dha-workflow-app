import { getDischargeSummary } from '../../../../maternity-discharge.resource';
import { type VisitSummaryResponse } from '../../../v3/patient-bill-details/attachments/type';

/**
 * Whether the EMR holds what a generated document is built from.
 *
 * The generators render whatever they receive, so a form nobody has filled in still
 * produces a PDF: headings, the patient's name, and dashes where the content should be.
 * Attached to a claim, that reads to SHA as the document itself. This checks the
 * document's source before it is generated, so the user is told what to fill in instead.
 */
export type DocumentReadiness = { ready: true } | { ready: false; reason: string };

export interface ReadinessContext {
  locationUuid?: string;
  patientUuid?: string;
  bill?: any;
  /** The maternity discharge summary is used when the intervention covers a birth. */
  isBirthDischarge?: boolean;
}

const READY: DocumentReadiness = { ready: true };
const notReady = (reason: string): DocumentReadiness => ({ ready: false, reason });

const hasText = (value?: string | null): boolean => {
  const text = (value ?? '').trim();
  return text !== '' && text !== '—' && text !== '-';
};

const hasBillItems = (bill: any): boolean =>
  Array.isArray(bill) ? bill.length > 0 : Boolean(bill && Object.keys(bill).length > 0);

const hasNotesOfType = (summary: VisitSummaryResponse, encounterTypes: string[]): boolean =>
  (summary.clinicalNotes ?? []).some(
    (note) => encounterTypes.includes(note.encounterType) && (note.fields ?? []).some((f) => hasText(f.value)),
  );

const hasClinicalNotes = (summary: VisitSummaryResponse): boolean => {
  const soap = summary.soapNote;
  const soapFilled = Boolean(
    soap && (hasText(soap.subjective) || hasText(soap.objective) || hasText(soap.assessment) || hasText(soap.plan)),
  );
  const notesFilled = (summary.clinicalNotes ?? []).some((note) => (note.fields ?? []).some((f) => hasText(f.value)));
  return soapFilled || notesFilled;
};

const hasDischargeDetails = (summary: VisitSummaryResponse): boolean => {
  const details = summary.inpatientDetails;
  return Boolean(
    details &&
    (hasText(details.dischargeDate) ||
      hasText(details.diagnosis) ||
      hasText(details.admissionReason) ||
      hasText(details.otherConditions)),
  );
};

const hasLabResults = (summary: VisitSummaryResponse): boolean =>
  (summary.labOrders ?? []).some((order) => (order.results ?? []).length > 0);

// The dialysis chart reads these encounter types (see dialysis-helper.ts).
const DIALYSIS_ENCOUNTER_TYPES = ['DOCTORNOTES', 'INTRADIALYTIC', 'HEMODIALYSIS'];

// Generators that render built-in sample data rather than anything from the EMR. What
// they produce describes no real patient, so they are refused until wired to real data.
const SAMPLE_DATA_ONLY = new Set(['PROFORMA_INVOICE', 'ULTRASOUND_REPORT']);

export const CASE_SUMMARY_SOURCED = new Set([
  'CASE_SUMMARY',
  'MEDICAL_REPORT',
  'GENERAL_DISCHARGE_SUMMARY',
  'DISCHARGE_SUMMARY',
  'DIALYSIS_CHART',
  'LAB_RESULTS',
]);

/**
 * Checks one document type. `loadCaseSummary` is passed in so the caller decides when the
 * case summary is fetched; it should be fresh on every attempt, since the point is to let
 * the user fill the form in and try again.
 */
export async function checkDocumentReadiness(
  docType: string,
  context: ReadinessContext,
  loadCaseSummary: () => Promise<VisitSummaryResponse | null>,
): Promise<DocumentReadiness> {
  const type = docType.trim().toUpperCase();

  if (SAMPLE_DATA_ONLY.has(type)) {
    return notReady('This document cannot be generated from the EMR yet. Upload a signed copy instead.');
  }

  if (type === 'INVOICE' || type === 'FINAL_BILL') {
    return hasBillItems(context.bill)
      ? READY
      : notReady('The bill has no items yet. Add the bill items, then try again.');
  }

  if (type === 'DISCHARGE_SUMMARY' && context.isBirthDischarge) {
    const crNo = context.bill?.cr_no ?? context.bill?.[0]?.cr_no;
    const amrsId = context.bill?.amrs_universal_id ?? context.bill?.[0]?.amrs_universal_id;
    const summary = crNo || amrsId ? await getDischargeSummary(crNo, amrsId) : null;
    return summary ? READY : notReady('The maternity discharge form has not been filled. Fill it in, then try again.');
  }

  if (!CASE_SUMMARY_SOURCED.has(type)) {
    // No content check for this type (e.g. the death notice, which is gated on its form).
    return READY;
  }

  if (!context.locationUuid || !context.patientUuid) {
    return notReady('The patient or location is not known, so the record could not be checked.');
  }

  const summary = await loadCaseSummary();
  if (!summary) {
    return notReady('The patient record could not be loaded. Try again in a moment.');
  }

  switch (type) {
    case 'CASE_SUMMARY':
    case 'MEDICAL_REPORT':
      return hasClinicalNotes(summary)
        ? READY
        : notReady('No clinical notes have been filled for this visit. Fill in the clinician notes, then try again.');
    case 'GENERAL_DISCHARGE_SUMMARY':
    case 'DISCHARGE_SUMMARY':
      return hasDischargeDetails(summary)
        ? READY
        : notReady('The discharge form has not been filled for this admission. Fill it in, then try again.');
    case 'DIALYSIS_CHART':
      return hasNotesOfType(summary, DIALYSIS_ENCOUNTER_TYPES)
        ? READY
        : notReady('No dialysis session has been recorded. Fill in the dialysis forms, then try again.');
    case 'LAB_RESULTS':
      return hasLabResults(summary)
        ? READY
        : notReady('No lab results have been entered yet. Enter the results, then try again.');
    default:
      return READY;
  }
}
