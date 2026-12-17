import { type Encounter, fhirBaseUrl, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import {
  type AdmitPatientDto,
  type AssignBedToPatientDto,
  type TransferPatientDto,
  type BedSwapDto,
  type TransferWard,
  type ScopedBedData,
  type BedLayout,
  type CancelAdmissionDto,
  type DischargePatientDto,
  type FacilityBillsEncounterResponse,
  type FacilityEncounterBill,
  type FhirEncounter,
  type FhirEncounterBundle,
  type UnAssignBedDto,
  type AdmissionLocationData,
  type AwaitingDischargePatientList,
} from './types';
import { getEtlBaseUrl } from '../shared/utils/get-base-url';

const customRep =
  'custom:(ward,totalBeds,occupiedBeds,bedLayouts:(rowNumber,columnNumber,bedNumber,bedId,bedUuid,status,location,patients:(person:full,identifiers,uuid)))';

/**
 * The location and its child locations (wards), `depth` levels down, retired ones excluded.
 * The dashboard runs at the login location (e.g. the hospital) but patients are admitted to wards below it.
 */
export async function getLocationAndDescendantUuids(locationUuid: string, depth: number): Promise<string[]> {
  let rep = 'uuid,retired';
  for (let i = 0; i < depth; i++) {
    rep = `uuid,retired,childLocations:(${rep})`;
  }
  const { data } = await openmrsFetch<LocationNode>(`${restBaseUrl}/location/${locationUuid}?v=custom:(${rep})`);
  const uuids: string[] = [];
  const walk = (node: LocationNode | undefined) => {
    if (!node || node.retired || uuids.includes(node.uuid)) return;
    uuids.push(node.uuid);
    (node.childLocations ?? []).forEach(walk);
  };
  walk(data);
  return uuids.length ? uuids : [locationUuid];
}

interface LocationNode {
  uuid: string;
  retired?: boolean;
  childLocations?: LocationNode[];
}

/** The locations the admissions dashboard covers: the login location, plus its wards when configured. */
export function useAdmissionLocationScope(locationUuid: string, includeChildren: boolean, depth: number) {
  const { data, error } = useSWR<string[]>(
    locationUuid && includeChildren ? ['admission-location-scope', locationUuid, depth] : null,
    () => getLocationAndDescendantUuids(locationUuid, depth),
    { revalidateOnFocus: false },
  );
  return useMemo(() => {
    if (!locationUuid) return { locationUuids: [] as string[], isLoading: false };
    if (!includeChildren || error) return { locationUuids: [locationUuid], isLoading: false };
    return { locationUuids: data ?? [], isLoading: !data };
  }, [locationUuid, includeChildren, data, error]);
}

/** Runs a single-location ETL query for every location and merges the rows, dropping duplicates. */
export async function acrossLocations<T>(
  locationUuids: string[],
  fetchOne: (locationUuid: string) => Promise<T[]>,
  keyOf: (row: T) => string,
): Promise<T[]> {
  const perLocation = await Promise.all(locationUuids.map((uuid) => fetchOne(uuid)));
  const seen = new Set<string>();
  return perLocation.flat().filter((row) => {
    const key = keyOf(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function getPatientByUuid(patientUuid: string) {
  if (!patientUuid) {
    throw new Error('PatientUuid is required');
  }
  const params = {
    v: 'full',
  };
  const queryString = new URLSearchParams(params).toString();
  const patientUrl = `${restBaseUrl}/patient/${patientUuid}?${queryString}`;
  const response = await openmrsFetch(patientUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch patient with ${patientUuid}`);
  }
  const result = await response.json();
  return result ?? null;
}

export async function getAdmissionLoactionData(locationUuid: string): Promise<AdmissionLocationData> {
  const admissionLocationUrl = `${restBaseUrl}/admissionLocation/${locationUuid}?v=${customRep}`;
  const response = await openmrsFetch(admissionLocationUrl);
  const result = await response.json();
  return result ?? null;
}

export async function fetchFacilityAdmissionRequests(locationUuid: string): Promise<[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const admissionRequestsUrl = `${etlBaseUrl}/admissions/requests?locationUuid=${locationUuid}`;
  const response = await openmrsFetch(admissionRequestsUrl);
  const result = await response.json();
  return result.results ?? [];
}

export async function getAdmittedPatientsData(locationUuid: string): Promise<BedLayout[]> {
  const admissionLocationData = await getAdmissionLoactionData(locationUuid);
  if (admissionLocationData.bedLayouts && admissionLocationData.bedLayouts.length > 0) {
    const bedLayouts = admissionLocationData.bedLayouts;
    return bedLayouts;
  } else {
    return [];
  }
}

/**
 * Beds across every location in scope (a ward, or the whole facility and its wards), each tagged with the
 * location it belongs to. A location with no beds, or one whose bed data fails to load, adds nothing.
 */
export async function getScopedBedData(locationUuids: string[]): Promise<ScopedBedData> {
  const results = await Promise.allSettled(locationUuids.map((uuid) => getAdmissionLoactionData(uuid)));
  const merged: ScopedBedData = { totalBeds: 0, occupiedBeds: 0, bedLayouts: [] };
  results.forEach((result, i) => {
    if (result.status !== 'fulfilled' || !result.value) return;
    const { totalBeds, occupiedBeds, bedLayouts } = result.value;
    merged.totalBeds += totalBeds ?? 0;
    merged.occupiedBeds += occupiedBeds ?? 0;
    (bedLayouts ?? []).forEach((bed) => merged.bedLayouts.push({ ...bed, locationUuid: locationUuids[i] }));
  });
  return merged;
}

export async function postRequest(url: string, dto: any) {
  const resp = await openmrsFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dto),
  });
  const result = await resp.json();
  return result;
}

export async function admitPatientToWard(admitPatientDto: AdmitPatientDto): Promise<Encounter> {
  const admitPatientUrl = `${restBaseUrl}/encounter`;
  return postRequest(admitPatientUrl, admitPatientDto);
}

export async function assignBedToPatient(bedId: number, assignBedToPatientDto: AssignBedToPatientDto) {
  const assignBedUrl = `${restBaseUrl}/beds/${bedId}`;
  return postRequest(assignBedUrl, assignBedToPatientDto);
}

/**
 * The wards under `parentLocationUuid` (the login location) that carry `wardTag`, with their numeric location ids.
 * A transfer request must store the destination's location id, not its uuid, for the ETL requests list to find it.
 */
export async function fetchTransferWards(parentLocationUuid: string, wardTag: string): Promise<TransferWard[]> {
  const rep = 'custom:(uuid,childLocations:(uuid,display,locationId,retired,tags:(display)))';
  const response = await openmrsFetch(`${restBaseUrl}/location/${parentLocationUuid}?v=${rep}`);
  const children: Array<TransferWard & { retired?: boolean; tags?: Array<{ display: string }> }> =
    response.data?.childLocations ?? [];
  return children
    .filter((l) => !l.retired && l.locationId != null && (l.tags ?? []).some((t) => t.display === wardTag))
    .map(({ uuid, display, locationId }) => ({ uuid, display, locationId }));
}

/** Creates the bed-assignment encounter that a bed swap's new bed assignment is recorded against. */
export async function bedSwapRequest(bedSwapDto: BedSwapDto): Promise<Encounter> {
  const bedAssignmentUrl = `${restBaseUrl}/encounter`;
  return postRequest(bedAssignmentUrl, bedSwapDto);
}

export async function cancelAdmissionRequest(cancelAdmissionDto: CancelAdmissionDto) {
  const cancelAdmissionUrl = `${restBaseUrl}/encounter`;
  return postRequest(cancelAdmissionUrl, cancelAdmissionDto);
}

export async function dischargePatientFromWard(dischargePatientDto: DischargePatientDto) {
  const cancelAdmissionUrl = `${restBaseUrl}/encounter`;
  return postRequest(cancelAdmissionUrl, dischargePatientDto);
}

export async function unassignBed(unAssignBedDto: UnAssignBedDto) {
  const params = {
    patientUuid: unAssignBedDto.patientUuid,
  };
  const queryString = new URLSearchParams(params).toString();
  const unassignBedUrl = `${restBaseUrl}/beds/${unAssignBedDto.bedId}?${queryString}`;
  await openmrsFetch(unassignBedUrl, {
    method: 'DELETE',
  });
  return true;
}
export async function admitPatientElseWhere(transferPatientDto: TransferPatientDto) {
  const transferUrl = `${restBaseUrl}/encounter`;
  return postRequest(transferUrl, transferPatientDto);
}
export interface DischargeEncounterPage {
  encounters: FhirEncounter[];
  /** More encounters matched than `maxEncounters`: the list is incomplete. */
  truncated: boolean;
}

/**
 * Discharge encounters dated within [from, to] (whole days, inclusive), every page of them up to `maxEncounters`.
 * `encounterTypeUuids` and `locationUuids` are comma-separated lists: FHIR matches any of them.
 */
export async function fetchDischargeEncountersInRange(
  encounterTypeUuids: string,
  locationUuids: string,
  from: string,
  to: string,
  maxEncounters = 1000,
): Promise<DischargeEncounterPage> {
  const pageSize = 100;
  const encounters: FhirEncounter[] = [];
  let total = 0;
  for (let offset = 0; offset < maxEncounters; offset += pageSize) {
    const params = new URLSearchParams({
      _summary: 'data',
      type: encounterTypeUuids,
      location: locationUuids,
      _count: String(pageSize),
      _getpagesoffset: String(offset),
    });
    params.append('date', `ge${from}`);
    params.append('date', `le${to}`);
    const { data } = await openmrsFetch<FhirEncounterBundle>(`${fhirBaseUrl}/Encounter?${params.toString()}`);
    const page = (data?.entry ?? [])
      .map((e) => e.resource)
      .filter((r): r is FhirEncounter => r?.resourceType === 'Encounter');
    total = data?.total ?? 0;
    encounters.push(...page);
    if (page.length < pageSize || encounters.length >= total) {
      break;
    }
  }
  return { encounters, truncated: total > encounters.length };
}

export async function fetchFacilityEncounterBills(
  locationUuid: string,
  encounterTypeUuid: string,
  billingFrom: string,
): Promise<FacilityEncounterBill[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const facilityBillsUrl = `${etlBaseUrl}/facility/encounter-bills?locationUuid=${locationUuid}&billingFrom=${billingFrom}&encounterTypeUuid=${encounterTypeUuid}`;
  const response = await openmrsFetch(facilityBillsUrl);
  const data = (await response.json()) as FacilityBillsEncounterResponse;
  return data.results ?? [];
}

export async function fetchLocationDetails(locationUuid: string) {
  const v = 'custom:(uuid,display,attributes:(uuid,display,value,attributeType:(uuid,display)))';
  const locationDetailsUrl = `${restBaseUrl}/location/${locationUuid}?v=${v}`;
  const resp = await openmrsFetch(locationDetailsUrl);
  const data = await resp.json();
  return data ?? [];
}

export async function fetchPatientsAwaitingDischarge(locationUuid: string): Promise<AwaitingDischargePatientList[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const awaitingDaischargeListUrl = `${etlBaseUrl}/admissions/awaiting-dicharge?locationUuid=${locationUuid}`;
  const resp = await openmrsFetch(awaitingDaischargeListUrl);
  const data = await resp.json();
  return data.results ?? [];
}
