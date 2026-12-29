import useSWR from 'swr';
import { getVisitCaseSummary } from '../../case-summary/case-summary.resource';
import { openmrsFetch, restBaseUrl, useConfig, useSession, type Visit } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
import { fetchPractitionerByNationalId } from '../../shared/ui/health-worker/health-worker.resource';
import { getEtlBaseUrl } from '../../shared/utils/get-base-url';
import { DISCHARGE_FIELD_KEYS } from '../config/adt-config.defaults';
import {
  dateOnly,
  DISCHARGE_FIELD_KINDS,
  type DiagnosisValue,
  type DischargeContext,
  type ExistingDischargeEncounter,
} from './discharge-form.logic';
import {
  selectSummaryEncounter,
  type SummaryAllergy,
  type SummaryEncounter,
  type SummaryPatient,
  type SummarySources,
  type SummaryVisit,
} from './discharge-summary.model';

const VISIT_REP =
  'custom:(uuid,startDatetime,stopDatetime,visitType:(uuid),encounters:(uuid,encounterDatetime,voided,' +
  'encounterType:(uuid),diagnoses:(uuid,rank,voided,diagnosis:(coded:(uuid,display))),' +
  'obs:(uuid,voided,concept:(uuid),value)))';

interface RestObs {
  uuid: string;
  voided?: boolean;
  concept?: { uuid: string };
  value?: unknown;
}
interface RestEncounter {
  uuid: string;
  encounterDatetime: string;
  voided?: boolean;
  encounterType?: { uuid: string };
  diagnoses?: Array<{
    uuid: string;
    rank: number;
    voided?: boolean;
    diagnosis?: { coded?: { uuid: string; display: string } };
  }>;
  obs?: Array<RestObs>;
}
interface RestVisit {
  uuid: string;
  startDatetime: string;
  stopDatetime: string | null;
  visitType?: { uuid: string };
  encounters?: Array<RestEncounter>;
}

export interface LicensedDoctor {
  value: string;
  label: string;
  providerUuid: string;
}

export interface DischargeLoadResult {
  context: Omit<DischargeContext, 'now'>;
  /** Discharge answers already saved on this visit (edit mode), keyed by field. */
  savedValues: Partial<Record<string, string>> | null;
  savedPrimary: Array<DiagnosisValue>;
  savedSecondary: Array<DiagnosisValue>;
  /** Diagnoses recorded earlier in the visit, used to prefill a new discharge. */
  visitPrimary: Array<DiagnosisValue>;
  visitSecondary: Array<DiagnosisValue>;
  doctors: Array<LicensedDoctor>;
  sessionDoctorValue: string;
}

const byNewest = (a: RestEncounter, b: RestEncounter) => b.encounterDatetime.localeCompare(a.encounterDatetime);

/** obs.value from REST → the form's string form for that field kind. */
function normaliseObsValue(value: unknown, kind: string): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return (value as { uuid?: string }).uuid ?? '';
  if (kind === 'date') return dateOnly(value);
  if (typeof value === 'number') return String(value);
  return String(value);
}

function codedDiagnoses(encounters: Array<RestEncounter>, primaryRank: number) {
  const primary = new Map<string, DiagnosisValue>();
  const secondary = new Map<string, DiagnosisValue>();
  for (const enc of encounters) {
    for (const d of enc.diagnoses ?? []) {
      const coded = d.diagnosis?.coded;
      if (d.voided || !coded?.uuid) continue;
      const target = d.rank === primaryRank ? primary : secondary;
      if (!primary.has(coded.uuid) && !secondary.has(coded.uuid)) {
        target.set(coded.uuid, { conceptUuid: coded.uuid, display: coded.display });
      }
    }
  }
  return { primary: [...primary.values()], secondary: [...secondary.values()] };
}

async function fetchActiveVisit(patientUuid: string, inpatientVisitTypeUuid: string): Promise<RestVisit | null> {
  const params = new URLSearchParams({ patient: patientUuid, includeInactive: 'false', v: VISIT_REP });
  const { data } = await openmrsFetch<{ results: Array<RestVisit> }>(`${restBaseUrl}/visit?${params}`);
  const visits = (data?.results ?? []).filter((v) => !v.stopDatetime);
  return visits.find((v) => v.visitType?.uuid === inpatientVisitTypeUuid) ?? visits[0] ?? null;
}

export async function fetchLicensedDoctors(config: ConfigObject): Promise<Array<LicensedDoctor>> {
  const { endpointPath, valueKey, labelKey, providerUuidKey } = config.wardDischarge.doctorSource;
  const etlBaseUrl = await getEtlBaseUrl();
  const { data } = await openmrsFetch<{ results: Array<Record<string, unknown>> }>(`${etlBaseUrl}${endpointPath}`);
  return (data?.results ?? [])
    .map((row) => ({
      value: String(row[valueKey] ?? '').trim(),
      label: String(row[labelKey] ?? ''),
      providerUuid: String(row[providerUuidKey] ?? ''),
    }))
    .filter((d) => d.value);
}

export async function loadDischargeContext(
  patientUuid: string,
  locationUuid: string,
  providerUuid: string | null,
  config: ConfigObject,
): Promise<DischargeLoadResult> {
  const { adt, wardDischarge } = config;
  const [visit, doctors] = await Promise.all([
    fetchActiveVisit(patientUuid, adt.inpatientVisitTypeUuid),
    fetchLicensedDoctors(config).catch(() => [] as Array<LicensedDoctor>),
  ]);
  if (!visit) {
    throw new Error('This patient has no active visit. Start or reopen the inpatient visit before discharging.');
  }

  const encounters = (visit.encounters ?? []).filter((e) => !e.voided);
  const ofType = (uuid: string) => encounters.filter((e) => e.encounterType?.uuid === uuid).sort(byNewest);

  // The admission encounter if there is one; otherwise the first bed assignment of the visit.
  const bedAssignments = ofType(adt.encounterTypes.bedAssignment);
  const admission = ofType(adt.encounterTypes.admit)[0] ?? bedAssignments[bedAssignments.length - 1] ?? null;
  const discharge = ofType(wardDischarge.form.encounterTypeUuid)[0] ?? null;

  let existingEncounter: ExistingDischargeEncounter | null = null;
  let savedValues: Record<string, string> | null = null;
  let savedPrimary: Array<DiagnosisValue> = [];
  let savedSecondary: Array<DiagnosisValue> = [];

  if (discharge) {
    const obs = (discharge.obs ?? []).filter((o) => !o.voided && o.concept?.uuid);
    savedValues = {};
    for (const key of DISCHARGE_FIELD_KEYS) {
      const conceptUuid = wardDischarge.fields[key].conceptUuid;
      const match = conceptUuid ? obs.find((o) => o.concept.uuid === conceptUuid) : undefined;
      if (match) savedValues[key] = normaliseObsValue(match.value, DISCHARGE_FIELD_KINDS[key]);
    }
    const saved = codedDiagnoses([discharge], wardDischarge.diagnoses.primaryRank);
    savedPrimary = saved.primary;
    savedSecondary = saved.secondary;
    existingEncounter = {
      uuid: discharge.uuid,
      encounterDatetime: discharge.encounterDatetime,
      obs: obs.map((o) => {
        const key = DISCHARGE_FIELD_KEYS.find((k) => wardDischarge.fields[k].conceptUuid === o.concept.uuid);
        return {
          uuid: o.uuid,
          conceptUuid: o.concept.uuid,
          value: normaliseObsValue(o.value, key ? DISCHARGE_FIELD_KINDS[key] : 'text'),
        };
      }),
      diagnoses: (discharge.diagnoses ?? [])
        .filter((d) => !d.voided && d.diagnosis?.coded?.uuid)
        .map((d) => ({
          uuid: d.uuid,
          conceptUuid: d.diagnosis.coded.uuid,
          display: d.diagnosis.coded.display,
          rank: d.rank,
        })),
    };
  }

  const visitDx = codedDiagnoses(
    encounters.filter((e) => e.uuid !== discharge?.uuid).sort(byNewest),
    wardDischarge.diagnoses.primaryRank,
  );

  return {
    context: {
      patientUuid,
      visitUuid: visit.uuid,
      visitStartDatetime: visit.startDatetime,
      locationUuid,
      providerUuid,
      admissionDatetime: admission?.encounterDatetime ?? null,
      existingEncounter,
    },
    savedValues,
    savedPrimary,
    savedSecondary,
    visitPrimary: visitDx.primary,
    visitSecondary: visitDx.secondary,
    doctors,
    sessionDoctorValue: doctors.find((d) => providerUuid && d.providerUuid === providerUuid)?.value ?? '',
  };
}

export function useDischargeContext(patientUuid: string, locationUuid: string) {
  const config = useConfig<ConfigObject>();
  const session = useSession();
  const providerUuid = session?.currentProvider?.uuid ?? null;
  const key = patientUuid && locationUuid ? ['ward-discharge-context', patientUuid, locationUuid, providerUuid] : null;
  return useSWR<DischargeLoadResult>(key, () => loadDischargeContext(patientUuid, locationUuid, providerUuid, config), {
    revalidateOnFocus: false,
  });
}

/** Concept search restricted to the configured diagnosis concept source (e.g. ICD-11). */
export async function searchDischargeDiagnoses(
  query: string,
  conceptSourceUuid: string,
): Promise<Array<DiagnosisValue>> {
  const term = query.trim();
  if (term.length < 2) return [];
  const params = new URLSearchParams({
    q: term,
    limit: '25',
    v: 'custom:(uuid,display,mappings:(conceptReferenceTerm:(code,conceptSource:(uuid))))',
  });
  const { data } = await openmrsFetch<{
    results: Array<{
      uuid: string;
      display: string;
      mappings?: Array<{ conceptReferenceTerm?: { code?: string; conceptSource?: { uuid?: string } } }>;
    }>;
  }>(`${restBaseUrl}/concept?${params}`);
  return (data?.results ?? [])
    .map((c) => {
      const code = c.mappings?.find((m) => m.conceptReferenceTerm?.conceptSource?.uuid === conceptSourceUuid)
        ?.conceptReferenceTerm?.code;
      if (conceptSourceUuid && !code) return null;
      return { conceptUuid: c.uuid, display: code ? `${code} - ${c.display}` : c.display };
    })
    .filter(Boolean);
}

const DIAGNOSIS_REP =
  'diagnoses:(rank,voided,diagnosis:(nonCoded,coded:(uuid,display,' +
  'mappings:(conceptReferenceTerm:(code,conceptSource:(uuid,display))))))';

const DISCHARGE_SUMMARY_REP =
  'custom:(uuid,encounterDatetime,voided,auditInfo,visit:(uuid,startDatetime,stopDatetime),location:(display),' +
  `${DIAGNOSIS_REP},` +
  'obs:(uuid,voided,display,concept:(uuid,display),value,groupMembers:(uuid,voided,concept:(uuid,display),value)))';

/** Just enough to pick the summary of a stay, for "is there one?" checks. */
const SUMMARY_SELECT_REP = 'custom:(uuid,encounterDatetime,voided,visit:(uuid,startDatetime,stopDatetime))';

const SUMMARY_VISIT_REP =
  'custom:(uuid,startDatetime,stopDatetime,visitType:(uuid,display),encounters:(uuid,voided,encounterDatetime,' +
  `encounterType:(uuid,display),location:(display),${DIAGNOSIS_REP},orders:default,` +
  'obs:(uuid,voided,obsDatetime,concept:(uuid,display),value,order:(uuid),' +
  'groupMembers:(uuid,voided,concept:(uuid,display),value))))';

const SUMMARY_PATIENT_REP =
  'custom:(uuid,identifiers:(identifier,voided,identifierType:(uuid)),person:(display,gender,birthdate,' +
  'birthdateEstimated,preferredName:(display),preferredAddress:(display,address1,address2,address4,address5,' +
  'address6,cityVillage,countyDistrict,stateProvince),attributes:(value,voided,attributeType:(uuid))))';

/** Encounter types that count as a discharge summary: the ward form's own, then the other discharge forms. */
export function dischargeSummaryEncounterTypes(wardDischarge: ConfigObject['wardDischarge']): Array<string> {
  return [...new Set([wardDischarge.form.encounterTypeUuid, ...wardDischarge.summary.otherEncounterTypeUuids])].filter(
    Boolean,
  );
}

/**
 * The patient's discharge summary encounter, from any of `encounterTypeUuids` (e.g. the ward and
 * maternity discharge forms): `encounterUuid` when given, otherwise the one
 * {@link selectSummaryEncounter} picks for `visitDate` / `before`.
 */
export async function fetchDischargeSummaryEncounter(
  patientUuid: string,
  encounterTypeUuids: Array<string>,
  options: { encounterUuid?: string; before?: string; visitDate?: string; idOnly?: boolean } = {},
): Promise<SummaryEncounter | null> {
  // idOnly: answer "is there a summary?" without downloading its answers and diagnoses.
  const rep = options.idOnly ? SUMMARY_SELECT_REP : DISCHARGE_SUMMARY_REP;
  if (options.encounterUuid) {
    const { data } = await openmrsFetch<SummaryEncounter>(`${restBaseUrl}/encounter/${options.encounterUuid}?v=${rep}`);
    return data ?? null;
  }
  // The encounter resource filters by one type at a time.
  const lists = await Promise.all(
    encounterTypeUuids.map(async (encounterType) => {
      const params = new URLSearchParams({ patient: patientUuid, encounterType, v: rep });
      const { data } = await openmrsFetch<{ results: Array<SummaryEncounter> }>(`${restBaseUrl}/encounter?${params}`);
      return data?.results ?? [];
    }),
  );
  return selectSummaryEncounter(lists.flat(), options);
}

/**
 * Everything the printed discharge summary needs, loaded in parallel. Only the summary encounter
 * is required; the visit, patient, allergies and doctor's registry record fill in what they can.
 */
export async function loadDischargeSummarySources(
  patientUuid: string,
  config: ConfigObject,
  target: { encounterUuid?: string; before?: string; visitDate?: string; locationUuid?: string },
): Promise<SummarySources | null> {
  const encounter = await fetchDischargeSummaryEncounter(
    patientUuid,
    dischargeSummaryEncounterTypes(config.wardDischarge),
    target,
  );
  if (!encounter) return null;

  const doctorConcept = config.wardDischarge.fields.doctor.conceptUuid;
  const doctorObs = encounter.obs?.find((o) => !o.voided && doctorConcept && o.concept?.uuid === doctorConcept);
  const doctorNationalId = normaliseObsValue(doctorObs?.value, DISCHARGE_FIELD_KINDS.doctor);

  const optional = <T>(request: Promise<T>, fallback: T) => request.catch(() => fallback);
  const [visit, patient, allergies, doctor, caseSummary] = await Promise.all([
    encounter.visit?.uuid
      ? optional(
          openmrsFetch<SummaryVisit>(`${restBaseUrl}/visit/${encounter.visit.uuid}?v=${SUMMARY_VISIT_REP}`).then(
            (r) => r.data,
          ),
          null,
        )
      : null,
    optional(
      openmrsFetch<SummaryPatient>(`${restBaseUrl}/patient/${patientUuid}?v=${SUMMARY_PATIENT_REP}`).then(
        (r) => r.data,
      ),
      null,
    ),
    optional(
      openmrsFetch<{ results: Array<SummaryAllergy> }>(`${restBaseUrl}/patient/${patientUuid}/allergy?v=default`).then(
        (r) => r.data?.results ?? [],
      ),
      null,
    ),
    doctorNationalId && target.locationUuid
      ? optional(fetchPractitionerByNationalId(doctorNationalId, target.locationUuid), null)
      : null,
    // Vitals as the case summary reports them, for the discharge's own visit
    encounter.visit?.uuid && target.locationUuid
      ? optional(getVisitCaseSummary(patientUuid, target.locationUuid, encounter.visit.uuid), null)
      : null,
  ]);

  return {
    encounter,
    visit,
    patient,
    allergies,
    doctor,
    facility: {},
    caseSummaryVitals: caseSummary?.vitals ?? null,
  };
}

/** The visit in the shape patient-chart workspaces (drug orders, appointments) expect as `visitContext`. */
export async function fetchVisitForWorkspace(visitUuid: string): Promise<Visit> {
  const { data } = await openmrsFetch<Visit>(`${restBaseUrl}/visit/${visitUuid}?v=default`);
  return data;
}

export async function saveDischargeEncounter(uuid: string | null, payload: Record<string, unknown>) {
  const url = uuid ? `${restBaseUrl}/encounter/${uuid}` : `${restBaseUrl}/encounter`;
  const { data } = await openmrsFetch<{ uuid: string }>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
  return data;
}
