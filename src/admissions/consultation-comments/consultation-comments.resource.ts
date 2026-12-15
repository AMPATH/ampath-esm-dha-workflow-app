import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import dayjs from 'dayjs';

export type ConsultationCommentsResult = {
  encounterUuid: string;
  encounterDatetime: string;
  providerDisplay: string;
  commentText: string;
};

type EncounterObs = {
  uuid?: string;
  voided?: boolean;
  value?: unknown;
  valueText?: string;
  concept?: { uuid?: string; display?: string };
};

type EncounterProvider = {
  display?: string;
  provider?: { display?: string };
};

type EncounterRow = {
  uuid?: string;
  encounterDatetime?: string;
  encounterProviders?: EncounterProvider[];
  obs?: EncounterObs[];
};

function obsText(obs: EncounterObs): string {
  if (typeof obs.valueText === 'string' && obs.valueText.trim()) {
    return obs.valueText.trim();
  }
  const value = obs.value;
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (value && typeof value === 'object' && 'display' in value) {
    const display = (value as { display?: string }).display;
    if (typeof display === 'string' && display.trim()) {
      return display.trim();
    }
  }
  return '';
}

/**
 * Latest clinical (consultation) encounter for the patient, with admission-instructions
 * comment text when present. Returns null when there is no encounter or no comment obs.
 */
export async function fetchLatestConsultationComments(
  patientUuid: string,
  clinicalEncounterTypeUuid: string,
  admissionInstructionsConceptUuid: string,
): Promise<ConsultationCommentsResult | null> {
  if (!patientUuid || !clinicalEncounterTypeUuid || !admissionInstructionsConceptUuid) {
    return null;
  }

  const qs = new URLSearchParams({
    patient: patientUuid,
    encounterType: clinicalEncounterTypeUuid,
    v: 'custom:(uuid,encounterDatetime,encounterProviders:(display,provider:(display)),obs:(uuid,voided,concept:(uuid,display),value,valueText))',
    limit: '20',
  });

  const res = await openmrsFetch(`${restBaseUrl}/encounter?${qs.toString()}`);
  const results = (res?.data?.results ?? []) as EncounterRow[];
  if (!results.length) {
    return null;
  }

  const sorted = [...results].sort((a, b) => {
    const ta = dayjs(String(a.encounterDatetime ?? '')).valueOf() || 0;
    const tb = dayjs(String(b.encounterDatetime ?? '')).valueOf() || 0;
    return tb - ta;
  });

  const encounter = sorted[0];
  if (!encounter?.uuid) {
    return null;
  }

  const commentObs = (encounter.obs ?? []).find(
    (o) =>
      !o.voided &&
      String(o.concept?.uuid ?? '') === admissionInstructionsConceptUuid &&
      obsText(o).length > 0,
  );

  if (!commentObs) {
    return null;
  }

  const providerDisplay =
    encounter.encounterProviders
      ?.map((p) => p.provider?.display || p.display || '')
      .find((d) => d.trim())
      ?.trim() ?? '';

  return {
    encounterUuid: encounter.uuid,
    encounterDatetime: String(encounter.encounterDatetime ?? ''),
    providerDisplay,
    commentText: obsText(commentObs),
  };
}
