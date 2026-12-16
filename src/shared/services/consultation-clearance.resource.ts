/**
 * Consultation clearance — links the triage queue to accounts.
 *
 * When a visit starts and the patient joins the triage/walk-in queue, a
 * consultation bill is raised here. The patient sits in the queue "Awaiting
 * clearance" until the fee is settled (cash) — or is auto-cleared when exempt.
 * Once cleared, they can be called from the queue.
 *
 * DEMO STUB: an in-memory store shared across the registry and billing screens.
 * Replace createConsultationClearance with the real bill-creation call and the
 * getters with your billing/queue read endpoints.
 */

export type ClearanceStatus = 'AWAITING_PAYMENT' | 'CLEARED';

export interface ConsultationClearance {
  id: string;
  patientName: string;
  crNumber: string;
  locationUuid: string;
  queue: string; // triage / walk-in room
  visitType: string;
  payer: string; // Cash | Exempt | SHA | <insurer>
  amount: number;
  status: ClearanceStatus;
  createdAt: string;
}

// DEMO persistence: kept in localStorage so records survive the full-page
// redirect from registration to the triage queue / accounting screens.
const STORAGE_KEY = 'dha_consultation_clearance';

function load(): ConsultationClearance[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]') as ConsultationClearance[];
  } catch {
    return [];
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function getConsultationClearances(
  status?: ClearanceStatus,
  locationUuid?: string,
): Promise<ConsultationClearance[]> {
  await wait(250);
  return load()
    .filter((r) => (!status || r.status === status) && (!locationUuid || r.locationUuid === locationUuid))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function getClearanceCounts(locationUuid?: string, date?: string): Promise<{ awaiting: number }> {
  await wait(50);
  // Filter by date (createdAt) so the tab counts match the date-filtered tables.
  const scoped = load().filter(
    (r) =>
      (!locationUuid || r.locationUuid === locationUuid) &&
      (!date || new Date(r.createdAt).toLocaleDateString('en-CA') === date),
  );
  // Awaiting payment is the CASH queue (SHA is cleared under Pending clearance),
  // so the count must exclude SHA payers to match the rows shown in the table.
  return {
    awaiting: scoped.filter((r) => r.status === 'AWAITING_PAYMENT' && !/sha|shif/i.test(r.payer)).length,
  };
}
