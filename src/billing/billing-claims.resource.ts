import { openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { getEtlBaseUrl } from '../shared/utils/get-base-url';
import {
  type FacilityBillsDto,
  type PatientFacilityBillsDto,
  type PatientFacilityBillDetailsResponse,
  type PatientFacilityBillDetails,
  type ClaimVisitsDto,
  type ClaimVisitReponse,
  type ProviderClaimPreviewDto,
  type ClaimsVisit,
  type PatientPaymentsDto,
  type PatientPaymentReponse,
  type PatientPayment,
  type BillPaymentDto,
  type BillPaymentResponse,
  type AddClaimLineDto,
  type CloseClaimDto,
  type SubmitClaimDto,
  type AddClaimDiagnosisDto,
  type RemoveClaimLineDto,
  type SwitchInterventionDto,
  type PatientBill,
} from './dashboard/v2/types';
import { getHieBaseUrl } from '../claims/utils';
import {
  type AmrsMaternityDiagnosis,
  type AmrsMaternityDiagnosisDto,
  type AmrsMaternityDiagnosisResponse,
  type AmrsVisitDiagnosis,
  type AmrsVisitDiagnosisDto,
  type AmrsVisitDiagnosisResponse,
  type PayerPreviewResponse,
  type ClaimVisit,
  type FetchClaimVisitDto,
  type ClaimsReportSummaryDto,
  type ClaimSummary,
  type ClaimsReportSummaryListDto,
} from './types';
import { useCallback, useEffect, useRef, useState } from 'react';
import useSWR, { mutate } from 'swr';
import { type VisitSummaryResponse } from './dashboard/v3/patient-bill-details/attachments/type';
import { DischargeReasonType, type EmergencyClaimSubmitDto, type PatientBillVisit } from './dashboard/v3/types';

export async function fetchFacilityBills(facilityBillsDto: FacilityBillsDto): Promise<PatientBill[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const facilityBillsUrl = `${etlBaseUrl}/facility/facility-bills?locationUuid=${facilityBillsDto.locationUuid}&billingDate=${facilityBillsDto.billingDate}`;
  const response = await openmrsFetch(facilityBillsUrl);
  const data = await response.json();
  // return (data.results ?? []).map((bill: any) => ({
  //   ...bill,
  //   bill_items: typeof bill.bill_items === 'string' ? JSON.parse(bill.bill_items) : bill.bill_items,
  //   payments: typeof bill.payments === 'string' ? JSON.parse(bill.payments) : bill.payments,
  // }));
  return data.results ?? [];
}

export async function fetchPatientFacilityBillDetails(
  patientFacilityBillsDto: PatientFacilityBillsDto,
): Promise<PatientFacilityBillDetails[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const patientfacilityBillDetailsUrl = `${etlBaseUrl}/facility/patient/bill?locationUuid=${patientFacilityBillsDto.locationUuid}&billingDate=${patientFacilityBillsDto.billingDate}&patientUuid=${patientFacilityBillsDto.patientUuid}`;
  const response = await openmrsFetch(patientfacilityBillDetailsUrl);
  const data = (await response.json()) as PatientFacilityBillDetailsResponse;
  return data.results ?? [];
}

/** Bill lines that need normal preauth for the facility/date (ETL pre-filters). */
export async function fetchFacilityPreauthBills(
  facilityBillsDto: FacilityBillsDto,
): Promise<PatientFacilityBillDetails[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const url = `${etlBaseUrl}/facility/pre-auth-bills?locationUuid=${facilityBillsDto.locationUuid}&billingDate=${facilityBillsDto.billingDate}`;
  const response = await openmrsFetch(url);
  const data = await response.json();
  if (Array.isArray(data)) {
    return data as PatientFacilityBillDetails[];
  }
  return (data as PatientFacilityBillDetailsResponse)?.results ?? [];
}

export async function fetchFacilityClaimVisits(claimVisitsDto: ClaimVisitsDto): Promise<ClaimVisitReponse[]> {
  const claimVisitsFilter: ClaimVisitsDto = {};
  if (claimVisitsDto.consentToken) {
    claimVisitsFilter['consentToken'] = claimVisitsDto.consentToken;
  }
  if (claimVisitsDto.locationUuid) {
    claimVisitsFilter['locationUuid'] = claimVisitsDto.locationUuid;
  }
  if (claimVisitsDto.visitDate) {
    claimVisitsFilter['visitDate'] = claimVisitsDto.visitDate;
  }
  const { hieBaseUrl } = await getHieBaseUrl();
  const queryString = new URLSearchParams(claimVisitsFilter).toString();
  const response = await openmrsFetch(`${hieBaseUrl}/claims-visit?${queryString}`);
  const data = (await response.json()) as ClaimVisitReponse[];
  return data ?? [];
}

export async function fetchProviderClaimPreview(
  providerClaimPreviewDto: ProviderClaimPreviewDto,
): Promise<ClaimsVisit> {
  const { hieBaseUrl } = await getHieBaseUrl();
  const providerClaimPreviewUrl = `${hieBaseUrl}/claim-preview/provider?consentToken=${providerClaimPreviewDto.consentToken}&locationUuid=${providerClaimPreviewDto.locationUuid}`;
  const response = await openmrsFetch(providerClaimPreviewUrl);
  const data = (await response.json()) as ClaimsVisit;
  return data ?? null;
}

// Fields only a real claim carries; used to tell the claim object apart from any
// wrapper the endpoint might nest it under.
const CLAIM_SIGNATURE_KEYS = ['authorization_code', 'workflow_state', 'scheme_code', 'invoices', 'interventions'];

// The claim-preview endpoint has returned the claim both flat and wrapped (under
// `data` / `results` / `visitResponse`) across API versions. Peel common single-key
// wrappers until we reach the object that actually carries the claim fields, so the
// Claim Details never render blank against a truthy-but-wrapped payload.
function unwrapClaimVisit(body: unknown): ClaimsVisit | undefined {
  let node: any = body;
  for (let depth = 0; node && typeof node === 'object' && depth < 4; depth++) {
    if (CLAIM_SIGNATURE_KEYS.some((key) => key in node)) {
      return node as ClaimsVisit;
    }
    node = node.visitResponse ?? node.data ?? node.results ?? undefined;
  }
  return (node as ClaimsVisit) ?? undefined;
}

/**
 * The SWR key a claim's preview is cached under.
 *
 * Shared by the hook below and the imperative fetch further down so the two can't drift
 * apart — a list resolving a claim and the page that opens it must land on the same key,
 * or each pays for its own copy of the same slow HIE round trip.
 */
const providerClaimPreviewUrl = (hieBaseUrl: string, consentToken: string, locationUuid: string) =>
  `${hieBaseUrl}/claim-preview/provider?consentToken=${encodeURIComponent(
    consentToken,
  )}&locationUuid=${encodeURIComponent(locationUuid)}`;

export function useProviderClaimPreview(consentToken: string, locationUuid: string) {
  const { hieBaseUrl } = useConfig({
    externalModuleName: '@ampath/esm-dha-workflow-app',
  });
  const url = consentToken ? providerClaimPreviewUrl(hieBaseUrl, consentToken, locationUuid) : null;

  const { data, error, isLoading, isValidating } = useSWR(url, openmrsFetch, {
    keepPreviousData: true,
    // This preview is an expensive round trip to the HIE, so it is fetched only when
    // something actually asks for it: the first load of a claim, a mutation that
    // invalidates it, or the Refresh control on Claim Details. Every one of SWR's
    // automatic triggers is off — window focus, reconnect, and the revalidation it
    // would otherwise run whenever a component remounts over cached data.
    //
    // The trade-off is that a claim changed elsewhere won't appear here until someone
    // refreshes; that is the intent, and the timestamp beside the Refresh control says
    // how old what you are looking at is.
    // `revalidateOnMount` is deliberately left unset: SWR then fetches when there is no
    // cached claim yet — so opening one for the first time still loads it — and skips
    // the fetch when the cache already holds it. Forcing it true would re-fetch on
    // every remount and undo the line above.
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });

  const results = unwrapClaimVisit(data?.data);

  return {
    claimVisit: results,
    error,
    isLoading,
    isValidating,
  };
}

/**
 * Announced whenever the claim has been mutated (a diagnosis or claim line added, an
 * attachment sent, an intervention switched…).
 *
 * Every one of those call sites already invalidates the SWR-backed claim preview. The
 * claims-visit endpoint is fetched imperatively rather than through SWR, so there is no
 * cache to invalidate — this event is how anything holding that response knows to go
 * and refetch it. See PatientClaimDetails.
 */
export const CLAIM_CHANGED_EVENT = 'ampath:claim-changed';

export function useInvalidateProviderClaimPreview() {
  const { hieBaseUrl } = useConfig({
    externalModuleName: '@ampath/esm-dha-workflow-app',
  });
  return useCallback(() => {
    const url = `${hieBaseUrl}/claim-preview/provider`;
    mutate((key) => typeof key === 'string' && key.startsWith(`${url}`), undefined, { revalidate: true });
    window.dispatchEvent(new CustomEvent(CLAIM_CHANGED_EVENT));
  }, [hieBaseUrl]);
}

/**
 * The claims filed at a facility on a date, reloaded whenever one is mutated.
 *
 * Everything that lists claims — the bills table, the dashboard tiles — reads this same
 * shape, so they can't disagree about which claims exist.
 */
export function useFacilityClaimVisits(locationUuid: string, visitDate: string) {
  const [claimVisits, setClaimVisits] = useState<ClaimVisitReponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const load = useCallback(() => {
    if (!locationUuid || !visitDate) {
      setClaimVisits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchFacilityClaimVisits({ locationUuid, visitDate })
      .then((data) => setClaimVisits(data ?? []))
      .catch(() => setClaimVisits([]))
      .finally(() => setLoading(false));
  }, [locationUuid, visitDate]);

  useEffect(() => {
    load();
  }, [load]);

  useClaimChanged(load);

  return { claimVisits, loading, reload: load };
}

/** The consent token a claim visit is identified by on the claims endpoints. */
export function claimVisitToken(claimVisit: ClaimVisitReponse): string {
  return (claimVisit?.authorizationCode || claimVisit?.visitResponse?.authorization_code || '').trim();
}

/** Run `onClaimChanged` whenever the claim is mutated anywhere in the page. */
export function useClaimChanged(onClaimChanged: () => void) {
  const onClaimChangedRef = useRef(onClaimChanged);
  onClaimChangedRef.current = onClaimChanged;

  useEffect(() => {
    const handler = () => onClaimChangedRef.current();
    window.addEventListener(CLAIM_CHANGED_EVENT, handler);
    return () => window.removeEventListener(CLAIM_CHANGED_EVENT, handler);
  }, []);
}

export async function fetchPatientBillPayments(patientPaymentsDto: PatientPaymentsDto): Promise<PatientPayment[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const patientPaymentsUrl = `${etlBaseUrl}/bill/patient/payment?billingDate=${patientPaymentsDto.billingDate}&patientUuid=${patientPaymentsDto.patientUuid}`;
  const response = await openmrsFetch(patientPaymentsUrl);
  const data = (await response.json()) as PatientPaymentReponse;
  return data.results ?? [];
}

export async function payBillItem(billUuid: string, billPaymentDto: BillPaymentDto) {
  const billPaymentUrl = `${restBaseUrl}/billing/bill/${billUuid}/payment`;
  const response = await openmrsFetch(billPaymentUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(billPaymentDto),
  });
  const data = (await response.json()) as BillPaymentResponse;
  return data ?? null;
}

export async function addClaimItem(addClaimLineDto: AddClaimLineDto) {
  const { hieBaseUrl } = await getHieBaseUrl();
  const addClaimLineUrl = `${hieBaseUrl}/claim-line`;
  const result = await openmrsFetch(addClaimLineUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(addClaimLineDto),
  }).catch((error) => {
    const message = error?.responseBody?.message ?? error?.message ?? '';
    if (typeof message === 'object') {
      throw `${message?.join(',')}`;
    }
    throw message || 'Failed to add claim line';
  });

  if (result?.data && 'error' in result.data && 'message' in result.data) {
    const message = result.data.message ?? '';
    throw typeof message === 'object' ? `${(message as string[]).join(',')}` : message;
  }
  return result?.data ?? null;
}

export async function removeClaimItem(removeClaimLineDto: RemoveClaimLineDto) {
  const { hieBaseUrl } = await getHieBaseUrl();
  const url = `${hieBaseUrl}/claim-line`;
  const result = await openmrsFetch(url, {
    method: 'DELETE',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(removeClaimLineDto),
  }).catch((error) => {
    const message = error?.responseBody?.message ?? '';
    if (typeof message === 'object') {
      throw `${message?.join(',')}`;
    }
    throw message;
  });

  if (result?.data && 'error' in result.data && 'message' in result.data) {
    const message = result.data.message ?? '';
    throw message;
  }
  return result?.data;
}

// TODO(backend): the `${hieBaseUrl}/interventions/switch` route is not yet
// exposed by the HIE proxy. An equivalent switch lives on the DHA middleware
// (`/claims/interventions/switch`, see src/claims/interventions.resource.ts),
// but this posts the camelCase SwitchInterventionDto through the same OpenMRS
// proxy the other claim-line mutations use. Wire the backend route before this
// ships.
export async function switchClaimIntervention(switchInterventionDto: SwitchInterventionDto) {
  const { hieBaseUrl } = await getHieBaseUrl();
  const url = `${hieBaseUrl}/interventions/switch`;
  const result = await openmrsFetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(switchInterventionDto),
  }).catch((error) => {
    const message = error?.responseBody?.message ?? '';
    if (typeof message === 'object') {
      throw `${message?.join(',')}`;
    }
    throw message;
  });

  if (result?.data && 'error' in result.data && 'message' in result.data) {
    const message = result.data.message ?? '';
    throw message;
  }
  return result?.data;
}

export async function closeClaim(closeClaimDto: CloseClaimDto) {
  const { hieBaseUrl } = await getHieBaseUrl();
  const addClaimLineUrl = `${hieBaseUrl}/claim-closure`;
  const response = await openmrsFetch(addClaimLineUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(closeClaimDto),
  });
  const data = (await response.json()) as ClaimVisitReponse;
  return data ?? null;
}

type ClaimSubmissionPayload = Omit<SubmitClaimDto, 'dischargeReason'> & {
  dischargeReason?: string;
  otp?: string;
  dischargeAuthGuid?: string;
  notes?: string;
  deathNotificationSerialNumber?: string;
  dateOfDeath?: string;
  dischargeDate?: string;
};

export async function submitClaim(submitClaimDto: ClaimSubmissionPayload, visitType: string = 'INPATIENT') {
  const { hieBaseUrl } = await getHieBaseUrl();
  let claimUrl = `${hieBaseUrl}/claim-submission`;
  let submitClaimPayload: ClaimSubmissionPayload | EmergencyClaimSubmitDto = submitClaimDto;

  if (visitType === 'EMERGENCY') {
    const dischargeReason = Object.values(DischargeReasonType).find(
      (reason) => reason === submitClaimDto.dischargeReason,
    );
    if (!dischargeReason) {
      throw new Error('A discharge reason is required to submit an emergency claim');
    }

    submitClaimPayload = {
      consentToken: submitClaimDto.consentToken,
      invoiceNumber: submitClaimDto.invoiceNumber,
      locationUuid: submitClaimDto.locationUuid,
      dischargeReason,
      ...(submitClaimDto.notes ? { notes: submitClaimDto.notes } : {}),
    };
  } else if (visitType === 'INPATIENT' || submitClaimDto.dischargeReason === DischargeReasonType.DECEASED) {
    submitClaimPayload = {
      ...submitClaimDto,
      dischargeDate: new Date().toISOString(),
    };
    claimUrl = `${hieBaseUrl}/claim-submission/inpatient`;
  }
  const response = await openmrsFetch(claimUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(submitClaimPayload),
  });
  const data = (await response.json()) as ClaimVisitReponse;
  return data ?? null;
}

export async function fetchPatientDiagnosis(
  amrsVisitDiagnosisDto: AmrsVisitDiagnosisDto,
): Promise<AmrsVisitDiagnosis[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const patientDiagnosisUrl = `${etlBaseUrl}/patient/diagnosis?visitDate=${amrsVisitDiagnosisDto.visitDate}&patientUuid=${amrsVisitDiagnosisDto.patientUuid}&locationUuid=${amrsVisitDiagnosisDto.locationUuid}`;
  const response = await openmrsFetch(patientDiagnosisUrl);
  const data = (await response.json()) as AmrsVisitDiagnosisResponse;
  return data.results ?? [];
}

export async function fetchMaternityDiagnosis(
  amrsMaternityDiagnosisDto: AmrsMaternityDiagnosisDto,
): Promise<AmrsMaternityDiagnosis[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const patientDiagnosisUrl = `${etlBaseUrl}/maternity-diagnosis-doctor?patientUuid=${amrsMaternityDiagnosisDto.patientUuid}&billingDate=${amrsMaternityDiagnosisDto.billingDate}`;
  const response = await openmrsFetch(patientDiagnosisUrl);
  const data = (await response.json()) as AmrsMaternityDiagnosisResponse;
  return data.results ?? [];
}

export async function addClaimDiagnosis(addClaimDiagnosisDto: AddClaimDiagnosisDto) {
  const { hieBaseUrl } = await getHieBaseUrl();
  const addClaimDiagnosisUrl = `${hieBaseUrl}/claim-diagnosis`;
  const response = await openmrsFetch(addClaimDiagnosisUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(addClaimDiagnosisDto),
  });
  const data = await response.json();
  return data ?? null;
}

export const endVisit = async (visitUuid: string) => {
  const url = `${restBaseUrl}/visit/${visitUuid}`;
  const stopDatetime = new Date();
  const body = {
    stopDatetime,
  };
  const response = await openmrsFetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  return response.json();
};

export const getActiveCashVisits = async (locationUuid: string, billDate: string) => {
  const etlBaseUrl = await getEtlBaseUrl();
  const url = `${etlBaseUrl}/facility/active-cash-visits?locationUuid=${locationUuid}&billingDate=${billDate}`;

  const response = await openmrsFetch(url);

  return response.json();
};

export async function fetchPatientEncounterDiagnosis(
  amrsVisitDiagnosisDto: AmrsVisitDiagnosisDto,
): Promise<AmrsVisitDiagnosis[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const patientDiagnosisUrl = `${etlBaseUrl}/patient/encounter-diagnosis?visitDate=${amrsVisitDiagnosisDto.visitDate}&patientUuid=${amrsVisitDiagnosisDto.patientUuid}&locationUuid=${amrsVisitDiagnosisDto.locationUuid}`;
  const response = await openmrsFetch(patientDiagnosisUrl);
  const data = (await response.json()) as AmrsVisitDiagnosisResponse;
  return data.results ?? [];
}

export type PatientDiagnosesForBillingDto = {
  visitDate: string;
  billingDate: string;
  patientUuid: string;
  locationUuid: string;
};

function diagnosisDedupeKey(d: AmrsVisitDiagnosis): string {
  return `${d.encounter_id ?? ''}|${(d.icd11_code ?? '').trim()}`;
}

/** Numeric rank for sorting; missing/invalid ranks sort last. */
function diagnosisRankValue(d: AmrsVisitDiagnosis): number {
  const r = d.dx_rank;
  if (r == null || r === ('' as unknown)) return Number.POSITIVE_INFINITY;
  const n = Number(r);
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
}

/** Order diagnoses for preauth: dx_rank 1 first, then 2…; unranked last. */
export function sortDiagnosesByRank(rows: AmrsVisitDiagnosis[]): AmrsVisitDiagnosis[] {
  return [...rows].sort((a, b) => {
    const byRank = diagnosisRankValue(a) - diagnosisRankValue(b);
    if (byRank !== 0) return byRank;
    return String(a.encounter_datetime ?? '').localeCompare(String(b.encounter_datetime ?? ''));
  });
}

/**
 * Preferred diagnosis for preauth prefill: explicit dx_rank === 1 when present,
 * otherwise the best-ranked row that has an ICD-11 code.
 */
export function preferredDiagnosisForPreauth(rows: AmrsVisitDiagnosis[]): AmrsVisitDiagnosis | null {
  const withIcd = rows.filter((d) => (d.icd11_code ?? '').trim());
  if (!withIcd.length) return null;
  const sorted = sortDiagnosesByRank(withIcd);
  return sorted.find((d) => Number(d.dx_rank) === 1) ?? sorted[0] ?? null;
}

/**
 * Load patient diagnoses from the same three ETL sources as bill/claim details,
 * merge, and dedupe. Used by Raise Preauth prefill (not wired into bill details).
 */
export async function fetchPatientDiagnosesForBilling(
  dto: PatientDiagnosesForBillingDto,
): Promise<AmrsVisitDiagnosis[]> {
  const visitDto: AmrsVisitDiagnosisDto = {
    visitDate: dto.visitDate,
    patientUuid: dto.patientUuid,
    locationUuid: dto.locationUuid,
  };
  const maternityDto: AmrsMaternityDiagnosisDto = {
    patientUuid: dto.patientUuid,
    billingDate: dto.billingDate,
  };

  const [visitResult, maternityResult, encounterResult] = await Promise.allSettled([
    fetchPatientDiagnosis(visitDto),
    fetchMaternityDiagnosis(maternityDto),
    fetchPatientEncounterDiagnosis(visitDto),
  ]);

  const visitRows: AmrsVisitDiagnosis[] = visitResult.status === 'fulfilled' ? (visitResult.value ?? []) : [];

  const maternityRows: AmrsVisitDiagnosis[] =
    maternityResult.status === 'fulfilled'
      ? (maternityResult.value ?? [])
          .filter((r) => r?.uuid != null)
          .map((v): AmrsVisitDiagnosis => ({
            patient_id: Number(v.patient_id) || 0,
            encounter_id: v.encounter_id,
            encounter_datetime: v.encounter_datetime,
            facility: v.facility ?? '',
            encounter_type: v.encounter_type,
            concept_id: v.concept_id != null ? Number(v.concept_id) : null,
            value_coded: v.value_coded != null ? Number(v.value_coded) : null,
            dx_rank: (v as { dx_rank?: number | null }).dx_rank ?? null,
            concept_name: v?.concept_name ?? '',
            diagnosis_type: v?.diagnosis_type ?? '',
            provider_name: v?.provider_name ?? '',
            concept_source_name: v.concept_source_name,
            hl7_code: v.hl7_code,
            icd11_code: v.icd11_code,
            provider_id: '',
            national_id: v.practioner_nat_id ?? '',
            speciality: v.practitioner_speciality ?? null,
            uuid: v.uuid,
            practioner_nat_id: v.practioner_nat_id,
            practitioner_speciality: v.practitioner_speciality,
            practitioner_identifier_type: 'National ID',
            practitioner_body: v.practitioner_body,
          }))
      : [];

  const encounterRows: AmrsVisitDiagnosis[] =
    encounterResult.status === 'fulfilled' ? (encounterResult.value ?? []) : [];

  // Best rank first so dedupe keeps the preferred row when the same ICD appears twice.
  const merged = sortDiagnosesByRank([...visitRows, ...maternityRows, ...encounterRows]);
  const seen = new Set<string>();
  const deduped: AmrsVisitDiagnosis[] = [];
  for (const row of merged) {
    const key = diagnosisDedupeKey(row);
    if (!key || key === '|') {
      deduped.push(row);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(row);
  }
  return deduped;
}

export async function fetchCaseSummary(locationUuid: string, patientUuid: string): Promise<VisitSummaryResponse> {
  const { hieBaseUrl } = await getHieBaseUrl();
  try {
    const url =
      `${hieBaseUrl}/case-summary` +
      `?patientUuid=${encodeURIComponent(patientUuid)}` +
      `&locationUuid=${encodeURIComponent(locationUuid)}`;

    const response = await openmrsFetch(url);
    const data = await response.json();
    return data ?? null;
  } catch (err) {
    console.error(err);

    throw new Error(err instanceof Error ? err.message : 'Unknown error occurred');
  }
}

export function usePayerClaimPreview(invoiceNo: string, locationUuid: string) {
  const { hieBaseUrl } = useConfig({
    externalModuleName: '@ampath/esm-dha-workflow-app',
  });
  const url = invoiceNo
    ? `${hieBaseUrl}/claim-preview/payer?providerClaimNo=${invoiceNo}&locationUuid=${locationUuid}`
    : null;

  const { data, error, isLoading, isValidating } = useSWR<{
    data: PayerPreviewResponse;
  }>(url, openmrsFetch, {
    keepPreviousData: true,
  });

  const results = data?.data?.results;
  const result = results && results?.length ? results[0] : null;

  return {
    payerPreviewResult: result,
    error,
    isLoading,
    isValidating,
  };
}

export async function fetchPatientVisits(
  patientUuid: string,
  billingDate: string,
  locationUuid: string,
): Promise<PatientBillVisit[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  try {
    const url =
      `${etlBaseUrl}/patient/patient-visits` +
      `?patientUuid=${encodeURIComponent(patientUuid)}` +
      `&locationUuid=${encodeURIComponent(locationUuid)}` +
      `&billingDate=${encodeURIComponent(billingDate)}`;

    const response = await openmrsFetch(url);
    const data = await response.json();
    return data.results ?? [];
  } catch (err) {
    console.error(err);

    throw new Error(err instanceof Error ? err.message : 'An error occured while fetching patient visits');
  }
}

export function usePatientBillDetails(visitUuid: string) {
  const { etlBaseUrl } = useConfig({
    externalModuleName: '@ampath/esm-dha-workflow-app',
  });

  const url = visitUuid ? `${etlBaseUrl}/facility/patient/bill?visitUuid=${visitUuid}` : null;

  const { data, error, isLoading, isValidating } = useSWR<{
    data: {
      results: Array<PatientFacilityBillDetails>;
    };
  }>(url, openmrsFetch);

  const results = data?.data?.results || [];

  return {
    results,
    error,
    isLoading,
    isValidating,
  };
}

export function useInvalidatePatientBillDetails() {
  const { etlBaseUrl } = useConfig({
    externalModuleName: '@ampath/esm-dha-workflow-app',
  });
  return useCallback(() => {
    const url = `${etlBaseUrl}/facility/patient/bill`;
    mutate((key) => typeof key === 'string' && key.startsWith(`${url}`), undefined, { revalidate: true });
  }, [etlBaseUrl]);
}

export async function fethClaimVisits(fetchClaimVisitDto: FetchClaimVisitDto): Promise<ClaimVisit[]> {
  const { hieBaseUrl } = await getHieBaseUrl();
  const fetchClaimsPayload: FetchClaimVisitDto = {
    ...fetchClaimVisitDto,
  };
  const queryString = new URLSearchParams(fetchClaimsPayload).toString();
  const response = await openmrsFetch(`${hieBaseUrl}/claims-visit?${queryString}`);
  const data = (await response.json()) as ClaimVisit[];
  return data;
}

export const useBill = (billUuid: string) => {
  const url = billUuid
    ? `${restBaseUrl}/billing/bill/${billUuid}?v=custom:(uuid,patient:(uuid),lineItems,status)`
    : null;

  const {
    data,
    error,
    isLoading,
    isValidating,
    mutate: mutated,
  } = useSWR<{
    data: {
      uuid: string;
      patient: {
        uuid: string;
      };
      lineItems: Array<any>;
      status: string;
    };
  }>(url, openmrsFetch, {
    errorRetryCount: 2,
  });

  const result = data?.data;

  return {
    bill: result,
    error,
    isLoading,
    isValidating,
    mutated,
  };
};

export async function fethClaimSummaryReport(claimsReportSummaryDto: ClaimsReportSummaryDto): Promise<ClaimSummary[]> {
  const { hieBaseUrl } = await getHieBaseUrl();
  const url = `${hieBaseUrl}/claims-report/summary`;
  const response = await openmrsFetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(claimsReportSummaryDto),
  });

  const data = (await response.json()) as ClaimSummary[];

  return data ?? [];
}
export async function fethClaimSummaryReportList(
  claimsReportSummaryListDto: ClaimsReportSummaryListDto,
): Promise<ClaimVisit[]> {
  const { hieBaseUrl } = await getHieBaseUrl();
  const url = `${hieBaseUrl}/claims-report/claims-list`;
  const response = await openmrsFetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(claimsReportSummaryListDto),
  });

  const data = await response.json();

  return data ?? [];
}
