/**
 * SHA / DHA eClaims status vocabulary for the facility-bills tabs.
 *
 * The claim lifecycle extends the codebase's original ClaimStatus set with the states
 * seen in live claim data (AUTHORIZED, VALID, DISPATCHED) and the terminal states a
 * claim/preauth can reach (CANCELLED, EXPIRED). Payment statuses (PENDING / PARTIALLY
 * PAID / PAID) are the cash side and get their own list.
 */

type TagType = 'gray' | 'blue' | 'green' | 'teal' | 'red' | 'magenta' | 'purple' | 'cyan' | 'warm-gray';

/** A status sub-tab grouping one or more raw statuses under a single label. */
export interface StatusBucket {
  key: string;
  label: string;
  statuses: string[];
}

// Preauthorisation buckets — shown under the Preauths tab (HIE preview statuses).
export const PREAUTH_BUCKETS: StatusBucket[] = [
  {
    key: 'pending',
    label: 'Pending',
    // Awaiting doctor SMS approval (and other not-yet-payer-review states).
    statuses: [
      'PENDING_DOCTOR_APPROVAL',
      'DOCTOR_REQUEST_SENT',
      'DOCTOR_REQUEST_FAILED',
      'DRAFT',
      'PREAUTH_PENDING',
    ],
  },
  {
    key: 'submitted',
    label: 'Submitted',
    // Doctor approved; with payer for review.
    statuses: ['ACTIVE', 'SUBMITTED', 'PENDING'],
  },
  {
    key: 'approved',
    label: 'Approved',
    statuses: ['FINALISED', 'FINALIZED', 'APPROVED'],
  },
  {
    key: 'rejected',
    label: 'Rejected',
    statuses: ['REJECTED', 'DECLINED', 'FAILED'],
  },
  {
    key: 'resubmission',
    label: 'Needs resubmission',
    statuses: ['RECALLED', 'PENDING_CLARIFICATION', 'CLARIFICATION_AFTER_AUTOMATIC_CHECKS'],
  },
  {
    key: 'closed',
    label: 'Closed',
    statuses: ['CANCELLED', 'EXPIRED'],
  },
];

/** Which Preauthorizations bucket a HIE preview status belongs to. */
export function preauthBucketKeyForStatus(status: string): string {
  const s = (status || '').trim().toUpperCase();
  for (const bucket of PREAUTH_BUCKETS) {
    if (bucket.statuses.some((x) => x.toUpperCase() === s)) {
      return bucket.key;
    }
  }
  return 'pending';
}

/** Human label + Carbon Tag colour for any claim / preauth / payment status. */
export function statusMeta(status: string): { label: string; tag: TagType } {
  switch ((status ?? '').trim().toUpperCase()) {
    // Phase 1 — preparation, still ours.
    case 'DRAFT':
      return { label: 'Draft', tag: 'gray' };
    case 'SUBMISSION_READY':
      return { label: 'Ready to submit', tag: 'cyan' };
    case 'ON_HOLD':
      return { label: 'On hold', tag: 'warm-gray' };
    case 'TIME_BARRED':
      return { label: 'Time barred', tag: 'red' };
    case 'PREAUTH_PENDING':
      return { label: 'Preauth pending', tag: 'purple' };
    // Phase 2 — submission & dispatch.
    case 'SUBMITTED':
      return { label: 'Submitted', tag: 'blue' };
    case 'DISPATCHED':
      return { label: 'Dispatched', tag: 'blue' };
    case 'FAILED_TO_SUBMIT':
      return { label: 'Failed to submit', tag: 'red' };
    // Phase 3 — with the payer, and what it hands back.
    case 'SUBMITTED_PAYER':
      return { label: 'With payer', tag: 'blue' };
    case 'AUTOMATIC_CHECKS_DONE':
      return { label: 'Checks passed', tag: 'teal' };
    case 'DRAFT_RESUBMIT':
      return { label: 'Awaiting resubmission', tag: 'magenta' };
    case 'DRAFT_RESUBMIT_DOCUMENTS':
      return { label: 'Awaiting documents', tag: 'magenta' };
    case 'AUTHORIZED':
      return { label: 'Authorized', tag: 'cyan' };
    case 'APPROVED':
      return { label: 'Approved', tag: 'teal' };
    case 'VALID':
      return { label: 'Valid', tag: 'green' };
    case 'REJECTED':
      return { label: 'Rejected', tag: 'red' };
    case 'RECALLED':
      return { label: 'Recalled', tag: 'magenta' };
    case 'PENDING_CLARIFICATION':
    case 'CLARIFICATION_AFTER_AUTOMATIC_CHECKS':
      return { label: 'Needs clarification', tag: 'magenta' };
    case 'PAID':
      return { label: 'Paid', tag: 'green' };
    // Phase 4 — terminal.
    case 'CLOSED':
      return { label: 'Closed', tag: 'warm-gray' };
    case 'CANCELLED':
      return { label: 'Cancelled', tag: 'warm-gray' };
    case 'EXPIRED':
      return { label: 'Expired', tag: 'red' };
    // Payment (cash) side
    case 'PENDING':
      return { label: 'Pending', tag: 'gray' };
    case 'POSTED':
    case 'PARTIALLY PAID':
      return { label: 'Partially paid', tag: 'teal' };
    default:
      return { label: status || '—', tag: 'gray' };
  }
}
