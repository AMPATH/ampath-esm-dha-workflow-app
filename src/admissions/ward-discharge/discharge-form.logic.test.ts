jest.mock('@openmrs/esm-framework', () => ({
  Type: new Proxy({}, { get: (_target, key) => String(key) }),
  validator: (fn: unknown, message: string) => ({ fn, message }),
  validators: { isUrl: {} },
}));

import dayjs from 'dayjs';
import { configSchema, type WardDischargeConfig } from '../../config-schema';
import { DECEASED_CONCEPT } from '../config/adt-config.defaults';
import {
  buildDischargeEncounterPayload,
  computeLengthOfStay,
  emptyDischargeValues,
  followUpFormsForValues,
  isFieldActive,
  resolveEncounterDatetime,
  validateDischarge,
  type DischargeContext,
  type DischargeFormValues,
} from './discharge-form.logic';

function defaultsOf(schema: Record<string, any>): any {
  if ('_default' in schema) return schema._default;
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key, value]) => !key.startsWith('_') && value && typeof value === 'object')
      .map(([key, value]) => [key, defaultsOf(value)]),
  );
}

const config = defaultsOf(configSchema).wardDischarge as WardDischargeConfig;
const f = config.fields;
const RECOVERED = f.dischargeStatus.answers.find((a) => a.label === 'Recovered').conceptUuid;
const REFERRALS_OUT = f.dischargeStatus.answers.find((a) => a.label.startsWith('Referrals out')).conceptUuid;
const COMMUNITY_UNIT = f.referredTo.answers[0].conceptUuid;
const NOW = new Date('2026-12-16T10:30:00+03:00');

const ctx = (over: Partial<DischargeContext> = {}): DischargeContext => ({
  patientUuid: 'patient-1',
  visitUuid: 'visit-1',
  visitStartDatetime: '2026-12-10T08:00:00.000+0300',
  locationUuid: 'ward-1',
  providerUuid: 'provider-1',
  admissionDatetime: '2026-12-10T09:00:00.000+0300',
  existingEncounter: null,
  now: NOW,
  ...over,
});

function filled(over: Partial<DischargeFormValues> = {}): DischargeFormValues {
  return {
    ...emptyDischargeValues(),
    dateAdmission: '2026-12-10',
    dischargeDate: '2026-12-16',
    complications: 'None',
    clinicalNotes: 'Cough and fever for 5 days',
    examinationFindings: 'Right basal crepitations',
    investigationResultsReceived: 'CXR right lower lobe consolidation',
    dischargeStatus: RECOVERED,
    doctor: '25900815',
    primaryDiagnoses: [{ conceptUuid: 'dx-pneumonia', display: 'Pneumonia' }],
    ...over,
  };
}

describe('visibility', () => {
  it('shows mortuary only for Deceased, and hides drugs/RTC for Deceased', () => {
    const recovered = filled();
    const deceased = filled({ dischargeStatus: DECEASED_CONCEPT });
    expect(isFieldActive('transferToMortuary', recovered, config)).toBe(false);
    expect(isFieldActive('transferToMortuary', deceased, config)).toBe(true);
    expect(isFieldActive('rtc', recovered, config)).toBe(true);
    expect(isFieldActive('rtc', deceased, config)).toBe(false);
  });

  it('collapses a chain when the controlling field becomes hidden', () => {
    const anotherFacility = f.referredTo.answers[1].conceptUuid;
    const withFacility = {
      ...config,
      fields: {
        ...f,
        referralFacility: { ...f.referralFacility, mode: 'editable' as const, conceptUuid: 'facility-c' },
      },
    };
    const referred = filled({ dischargeStatus: REFERRALS_OUT, referredTo: anotherFacility });
    expect(isFieldActive('referralFacility', referred, withFacility)).toBe(true);
    // Outcome changed: "Referred to" is hidden, so its stale answer no longer shows the facility.
    expect(isFieldActive('referralFacility', { ...referred, dischargeStatus: RECOVERED }, withFacility)).toBe(false);
  });

  it('keeps the referral facility hidden until a concept is configured', () => {
    expect(isFieldActive('referralFacility', filled({ dischargeStatus: REFERRALS_OUT }), config)).toBe(false);
  });
});

describe('length of stay', () => {
  it('counts nights by default and follows the config rules', () => {
    expect(computeLengthOfStay('2026-12-10', '2026-12-16', config.rules)).toBe(6);
    expect(computeLengthOfStay('2026-12-16', '2026-12-16', config.rules)).toBe(0);
    expect(
      computeLengthOfStay('2026-12-16', '2026-12-16', { ...config.rules, lengthOfStayCountsAdmissionDay: true }),
    ).toBe(1);
    expect(computeLengthOfStay('2026-12-16', '2026-12-10', config.rules)).toBeNull();
  });
});

describe('validation', () => {
  it('accepts a complete discharge', () => {
    expect(validateDischarge(filled(), config, { now: NOW })).toEqual({});
  });

  it('requires the doctor and at least one primary diagnosis', () => {
    const errors = validateDischarge(filled({ doctor: '', primaryDiagnoses: [] }), config, { now: NOW });
    expect(errors.doctor).toBeDefined();
    expect(errors.primaryDiagnoses).toBeDefined();
  });

  it('checks date order, future and back-dating limits', () => {
    expect(validateDischarge(filled({ dischargeDate: '2026-12-09' }), config, { now: NOW }).dischargeDate).toMatch(
      /on or after the admission/,
    );
    expect(validateDischarge(filled({ dischargeDate: '2026-12-17' }), config, { now: NOW }).dischargeDate).toMatch(
      /future/,
    );
    expect(
      validateDischarge(filled({ dateAdmission: '2026-10-01', dischargeDate: '2026-11-01' }), config, { now: NOW })
        .dischargeDate,
    ).toMatch(/30 days/);
    expect(validateDischarge(filled({ rtc: '2026-12-16' }), config, { now: NOW }).rtc).toBeDefined();
  });

  it('requires the mortuary answer only when Deceased', () => {
    expect(
      validateDischarge(filled({ dischargeStatus: DECEASED_CONCEPT }), config, { now: NOW }).transferToMortuary,
    ).toBeDefined();
    expect(validateDischarge(filled(), config, { now: NOW }).transferToMortuary).toBeUndefined();
  });

  it('rejects the same diagnosis as primary and secondary', () => {
    const dx = { conceptUuid: 'dx-pneumonia', display: 'Pneumonia' };
    expect(
      validateDischarge(filled({ secondaryDiagnoses: [dx] }), config, { now: NOW }).secondaryDiagnoses,
    ).toBeDefined();
  });
});

describe('encounter datetime', () => {
  // Expected values are built in the machine's own timezone, like the code under test.
  const rest = (d: dayjs.Dayjs) => d.format('YYYY-MM-DDTHH:mm:ss.SSSZZ');
  it('uses now for today and midday for an earlier day, never before admission', () => {
    const now = dayjs(NOW);
    expect(resolveEncounterDatetime(now.format('YYYY-MM-DD'), ctx())).toBe(rest(now));
    expect(resolveEncounterDatetime('2026-12-12', ctx())).toBe(rest(dayjs('2026-12-12').hour(12)));
    const lateAdmission = dayjs('2026-12-10').hour(15);
    expect(resolveEncounterDatetime('2026-12-10', ctx({ admissionDatetime: lateAdmission.toISOString() }))).toBe(
      rest(lateAdmission.add(1, 'minute')),
    );
  });
});

describe('payload', () => {
  it('creates the discharge encounter the legacy form produced, with corrected ranks', () => {
    const { uuid, payload } = buildDischargeEncounterPayload(
      filled({ secondaryDiagnoses: [{ conceptUuid: 'dx-htn', display: 'Hypertension' }] }),
      ctx(),
      config,
    );
    expect(uuid).toBeNull();
    expect(payload).toMatchObject({
      patient: 'patient-1',
      encounterType: config.form.encounterTypeUuid,
      form: config.form.formUuid,
      location: 'ward-1',
      visit: 'visit-1',
      encounterProviders: [{ provider: 'provider-1', encounterRole: config.form.encounterRoleUuid }],
    });
    const obs = payload.obs as Array<Record<string, unknown>>;
    const byConcept = Object.fromEntries(obs.map((o) => [o.concept, o]));
    expect(byConcept[f.dischargeDate.conceptUuid]).toMatchObject({
      value: '2026-12-16',
      formFieldNamespace: 'O3',
      formFieldPath: 'dischargeDate',
    });
    expect(byConcept[f.lengthOfStay.conceptUuid].value).toBe(6);
    expect(byConcept[f.doctor.conceptUuid].value).toBe(25900815);
    expect(byConcept[f.dischargeStatus.conceptUuid].value).toBe(RECOVERED);
    // Hidden or empty fields are not sent.
    expect(byConcept[f.transferToMortuary.conceptUuid]).toBeUndefined();
    expect(byConcept[f.rtc.conceptUuid]).toBeUndefined();

    expect(payload.diagnoses).toEqual([
      expect.objectContaining({ diagnosis: { coded: 'dx-pneumonia' }, rank: 1, certainty: 'CONFIRMED' }),
      expect.objectContaining({ diagnosis: { coded: 'dx-htn' }, rank: 2 }),
    ]);
  });

  it('on edit, updates changed answers, voids removed ones and leaves the rest alone', () => {
    const existing = {
      uuid: 'enc-1',
      encounterDatetime: '2026-12-15T10:00:00.000+0300',
      obs: [
        { uuid: 'o-status', conceptUuid: f.dischargeStatus.conceptUuid, value: DECEASED_CONCEPT },
        {
          uuid: 'o-mortuary',
          conceptUuid: f.transferToMortuary.conceptUuid,
          value: f.transferToMortuary.answers[1].conceptUuid,
        },
        { uuid: 'o-complications', conceptUuid: f.complications.conceptUuid, value: 'None' },
      ],
      diagnoses: [
        { uuid: 'd-keep', conceptUuid: 'dx-pneumonia', display: 'Pneumonia', rank: 1 },
        { uuid: 'd-drop', conceptUuid: 'dx-old', display: 'Old', rank: 2 },
      ],
    };
    const { uuid, payload } = buildDischargeEncounterPayload(filled(), ctx({ existingEncounter: existing }), config);
    expect(uuid).toBe('enc-1');
    expect(payload).not.toHaveProperty('patient');
    const obs = payload.obs as Array<Record<string, unknown>>;
    expect(obs).toContainEqual(expect.objectContaining({ uuid: 'o-status', value: RECOVERED }));
    expect(obs).toContainEqual({ uuid: 'o-mortuary', voided: true });
    expect(obs.find((o) => o.uuid === 'o-complications')).toBeUndefined();
    expect(payload.diagnoses).toEqual([{ uuid: 'd-drop', voided: true }]);
  });

  it('ignores a ward the system could not map', () => {
    const { payload } = buildDischargeEncounterPayload(filled({ admitToWard: '' }), ctx(), config);
    expect((payload.obs as Array<{ concept: string }>).some((o) => o.concept === f.admitToWard.conceptUuid)).toBe(
      false,
    );
  });
});

describe('follow-up forms', () => {
  it('opens death reporting only for Deceased', () => {
    expect(followUpFormsForValues(filled(), config.followUpForms)).toEqual([]);
    expect(followUpFormsForValues(filled({ dischargeStatus: DECEASED_CONCEPT }), config.followUpForms)).toHaveLength(1);
  });
});
