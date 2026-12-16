import { type Encounter, fhirBaseUrl, FHIRResource, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import {
  type AdmitPatientDto,
  type AdmittedListData,
  type AssignBedToPatientDto,
  type BedLayout,
  type BedSwapDto,
  type CancelAdmissionDto,
  type DischargePatientDto,
  type Disposition,
  type FacilityBillsEncounterResponse,
  type FacilityEncounterBill,
  type FhirEncounterBundle,
  type TransferPatientDto,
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

export async function getAdmissionRequests(locationUuid: string): Promise<Disposition[]> {
  const admissionRep =
    'custom:(dispositionLocation,dispositionType,disposition,dispositionEncounter:full,patient:(uuid,identifiers,voided,person:(uuid,display,gender,age,birthdate,birthtime,preferredName,preferredAddress,dead,deathDate)),dispositionObsGroup,visit)';
  const params = {
    v: admissionRep,
    dispositionLocation: locationUuid,
    dispositionType: 'ADMIT,TRANSFER',
  };
  const queryString = new URLSearchParams(params).toString();
  const admissionRequestUrl = `${restBaseUrl}/emrapi/inpatient/request?${queryString}`;
  const response = await openmrsFetch(admissionRequestUrl);
  const result = await response.json();
  return result.results ?? null;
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

export async function cancelAdmissionRequest(cancelAdmissionDto: CancelAdmissionDto) {
  const cancelAdmissionUrl = `${restBaseUrl}/encounter`;
  return postRequest(cancelAdmissionUrl, cancelAdmissionDto);
}

export async function bedSwapRequest(bedSwapDto: BedSwapDto) {
  const cancelAdmissionUrl = `${restBaseUrl}/encounter`;
  return postRequest(cancelAdmissionUrl, bedSwapDto);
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
/** `encounterTypeUuid` and `locationUuid` may be comma-separated lists: FHIR matches any of them. */
export async function getDichargedEncounters(
  encounterTypeUuid: string,
  locationUuid: string,
): Promise<FhirEncounterBundle> {
  const params = {
    _summary: 'data',
    type: encounterTypeUuid,
    location: locationUuid,
    _count: '100',
    _getpagesoffset: '0',
  };
  const queryString = new URLSearchParams(params).toString();
  const encountersUrl = `${fhirBaseUrl}/Encounter?${queryString}`;
  const resp = await openmrsFetch(encountersUrl);
  const result = await resp.json();
  return result;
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

export async function fetchAdmittedPatients(locationUuid: string): Promise<AdmittedListData[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const admittedListUrl = `${etlBaseUrl}/admissions/admitted?locationUuid=${locationUuid}`;
  const resp = await openmrsFetch(admittedListUrl);
  const data = await resp.json();
  return data.results ?? [];
}

export async function fetchPatientsAwaitingDischarge(locationUuid: string): Promise<AwaitingDischargePatientList[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const awaitingDaischargeListUrl = `${etlBaseUrl}/admissions/awaiting-dicharge?locationUuid=${locationUuid}`;
  const resp = await openmrsFetch(awaitingDaischargeListUrl);
  const data = await resp.json();
  return data.results ?? [];
}
