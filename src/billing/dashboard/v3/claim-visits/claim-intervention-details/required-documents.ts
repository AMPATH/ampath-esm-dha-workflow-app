import { ApplicableDocumentType, type ClaimAttachment, type VisitIntervention } from '../../types';
import { PREAUTH_BUCKETS, preauthBucketKeyForStatus } from '../../../v2/facility-bills/claim-status';

export interface RequiredDocumentStatus {
  /** Normalised code, e.g. CLAIM_FORM — the value the attachment API takes. */
  docType: string;
  /** Readable name, e.g. "Claim form". */
  label: string;
  attached: boolean;
  /** The claim's stored attachment for this document, when there is one. */
  attachment?: ClaimAttachment;
}

const normalise = (value?: string | null): string => (value ?? '').trim().toUpperCase();

/**
 * Documents the system makes from the patient record (the Generate panel has a template for each).
 * A wrong one is fixed by regenerating it, not by uploading a different file.
 */
export const EMR_GENERATED_DOC_TYPES: ReadonlySet<string> = new Set([
  'INVOICE',
  'FINAL_BILL',
  'DISCHARGE_SUMMARY',
  'GENERAL_DISCHARGE_SUMMARY',
  'MEDICAL_REPORT',
  'CASE_SUMMARY',
  'DIALYSIS_CHART',
  'LAB_RESULTS',
  'PROFORMA_INVOICE',
  'ULTRASOUND_REPORT',
  ApplicableDocumentType.DEATH_NOTICE,
]);

export const isGeneratedFromEmr = (docType: string): boolean => EMR_GENERATED_DOC_TYPES.has(normalise(docType));

/**
 * The claim's copy of one document for one intervention. When a document was changed while the
 * claim was a draft the claim can hold more than one copy: the last one added is the current one.
 */
export function latestClaimAttachment(
  claimAttachments: ClaimAttachment[] = [],
  interventionCode: string,
  docType: string,
): ClaimAttachment | undefined {
  const code = normalise(interventionCode);
  const type = normalise(docType);
  return [...claimAttachments]
    .reverse()
    .find((a) => normalise(a.intervention_code) === code && normalise(a.attachment_type) === type);
}

/** "DISCHARGE_SUMMARY" -> "Discharge summary". */
export const humanizeDocType = (docType: string): string => {
  const spaced = docType.replace(/_/g, ' ').trim().toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/**
 * The documents an intervention needs and whether each is already on the claim.
 *
 * `applicable_document_types` comes back from the HIE with repeats (FINAL_BILL and
 * CLAIM_FORM two or three times over), so it is deduplicated. A reported death adds a
 * death notice, as the generate workspace does.
 */
export function requiredDocumentsFor(
  intervention: VisitIntervention,
  claimAttachments: ClaimAttachment[] = [],
  hasDeathNotice = false,
): RequiredDocumentStatus[] {
  const docTypes = Array.from(
    new Set((intervention.applicable_document_types ?? []).map((docType) => normalise(docType)).filter(Boolean)),
  );
  if (hasDeathNotice && !docTypes.includes(ApplicableDocumentType.DEATH_NOTICE)) {
    docTypes.push(ApplicableDocumentType.DEATH_NOTICE);
  }

  return docTypes.map((docType) => {
    const attachment = latestClaimAttachment(claimAttachments, intervention.intervention_code, docType);
    return { docType, label: humanizeDocType(docType), attached: Boolean(attachment), attachment };
  });
}

export interface MissingDocumentsSummary {
  intervention: VisitIntervention;
  missing: RequiredDocumentStatus[];
}

/** Active interventions that still lack at least one required document. */
export function missingDocumentsByIntervention(
  interventions: VisitIntervention[] = [],
  claimAttachments: ClaimAttachment[] = [],
  hasDeathNotice = false,
): MissingDocumentsSummary[] {
  return interventions
    .filter((iv) => normalise(iv.workflow_state) === 'ACTIVE')
    .map((intervention) => ({
      intervention,
      missing: requiredDocumentsFor(intervention, claimAttachments, hasDeathNotice).filter((doc) => !doc.attached),
    }))
    .filter((entry) => entry.missing.length > 0);
}

export interface AttachmentPreauthGate {
  /** Attaching is not possible yet. */
  locked: boolean;
  /** Where the preauth stands, in a few words, e.g. "Preauth rejected". */
  title: string;
  /** What to do, and when documents can be attached. */
  message: string;
  /** The next step in two or three words, for a one-line note: "resubmit first". */
  hint: string;
  /** How it reads at a glance: waiting on SHA (info), turned down (error), not started (neutral). */
  tone: 'info' | 'error' | 'neutral';
}

const WHEN_APPROVED = 'Documents can be attached once SHA approves it.';

/**
 * SHA takes claim documents for an intervention that needs a preauth only once that preauth is
 * approved. Null when nothing stands in the way: no preauth needed, or it is approved.
 *
 * `loading` is the preauth check still running. When the check itself failed (`checkFailed`)
 * attaching is left open and the HIE has the last word, rather than blocking on our own error.
 */
export function attachmentPreauthGate(
  needsPreauth: boolean | undefined,
  preauthStatus: string | undefined,
  { loading = false, checkFailed = false }: { loading?: boolean; checkFailed?: boolean } = {},
): AttachmentPreauthGate | null {
  if (!needsPreauth || checkFailed) {
    return null;
  }
  if (loading) {
    return { locked: true, title: 'Checking the preauth…', message: '', hint: '', tone: 'neutral' };
  }
  const status = (preauthStatus ?? '').trim();
  if (!status) {
    return {
      locked: true,
      title: 'Preauth needed',
      message: `Raise the preauth first. ${WHEN_APPROVED}`,
      hint: 'raise it first',
      tone: 'neutral',
    };
  }
  const bucket = preauthBucketKeyForStatus(status);
  if (bucket === 'approved') {
    return null;
  }
  // Named like the Preauthorizations tab's lists: ACTIVE is "submitted" (with SHA), not "active".
  const bucketLabel = PREAUTH_BUCKETS.find((b) => b.key === bucket)?.label ?? status;
  const title = `Preauth ${bucketLabel.toLowerCase()}`;
  if (bucket === 'pending' || bucket === 'submitted') {
    return { locked: true, title, message: `Waiting for SHA. ${WHEN_APPROVED}`, hint: 'awaiting SHA', tone: 'info' };
  }
  return {
    locked: true,
    title,
    message: `Resubmit the preauth. ${WHEN_APPROVED}`,
    hint: 'resubmit first',
    tone: 'error',
  };
}
