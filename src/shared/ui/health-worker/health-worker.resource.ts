import useSWR from 'swr';
import { openmrsFetch, restBaseUrl, useSession } from '@openmrs/esm-framework';
import { getHieBaseUrl } from '../../utils/get-base-url';

export interface PractitionerLicense {
  id?: string;
  license_type?: string;
  license_start?: string;
  license_end?: string;
}

/** HIE Health Worker Registry record (fields as returned by {hieBaseUrl}/practitioner/search). */
export interface Practitioner {
  membership?: {
    id?: string;
    full_name?: string;
    registration_id?: string;
    licensing_body?: string;
    specialty?: string;
    status?: string;
  };
  professional_details?: { specialty?: string; profession?: string; [key: string]: unknown };
  contacts?: { email?: string; phone?: string };
  licenses?: PractitionerLicense[];
}

interface ProviderAttribute {
  value?: string;
  attributeType?: { display?: string };
}

const findAttribute = (attributes: ProviderAttribute[], name: string) =>
  attributes.find((a) => a.attributeType?.display?.trim().toLowerCase().includes(name.toLowerCase()))?.value;

/**
 * The logged-in health worker's registry record, looked up the same way as the HIE header banner:
 * provider attributes (National ID, else licence number) → {hieBaseUrl}/practitioner/search.
 */
async function fetchPractitioner(providerUuid: string, locationUuid: string): Promise<Practitioner | null> {
  const providerRes = await openmrsFetch(`${restBaseUrl}/provider/${providerUuid}?v=full`);
  const attributes: ProviderAttribute[] = providerRes?.data?.attributes ?? [];
  const nationalId = findAttribute(attributes, 'National Id');
  const licenceNumber = findAttribute(attributes, 'Licence Number');
  if (!nationalId && !licenceNumber) return null;

  const hieBaseUrl = await getHieBaseUrl();
  const params = new URLSearchParams(
    nationalId
      ? { identifierType: 'National ID', identifierValue: nationalId, locationUuid }
      : { identifierType: 'id', identifierValue: licenceNumber, locationUuid },
  );
  const res = await openmrsFetch(`${hieBaseUrl}/practitioner/search?${params.toString()}`);
  const data = res?.data;
  const record = Array.isArray(data) ? (data[0]?.message ?? data[0]) : (data?.message ?? data);
  if (record?.error) throw new Error(String(record.error));
  return record ?? null;
}

/**
 * Loaded only when the drawer opens; cached for the session (registry details rarely change), so
 * opening it again doesn't call the registry again.
 */
export function useHealthWorker() {
  const session = useSession();
  const providerUuid = session?.currentProvider?.uuid;
  const locationUuid = session?.sessionLocation?.uuid;
  const { data, error, isLoading, mutate } = useSWR(
    providerUuid && locationUuid ? ['hie-health-worker', providerUuid, locationUuid] : null,
    () => fetchPractitioner(providerUuid, locationUuid),
    { revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false, dedupingInterval: 10 * 60_000 },
  );
  return { practitioner: data, error, isLoading, retry: () => mutate(), hasProvider: !!providerUuid };
}

export type LicenseState = 'active' | 'expiring' | 'expired' | 'unknown';

/** Expiring = within 30 days, the same window the HIE banner warns about. */
export function getLicenseState(end?: string): { state: LicenseState; daysLeft: number | null } {
  if (!end) return { state: 'unknown', daysLeft: null };
  const ms = new Date(end).getTime();
  if (Number.isNaN(ms)) return { state: 'unknown', daysLeft: null };
  const daysLeft = Math.ceil((ms - Date.now()) / 86_400_000);
  if (daysLeft < 0) return { state: 'expired', daysLeft };
  if (daysLeft <= 30) return { state: 'expiring', daysLeft };
  return { state: 'active', daysLeft };
}

/** Latest-ending license first. */
export const sortLicenses = (licenses: PractitionerLicense[] = []) =>
  [...licenses].sort((a, b) => new Date(b.license_end ?? 0).getTime() - new Date(a.license_end ?? 0).getTime());
