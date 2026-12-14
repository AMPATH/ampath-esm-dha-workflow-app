import useSWR from 'swr';
import { openmrsFetch, restBaseUrl, useConfig, useSession } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../../config-schema';
import { getHieBaseUrl } from '../../utils/get-base-url';

/** The facility record the HIE facility registry returns (fields we display). */
export interface FacilityStatus {
  officialName?: string;
  kephLevel?: string;
  frCode?: string;
  registrationNumber?: string;
  facilityLicenseStatus?: string;
  facilityLicenseStartDate?: string;
  facilityLicenseEndDate?: string;
  facilityType?: string;
  facilityOwnership?: string;
}

/**
 * Why the registry details are (not) shown, so the header can stay quiet but honest:
 * - `ok`            registry record found
 * - `not-linked`    setup missing: no attribute type configured, or the location has no registry code
 * - `no-hie-url`    setup missing: `hieBaseUrl` is not configured
 * - `not-found`     the registry has no facility for that code
 * - `unavailable`   the registry request failed (network / server)
 */
export type FacilityLookupState = 'loading' | 'ok' | 'not-linked' | 'no-hie-url' | 'not-found' | 'unavailable';

interface LookupResult {
  state: Exclude<FacilityLookupState, 'loading' | 'unavailable'>;
  facility?: FacilityStatus;
}

interface LocationWithAttributes {
  attributes?: Array<{ attributeType: { uuid: string }; value: string }>;
}

async function lookupFacility([, locationUuid, attributeTypeUuid]: [string, string, string]): Promise<LookupResult> {
  // 1. The session location carries the facility registry code as an attribute.
  const { data: location } = await openmrsFetch<LocationWithAttributes>(
    `${restBaseUrl}/location/${locationUuid}?v=custom:(uuid,attributes:(value,attributeType:(uuid)))`,
  );
  const registryCode = location?.attributes?.find((a) => a.attributeType?.uuid === attributeTypeUuid)?.value?.trim();
  if (!registryCode) {
    return { state: 'not-linked' };
  }

  // 2. Look the facility up in the HIE facility registry.
  const hieBaseUrl = await getHieBaseUrl();
  if (!hieBaseUrl) {
    return { state: 'no-hie-url' };
  }
  const params = new URLSearchParams({ filterType: 'registrationCode', filterValue: registryCode, locationUuid });
  const { data } = await openmrsFetch<{ message?: FacilityStatus }>(`${hieBaseUrl}/facility/search?${params}`);
  const facility = data?.message;
  return facility && (facility.officialName || facility.facilityLicenseStatus)
    ? { state: 'ok', facility }
    : { state: 'not-found' };
}

/**
 * The session facility's registry record (Keph level, license status…).
 * Cached by SWR per location, so every page header shares one request.
 * Never throws or shows a snackbar: problems come back as a quiet `state`.
 */
export function useFacilityStatus() {
  const { sessionLocation } = useSession();
  const { facilityRegistryCodeAttributeTypeUuid } = useConfig<ConfigObject>();
  const locationUuid = sessionLocation?.uuid;
  const attributeTypeUuid = facilityRegistryCodeAttributeTypeUuid?.trim();

  const { data, error, isLoading } = useSWR(
    locationUuid && attributeTypeUuid ? ['facility-status', locationUuid, attributeTypeUuid] : null,
    lookupFacility,
    { revalidateOnFocus: false, dedupingInterval: 10 * 60 * 1000, shouldRetryOnError: false },
  );

  let state: FacilityLookupState;
  if (!attributeTypeUuid) state = 'not-linked';
  else if (isLoading) state = 'loading';
  else if (error) state = 'unavailable';
  else state = data?.state ?? 'loading';

  return {
    state,
    facility: data?.facility ?? null,
    sessionLocationName: sessionLocation?.display,
    attributeTypeUuid,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const EXPIRY_WARNING_DAYS = 30;

export type LicenseHealth = 'ok' | 'expiring' | 'bad';

/** Licensed and > 30 days left → ok; licensed but ≤ 30 days → expiring; otherwise → bad. */
export function getLicenseHealth(facility: FacilityStatus): { health: LicenseHealth; daysLeft: number | null } {
  const end = facility.facilityLicenseEndDate ? new Date(facility.facilityLicenseEndDate).getTime() : NaN;
  const daysLeft = isNaN(end) ? null : Math.ceil((end - Date.now()) / DAY_MS);
  if (!isLicensed(facility.facilityLicenseStatus) || (daysLeft !== null && daysLeft < 0)) {
    return { health: 'bad', daysLeft };
  }
  if (daysLeft !== null && daysLeft <= EXPIRY_WARNING_DAYS) {
    return { health: 'expiring', daysLeft };
  }
  return { health: 'ok', daysLeft };
}

export const isLicensed = (status?: string) => status?.trim().toUpperCase() === 'LICENSED';

/** "LEVEL 3A" → "Level 3A", "KESSES HEALTH CENTRE" → "Kesses Health Centre". */
export const toTitleCase = (value?: string) =>
  (value ?? '')
    .trim()
    .split(/\s+/)
    .map((word) => (/\d/.test(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
    .join(' ');

export const formatDate = (value?: string) => {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(d.getTime())
    ? value
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
