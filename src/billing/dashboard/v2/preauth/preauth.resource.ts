import { openmrsFetch, restBaseUrl, type Visit } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { fetchFacilityPreauthBills } from '../../../billing-claims.resource';
import { type Intervention } from '../../../../claims';
import { type PatientFacilityBillDetails } from '../types';
import { getConsentToken } from '../../../../shared/services/claims.resource';

const PREAUTH_CODE_KEY = 'ampath.preauthCode';

export const asBool = (v: unknown): boolean => {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v === 1;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    return s === 'true' || s === '1' || s === 'yes';
  }
  return false;
};

/** SHA coverage flags for an intervention_code (from interventions coverage API). */
export type ShaInterventionPreauthFlags = {
  needsPreauth: boolean;
  needsManualPreauthApproval: boolean;
  intervention?: Intervention | null;
};

/**
 * Bill lines that need elective preauth (`needsManualPreauthApproval`) and are not yet approved.
 */
export const needsElectivePreauth = (item: PatientFacilityBillDetails): boolean => {
  if (!item?.intervention_code) {
    return false;
  }
  if (asBool(item.preauth_approved)) {
    return false;
  }
  if (item.elective_preauth != null) {
    return asBool(item.elective_preauth);
  }
  return false;
};

/**
 * Bill lines that need normal (non-elective) preauth and are not yet approved.
 * Prefer ETL flags when present; otherwise use SHA intervention coverage for the
 * bill's `intervention_code` (`needsPreauth` && !`needsManualPreauthApproval`).
 * @see https://hie-docs.dha.go.ke/docs/claims/process/preauths/normalPreauths
 */
export const needsNormalPreauth = (
  item: PatientFacilityBillDetails,
  sha?: ShaInterventionPreauthFlags | null,
): boolean => {
  if (!item?.intervention_code) {
    return false;
  }
  if (asBool(item.preauth_approved)) {
    return false;
  }
  // Elective is a separate queue / workspace mode
  if (asBool(item.elective_preauth)) {
    return false;
  }
  // Prefer explicit ETL flags when the bill payload includes them
  if (item.requires_preauth != null) {
    return asBool(item.requires_preauth) && !asBool(item.elective_preauth);
  }
  if (item.normal_preauth != null) {
    return asBool(item.normal_preauth);
  }
  // Facility bill lines often omit ETL flags — use SHA coverage for intervention_code
  if (sha) {
    return Boolean(sha.needsPreauth) && !Boolean(sha.needsManualPreauthApproval);
  }
  return false;
};

export async function fetchActiveVisitForPatient(patientUuid: string, locationUuid?: string): Promise<Visit | null> {
  if (!patientUuid) {
    return null;
  }
  const params = new URLSearchParams({
    patient: patientUuid,
    includeInactive: 'false',
    fromStartDate: dayjs().startOf('day').toISOString(),
    v: 'full',
    limit: '1',
  });
  if (locationUuid) {
    params.set('location', locationUuid);
  }
  const response = await openmrsFetch(`${restBaseUrl}/visit?${params.toString()}`);
  const results = response?.data?.results as Visit[] | undefined;
  return results?.[0] ?? null;
}

export async function fetchPreauthBillItems(
  locationUuid: string,
  billingDate: string,
): Promise<PatientFacilityBillDetails[]> {
  const results = await fetchFacilityPreauthBills({ locationUuid, billingDate });
  return (results ?? []).filter((item) => {
    if (!item?.intervention_code) return false;
    if (asBool(item.preauth_approved)) return false;
    if (asBool(item.elective_preauth)) return true;
    if (item.requires_preauth != null || item.normal_preauth != null) {
      return needsNormalPreauth(item);
    }
    return true;
  });
}

export function resolveConsentTokenForVisit(visit: Visit | null | undefined): string {
  if (!visit) return '';
  return getConsentToken(visit);
}

export function getStoredPreauthCode(consentToken: string, interventionCode: string): string | undefined {
  try {
    const raw = sessionStorage.getItem(PREAUTH_CODE_KEY);
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[`${consentToken}::${interventionCode}`];
  } catch {
    return undefined;
  }
}

export function parseDocTypes(csv?: string | null): string[] {
  if (!csv) return [];
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function interventionFlagsFromBillItem(item: PatientFacilityBillDetails) {
  return {
    code: item.intervention_code,
    ...readSpecialtyFlags(item),
    requiredPreauthDocumentTypes: parseDocTypes(item.required_preauth_document_types),
    applicableDocumentTypes: parseDocTypes(item.applicable_document_types),
  };
}

/** Specialty flags from visit/SHA/bill payloads (snake_case or camelCase). */
export function readSpecialtyFlags(source: unknown): {
  requiresSurgicalPreauth: boolean;
  requiresRenalPreauth: boolean;
  requiresOncologyPreauth: boolean;
  requiresRadiologyPreauth: boolean;
  requiresOpticalPreauth: boolean;
} {
  const s = (source ?? {}) as Record<string, unknown>;
  return {
    requiresSurgicalPreauth: asBool(s.requiresSurgicalPreauth ?? s.requires_surgical_preauth),
    requiresRenalPreauth: asBool(s.requiresRenalPreauth ?? s.requires_renal_preauth),
    requiresOncologyPreauth: asBool(s.requiresOncologyPreauth ?? s.requires_oncology_preauth),
    requiresRadiologyPreauth: asBool(s.requiresRadiologyPreauth ?? s.requires_radiology_preauth),
    requiresOpticalPreauth: asBool(s.requiresOpticalPreauth ?? s.requires_optical_preauth),
  };
}

export function preauthFormLabel(flags: {
  requiresSurgicalPreauth?: boolean;
  requiresRenalPreauth?: boolean;
  requiresOncologyPreauth?: boolean;
  requiresRadiologyPreauth?: boolean;
  requiresOpticalPreauth?: boolean;
}): string {
  if (flags.requiresSurgicalPreauth) return 'Surgical';
  if (flags.requiresRenalPreauth) return 'Renal';
  if (flags.requiresOncologyPreauth) return 'Oncology';
  if (flags.requiresRadiologyPreauth) return 'Imaging';
  if (flags.requiresOpticalPreauth) return 'Optical';
  return 'Normal';
}

/** Reusable preauth status check — prefer these over calling getPreauthPreview directly. */
export {
  checkPreauthStatus,
  usePreauthPreview,
  isPreauthFinalised,
  isPreauthTerminalFailure,
  invalidatePreauthPreview,
  preauthPreviewSwrKey,
  type PreauthCheckKind,
  type PreauthCheckResult,
} from '../../../../claims/claims.resource';
