import dayjs from 'dayjs';
import { type WardDischargeConfig } from '../../config-schema';
import {
  DISCHARGE_FIELD_KEYS,
  type DischargeFieldKey,
  type DischargeFollowUpForm,
  type DischargeVisibilityRule,
} from '../config/adt-config.defaults';

// ---------------------------------------------------------------- types

export interface DiagnosisValue {
  conceptUuid: string;
  display: string;
}

/** Form state. Every field is a string ('' = empty); dates are YYYY-MM-DD. */
export type DischargeFormValues = Record<DischargeFieldKey, string> & {
  primaryDiagnoses: Array<DiagnosisValue>;
  secondaryDiagnoses: Array<DiagnosisValue>;
};

export interface ExistingObs {
  uuid: string;
  conceptUuid: string;
  /** Normalised: coded → concept uuid, date → YYYY-MM-DD, numeric/text → string. */
  value: string;
}

export interface ExistingDiagnosis {
  uuid: string;
  conceptUuid: string;
  display: string;
  rank: number;
}

export interface ExistingDischargeEncounter {
  uuid: string;
  encounterDatetime: string;
  obs: Array<ExistingObs>;
  diagnoses: Array<ExistingDiagnosis>;
}

export interface DischargeContext {
  patientUuid: string;
  visitUuid: string;
  visitStartDatetime: string | null;
  /** Ward location: the discharge encounter's location. */
  locationUuid: string;
  providerUuid: string | null;
  /** Start of the current admission (admission or bed-assignment encounter), if found. */
  admissionDatetime: string | null;
  existingEncounter: ExistingDischargeEncounter | null;
  now: Date;
}

export type DischargeFieldKind = 'date' | 'number' | 'coded' | 'text' | 'doctor';

/** How each field is entered and saved. Structural, so it is code, not config. */
export const DISCHARGE_FIELD_KINDS: Record<DischargeFieldKey, DischargeFieldKind> = {
  dateAdmission: 'date',
  dischargeDate: 'date',
  admitToWard: 'coded',
  lengthOfStay: 'number',
  complications: 'text',
  clinicalNotes: 'text',
  examinationFindings: 'text',
  investigationResultsReceived: 'text',
  courseOfManagement: 'text',
  conditionAtDischarge: 'text',
  dischargeStatus: 'coded',
  transferToMortuary: 'coded',
  referredTo: 'coded',
  referralFacility: 'text',
  followUpWith: 'coded',
  dischargeInstructions: 'text',
  followUpPlan: 'text',
  rtc: 'date',
  doctor: 'doctor',
};

export const DATE_FORMAT = 'YYYY-MM-DD';

/**
 * A date-only answer as YYYY-MM-DD. The server returns it as midnight in its timezone
 * (e.g. 2026-12-10T00:00:00.000+0300); converting that to local time could shift the day,
 * so the date part is taken as written.
 */
export function dateOnly(value: unknown): string {
  const text = String(value ?? '');
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  return match ? match[1] : text ? dayjs(text).format(DATE_FORMAT) : '';
}

/** Page layout shared by the form and the printed summary. Unconfigured, hidden or rule-hidden fields are skipped. */
export type DischargeSectionItem = DischargeFieldKey | 'diagnoses' | 'medicationsLauncher' | 'appointmentsLauncher';

export const DISCHARGE_SECTIONS: Array<{ title: string; fields: Array<DischargeSectionItem> }> = [
  { title: 'Admission', fields: ['dateAdmission', 'dischargeDate', 'admitToWard', 'lengthOfStay'] },
  { title: 'Diagnoses', fields: ['diagnoses'] },
  {
    title: 'Clinical summary',
    fields: ['complications', 'clinicalNotes', 'examinationFindings', 'investigationResultsReceived'],
  },
  {
    title: 'Management and outcome',
    fields: [
      'courseOfManagement',
      'conditionAtDischarge',
      'dischargeStatus',
      'transferToMortuary',
      'referredTo',
      'referralFacility',
      'followUpWith',
    ],
  },
  {
    title: 'Medications and follow-up',
    fields: ['medicationsLauncher', 'dischargeInstructions', 'followUpPlan', 'appointmentsLauncher', 'rtc', 'doctor'],
  },
];

export function emptyDischargeValues(): DischargeFormValues {
  const values = Object.fromEntries(DISCHARGE_FIELD_KEYS.map((k) => [k, ''])) as Record<DischargeFieldKey, string>;
  return { ...values, primaryDiagnoses: [], secondaryDiagnoses: [] };
}

// ---------------------------------------------------------------- visibility

/**
 * Whether a field or launcher is shown, following the configured rules. A rule's
 * controlling field counts as empty when that field is itself hidden, so chains
 * (outcome → referred to → facility) collapse correctly.
 */
export function isTargetVisible(
  target: string,
  values: Partial<Record<string, unknown>>,
  rules: Array<DischargeVisibilityRule>,
  seen: Set<string> = new Set(),
): boolean {
  if (seen.has(target)) return true; // guard against a misconfigured cycle
  const nextSeen = new Set(seen).add(target);
  return rules
    .filter((rule) => rule.target === target)
    .every((rule) => {
      const controllingVisible = isTargetVisible(rule.whenField, values, rules, nextSeen);
      const answer = controllingVisible ? String(values[rule.whenField] ?? '') : '';
      const matches = answer !== '' && rule.values.includes(answer);
      return rule.operator === 'notIn' ? !matches : matches;
    });
}

/** A field is active (shown, validated, saved) when configured, not hidden, and its rules allow it. */
export function isFieldActive(key: DischargeFieldKey, values: DischargeFormValues, config: WardDischargeConfig) {
  const field = config.fields[key];
  if (!field || field.mode === 'hidden' || !field.conceptUuid) return false;
  return isTargetVisible(key, values, config.visibilityRules);
}

// ---------------------------------------------------------------- length of stay

export function computeLengthOfStay(
  admissionDate: string,
  dischargeDate: string,
  rules: WardDischargeConfig['rules'],
): number | null {
  if (!admissionDate || !dischargeDate) return null;
  const start = dayjs(admissionDate).startOf('day');
  const end = dayjs(dischargeDate).startOf('day');
  if (!start.isValid() || !end.isValid() || end.isBefore(start)) return null;
  const days = end.diff(start, 'day') + (rules.lengthOfStayCountsAdmissionDay ? 1 : 0);
  return Math.max(days, rules.minimumLengthOfStay);
}

// ---------------------------------------------------------------- validation

export type DischargeErrors = Partial<Record<DischargeFieldKey | 'primaryDiagnoses' | 'secondaryDiagnoses', string>>;

export function validateDischarge(
  values: DischargeFormValues,
  config: WardDischargeConfig,
  ctx: Pick<DischargeContext, 'now'>,
): DischargeErrors {
  const errors: DischargeErrors = {};
  const today = dayjs(ctx.now).startOf('day');

  for (const key of DISCHARGE_FIELD_KEYS) {
    if (key === 'lengthOfStay') continue; // calculated
    const field = config.fields[key];
    if (field.required && isFieldActive(key, values, config) && !values[key]?.trim()) {
      errors[key] = `${field.label} is required.`;
    }
  }

  const admission = values.dateAdmission ? dayjs(values.dateAdmission) : null;
  const discharge = values.dischargeDate ? dayjs(values.dischargeDate) : null;

  if (admission && admission.isAfter(today, 'day')) {
    errors.dateAdmission = 'Admission date cannot be in the future.';
  }
  if (discharge) {
    if (!config.rules.allowFutureDischarge && discharge.isAfter(today, 'day')) {
      errors.dischargeDate = 'Discharge date cannot be in the future.';
    } else if (admission && discharge.isBefore(admission, 'day')) {
      errors.dischargeDate = 'Discharge date must be on or after the admission date.';
    } else if (config.rules.maxBackdateDays > 0 && today.diff(discharge, 'day') > config.rules.maxBackdateDays) {
      errors.dischargeDate = `Discharge date cannot be more than ${config.rules.maxBackdateDays} days ago.`;
    }
  }
  if (values.rtc && isFieldActive('rtc', values, config)) {
    const base = discharge ?? today;
    if (!dayjs(values.rtc).isAfter(base, 'day')) {
      errors.rtc = 'Return to clinic date must be after the discharge date.';
    }
  }
  if (values.doctor && isFieldActive('doctor', values, config) && !/^\d+$/.test(values.doctor.trim())) {
    errors.doctor = 'The selected doctor has no valid national ID on record.';
  }

  const minimum = config.diagnoses.minimumPrimary;
  if (values.primaryDiagnoses.length < minimum) {
    errors.primaryDiagnoses =
      minimum === 1 ? 'Add at least one primary diagnosis.' : `Add at least ${minimum} primary diagnoses.`;
  }
  const primaryIds = new Set(values.primaryDiagnoses.map((d) => d.conceptUuid));
  if (values.secondaryDiagnoses.some((d) => primaryIds.has(d.conceptUuid))) {
    errors.secondaryDiagnoses = 'A diagnosis cannot be both primary and secondary.';
  }
  return errors;
}

// ---------------------------------------------------------------- payload

/** OpenMRS REST datetime format. */
const toRestDatetime = (d: dayjs.Dayjs) => d.format('YYYY-MM-DDTHH:mm:ss.SSSZZ');

/**
 * The encounter datetime is the discharge date. Today → now. Past day → midday, kept
 * after the admission and visit start (the awaiting-discharge list needs it after the
 * bed assignment) and never in the future.
 */
export function resolveEncounterDatetime(dischargeDate: string, ctx: DischargeContext): string {
  const now = dayjs(ctx.now);
  let at = dayjs(dischargeDate).isSame(now, 'day') ? now : dayjs(dischargeDate).hour(12).minute(0).second(0);
  for (const floor of [ctx.admissionDatetime, ctx.visitStartDatetime]) {
    if (floor && !at.isAfter(dayjs(floor))) {
      at = dayjs(floor).add(1, 'minute');
    }
  }
  if (at.isAfter(now)) at = now;
  return toRestDatetime(at);
}

function obsValue(kind: DischargeFieldKind, raw: string): string | number {
  if (kind === 'number' || kind === 'doctor') return Number(raw);
  return kind === 'text' ? raw.trim() : raw;
}

/** Saved values per field, with length of stay recalculated and inactive fields dropped. */
export function valuesToSave(values: DischargeFormValues, config: WardDischargeConfig) {
  const los = computeLengthOfStay(values.dateAdmission, values.dischargeDate, config.rules);
  const withLos = {
    ...values,
    lengthOfStay:
      config.fields.lengthOfStay.mode === 'readonly' ? (los === null ? '' : String(los)) : values.lengthOfStay,
  };
  const out = new Map<DischargeFieldKey, string>();
  for (const key of DISCHARGE_FIELD_KEYS) {
    const value = (withLos[key] ?? '').trim();
    if (value && isFieldActive(key, withLos, config)) out.set(key, value);
  }
  return out;
}

export function buildDischargeEncounterPayload(
  values: DischargeFormValues,
  ctx: DischargeContext,
  config: WardDischargeConfig,
) {
  const saved = valuesToSave(values, config);
  const existing = ctx.existingEncounter;
  const namespace = config.form.formFieldNamespace;

  // ---- obs
  const obs: Array<Record<string, unknown>> = [];
  const handledExisting = new Set<string>();
  for (const key of DISCHARGE_FIELD_KEYS) {
    const field = config.fields[key];
    if (!field.conceptUuid) continue;
    const previous = existing?.obs.find((o) => o.conceptUuid === field.conceptUuid && !handledExisting.has(o.uuid));
    if (previous) handledExisting.add(previous.uuid);
    const value = saved.get(key);
    const kind = DISCHARGE_FIELD_KINDS[key];
    if (value === undefined) {
      if (previous) obs.push({ uuid: previous.uuid, voided: true });
      continue;
    }
    const normalisedNew = kind === 'number' || kind === 'doctor' ? String(Number(value)) : value;
    if (previous && previous.value === normalisedNew) continue; // unchanged
    obs.push({
      ...(previous ? { uuid: previous.uuid } : {}),
      concept: field.conceptUuid,
      value: obsValue(kind, value),
      formFieldNamespace: namespace,
      formFieldPath: field.formFieldPath,
    });
  }

  // ---- diagnoses
  const { primaryRank, secondaryRank, certainty, primaryFormFieldPath, secondaryFormFieldPath } = config.diagnoses;
  const wanted = [
    ...values.primaryDiagnoses.map((d) => ({ ...d, rank: primaryRank, path: primaryFormFieldPath })),
    ...values.secondaryDiagnoses.map((d) => ({ ...d, rank: secondaryRank, path: secondaryFormFieldPath })),
  ];
  const diagnoses: Array<Record<string, unknown>> = [];
  const kept = new Set<string>();
  for (const d of wanted) {
    const same = existing?.diagnoses.find(
      (e) => e.conceptUuid === d.conceptUuid && e.rank === d.rank && !kept.has(e.uuid),
    );
    if (same) {
      kept.add(same.uuid);
      continue;
    }
    diagnoses.push({
      patient: ctx.patientUuid,
      condition: null,
      diagnosis: { coded: d.conceptUuid },
      certainty,
      rank: d.rank,
      formFieldNamespace: namespace,
      formFieldPath: d.path,
    });
  }
  existing?.diagnoses.filter((e) => !kept.has(e.uuid)).forEach((e) => diagnoses.push({ uuid: e.uuid, voided: true }));

  const encounterDatetime = resolveEncounterDatetime(values.dischargeDate, ctx);

  if (existing) {
    return {
      uuid: existing.uuid,
      payload: { encounterDatetime, obs, diagnoses },
    };
  }
  return {
    uuid: null,
    payload: {
      patient: ctx.patientUuid,
      encounterType: config.form.encounterTypeUuid,
      location: ctx.locationUuid,
      visit: ctx.visitUuid,
      form: config.form.formUuid,
      encounterDatetime,
      ...(ctx.providerUuid
        ? { encounterProviders: [{ provider: ctx.providerUuid, encounterRole: config.form.encounterRoleUuid }] }
        : {}),
      obs,
      diagnoses,
    },
  };
}

// ---------------------------------------------------------------- follow-up forms

/** Follow-up forms whose condition the native form's answers meet. */
export function followUpFormsForValues(
  values: Partial<Record<string, unknown>>,
  followUps: Array<DischargeFollowUpForm>,
): Array<DischargeFollowUpForm> {
  return followUps.filter((f) => f.values.includes(String(values[f.whenField] ?? '')));
}

/** Follow-up forms whose condition a saved encounter (REST, any rep with obs) meets. */
export function followUpFormsForEncounter(encounter: any, config: WardDischargeConfig): Array<DischargeFollowUpForm> {
  const codedAnswers = new Map<string, Set<string>>();
  const pending = [...(encounter?.obs ?? [])];
  while (pending.length) {
    const observation = pending.pop();
    if (!observation || observation.voided) continue;
    const conceptUuid = observation.concept?.uuid;
    const value = observation.valueCoded ?? observation.value;
    const codedUuid = typeof value === 'string' ? value : value?.uuid;
    if (conceptUuid && codedUuid) {
      if (!codedAnswers.has(conceptUuid)) codedAnswers.set(conceptUuid, new Set());
      codedAnswers.get(conceptUuid).add(codedUuid);
    }
    pending.push(...(observation.groupMembers ?? []), ...(observation.obs ?? []));
  }
  return config.followUpForms.filter((f) => {
    const conceptUuid = config.fields[f.whenField]?.conceptUuid;
    const answers = conceptUuid ? codedAnswers.get(conceptUuid) : undefined;
    return Boolean(answers && f.values.some((v) => answers.has(v)));
  });
}
