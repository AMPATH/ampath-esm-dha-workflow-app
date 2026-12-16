

const normalise = (value?: string): string => (value ?? '').trim().toUpperCase();

/**
 * States in which the claim's clinical content — billing lines and diagnoses — can
 * still be changed.
 *
 * DRAFT is the obvious one. DRAFT_RESUBMIT matters just as much: it is the state a
 * claim enters when it has been pulled back to answer a payer clarification, and the
 * docs describe it as editable. Treating only DRAFT as open would lock the very claims
 * that were handed back to be corrected.
 */
const CONTENT_EDITABLE_STATES = new Set<string>(['DRAFT', 'DRAFT_RESUBMIT']);

/**
 * States that accept attachments. A superset of the above: DRAFT_RESUBMIT_DOCUMENTS
 * exists specifically so missing documents can be supplied, without reopening the
 * lines and diagnoses.
 */
const DOCUMENT_EDITABLE_STATES = new Set<string>([...CONTENT_EDITABLE_STATES, 'DRAFT_RESUBMIT_DOCUMENTS']);

/**
 * Whether billing lines and diagnoses can still be added to this claim.
 *
 * An unrecognised or empty state answers `false`. Callers should already be holding
 * back while the claim is still loading; once it has arrived, a state we cannot place
 * is not a licence to offer writes the payer will refuse.
 */
export function canEditClaimContent(workflowState?: string): boolean {
  return CONTENT_EDITABLE_STATES.has(normalise(workflowState));
}

/** Whether attachments can still be added to this claim. */
export function canEditClaimDocuments(workflowState?: string): boolean {
  return DOCUMENT_EDITABLE_STATES.has(normalise(workflowState));
}
