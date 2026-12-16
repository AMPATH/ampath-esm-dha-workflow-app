import { ApplicableDocumentType, type ClaimAttachment, type VisitIntervention } from '../../types';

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

  const code = normalise(intervention.intervention_code);
  return docTypes.map((docType) => {
    const attachment = claimAttachments.find(
      (a) => normalise(a.intervention_code) === code && normalise(a.attachment_type) === docType,
    );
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
