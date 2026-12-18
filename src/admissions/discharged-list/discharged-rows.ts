import { type FhirEncounter } from '../types';

export type DischargeStatus = 'discharged' | 'bed-not-released';

export interface DischargedRow {
  key: string;
  patientUuid: string;
  /** FHIR subject display: "Name (ID: …)". */
  patientDisplay: string;
  /** Date of the latest discharge encounter of the stay. */
  date: string;
  status: DischargeStatus;
}

const patientUuidOf = (e: FhirEncounter) => e.subject?.reference?.split('/').pop() ?? '';
const typeUuidsOf = (e: FhirEncounter) => (e.type ?? []).flatMap((t) => t.coding ?? []).map((c) => c.code);

/**
 * One row per discharged stay, from the final DISCHARGE encounters and the discharge-form encounters
 * (maternity or general discharge form). A stay is the patient's visit (FHIR `partOf`), or the patient
 * when the visit is not given.
 *
 * A stay with the final DISCHARGE encounter is discharged. A stay with only a discharge form is discharged
 * when the patient no longer holds a bed; while they do, it is listed as "bed not released" so its summary
 * can still be printed, and the patient stays on Awaiting Discharge for the final step.
 */
export function buildDischargedRows(
  encounters: FhirEncounter[],
  finalDischargeTypeUuid: string,
  patientsInBeds: Set<string>,
): DischargedRow[] {
  const stays = new Map<string, { latest: FhirEncounter; hasFinal: boolean }>();

  encounters.forEach((e) => {
    const patientUuid = patientUuidOf(e);
    if (!patientUuid || !e.period?.start) return;
    const key = `${patientUuid}|${e.partOf?.reference ?? ''}`;
    const isFinal = typeUuidsOf(e).includes(finalDischargeTypeUuid);
    const stay = stays.get(key);
    if (!stay) {
      stays.set(key, { latest: e, hasFinal: isFinal });
      return;
    }
    stay.hasFinal = stay.hasFinal || isFinal;
    if (new Date(e.period.start).getTime() > new Date(stay.latest.period.start).getTime()) {
      stay.latest = e;
    }
  });

  return [...stays.entries()]
    .map(([key, { latest, hasFinal }]) => {
      const patientUuid = patientUuidOf(latest);
      return {
        key,
        patientUuid,
        patientDisplay: latest.subject?.display ?? '',
        date: latest.period.start,
        status: (hasFinal || !patientsInBeds.has(patientUuid) ? 'discharged' : 'bed-not-released') as DischargeStatus,
      };
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}
