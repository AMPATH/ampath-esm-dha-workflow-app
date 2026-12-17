jest.mock('@openmrs/esm-framework', () => ({
  Type: new Proxy({}, { get: (_target, key) => String(key) }),
  validator: (fn: unknown, message: string) => ({ fn, message }),
  validators: { isUrl: {} },
}));

import dayjs from 'dayjs';
import { configSchema } from '../../config-schema';
import { DECEASED_CONCEPT, DISCHARGE_SUMMARY_DEFAULTS as S } from '../config/adt-config.defaults';
import {
  buildDischargeSummaryModel,
  parseDoctorLabel,
  selectSummaryEncounter,
  type SummaryConfig,
  type SummaryEncounter,
  type SummarySources,
  type SummaryVisit,
} from './discharge-summary.model';

function defaultsOf(schema: Record<string, any>): any {
  if ('_default' in schema) return schema._default;
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key, value]) => !key.startsWith('_') && value && typeof value === 'object')
      .map(([key, value]) => [key, defaultsOf(value)]),
  );
}

const config = defaultsOf(configSchema) as SummaryConfig;
const f = config.wardDischarge.fields;
const types = config.adt.encounterTypes;
const c = config.concepts;
const obs = (uuid: string, conceptUuid: string, value: unknown, extra: Record<string, unknown> = {}) => ({
  uuid,
  concept: { uuid: conceptUuid, display: (extra.display as string) ?? '' },
  value,
  ...extra,
});

const encounter: SummaryEncounter = {
  uuid: 'summary',
  encounterDatetime: '2026-12-16T12:00:00.000+0300',
  auditInfo: { dateCreated: '2026-12-16T14:00:00.000+0300' },
  visit: { uuid: 'visit-1' },
  location: { display: 'Hospital' },
  encounterProviders: [{ provider: { display: 'Provider X' } }],
  diagnoses: [
    {
      rank: 1,
      diagnosis: {
        coded: {
          uuid: 'dx-1',
          display: 'Pneumonia',
          mappings: [
            { conceptReferenceTerm: { code: 'CA40.Z', conceptSource: { uuid: S.diagnosisCodeSourceUuids[0] } } },
            { conceptReferenceTerm: { code: '486', conceptSource: { uuid: 'other-source' } } },
          ],
        },
      },
    },
    { rank: 2, diagnosis: { coded: { uuid: 'dx-2', display: 'Hypertension' } } },
    { rank: 1, voided: true, diagnosis: { coded: { uuid: 'dx-3', display: 'Removed' } } },
  ],
  obs: [
    obs('o1', f.dateAdmission.conceptUuid, '2026-12-10T00:00:00.000+0300'),
    obs('o2', f.dischargeDate.conceptUuid, '2026-12-16T00:00:00.000+0300'),
    obs('o3', f.lengthOfStay.conceptUuid, 6),
    obs('o4', f.dischargeStatus.conceptUuid, { uuid: DECEASED_CONCEPT, display: 'DECEASED' }),
    obs('o5', f.complications.conceptUuid, 'Septic shock'),
    obs('o6', f.doctor.conceptUuid, 25900815),
    obs('o7', 'legacy-concept', 'Old free text', { display: 'FREETEXT GENERAL' }),
    obs('o8', f.examinationFindings.conceptUuid, 'voided answer', { voided: true }),
    obs('o9', f.courseOfManagement.conceptUuid, 'IV antibiotics'),
  ],
};

const drug = (uuid: string, name: string, dateActivated: string, extra = {}) => ({
  uuid,
  type: 'drugorder',
  dateActivated,
  drug: { uuid: name, display: name },
  dose: 500,
  doseUnits: { uuid: 'mg', display: 'mg' },
  route: { uuid: 'po', display: 'Oral' },
  frequency: { uuid: 'tds', display: 'Thrice daily' },
  duration: 5,
  durationUnits: { uuid: 'd', display: 'Days' },
  quantity: 15,
  quantityUnits: { uuid: 't', display: 'Tablet' },
  ...extra,
});

const visit: SummaryVisit = {
  uuid: 'visit-1',
  startDatetime: '2026-12-10T08:00:00.000+0300',
  visitType: { uuid: 'vt', display: 'Inpatient' },
  encounters: [
    {
      uuid: 'triage',
      encounterDatetime: '2026-12-10T08:30:00.000+0300',
      encounterType: { uuid: 'triage-type' },
      diagnoses: [{ rank: 1, diagnosis: { coded: { uuid: 'dx-a', display: 'Fever for investigation' } } }],
      obs: [
        obs('v0', c.pulseUuid, 130, { obsDatetime: '2026-12-10T08:30:00.000+0300' }),
        obs('v1', c.systolicBloodPressureUuid, 90, { obsDatetime: '2026-12-10T10:00:00.000+0300' }),
        obs('v2', c.diastolicBloodPressureUuid, 60, { obsDatetime: '2026-12-10T10:00:00.000+0300' }),
        obs('v3', c.pulseUuid, 110, { obsDatetime: '2026-12-10T10:00:00.000+0300' }),
        obs('v4', c.pulseUuid, 80, { obsDatetime: '2026-12-12T10:00:00.000+0300' }),
        obs('r1', 'hb', 9.8, { order: { uuid: 'lab-1' } }),
      ],
      orders: [
        {
          uuid: 'lab-1',
          type: 'testorder',
          dateActivated: '2026-12-10T09:00:00.000+0300',
          concept: { uuid: 'hb', display: 'Haemoglobin' },
        },
        {
          uuid: 'lab-2',
          type: 'testorder',
          dateActivated: '2026-12-15T09:00:00.000+0300',
          concept: { uuid: 'bc', display: 'Blood culture' },
        },
        drug('d1', 'Ceftriaxone', '2026-12-10T09:30:00.000+0300'),
        drug('d1-stop', 'Ceftriaxone', '2026-12-14T09:30:00.000+0300', { action: 'DISCONTINUE' }),
        {
          uuid: 'sha',
          type: 'order',
          dateActivated: '2026-10-28T09:00:00.000+0300',
          concept: { uuid: 'sha-consult', display: 'SHA CONSULTATION' },
        },
        {
          uuid: 'proc',
          type: 'procedureorder',
          dateActivated: '2026-12-11T09:00:00.000+0300',
          concept: { uuid: 'chest-drain', display: 'Chest drain insertion' },
          orderReasonNonCoded: 'Pleural effusion',
        },
      ],
    },
    {
      uuid: 'admit',
      encounterDatetime: '2026-12-10T09:15:00.000+0300',
      encounterType: { uuid: types.bedAssignment },
      location: { display: 'Ward 3' },
    },
    {
      uuid: 'discharge-adt',
      encounterDatetime: '2026-12-16T15:00:00.000+0300',
      encounterType: { uuid: types.discharge },
      orders: [drug('d2', 'Amoxicillin', '2026-12-16T14:05:00.000+0300')],
    },
    { uuid: 'summary', encounterDatetime: encounter.encounterDatetime, encounterType: { uuid: 'x' } },
  ],
};

const sources: SummarySources = {
  encounter,
  visit,
  patient: {
    identifiers: [
      { identifier: 'OLD-SHA', voided: true, identifierType: { uuid: S.shaIdentifierTypeUuid } },
      { identifier: 'SHA-123', identifierType: { uuid: S.shaIdentifierTypeUuid } },
      { identifier: 'BC-9', identifierType: { uuid: S.idIdentifierTypeUuids[1] } },
      { identifier: '1234567-8', identifierType: { uuid: S.inpatientNumberIdentifierTypeUuid } },
    ],
    person: {
      display: 'Jane Doe',
      gender: 'F',
      birthdate: '1990-05-01T00:00:00.000+0300',
      preferredAddress: { cityVillage: 'Eldoret', countyDistrict: 'Uasin Gishu', stateProvince: 'Uasin Gishu' },
      attributes: [
        { value: '0700000000', attributeType: { uuid: S.phoneAttributeTypeUuid } },
        { value: 'John Doe', attributeType: { uuid: S.nextOfKinNameAttributeTypeUuid } },
        { value: 'Spouse', attributeType: { uuid: S.nextOfKinRelationshipAttributeTypeUuid } },
      ],
    },
  },
  allergies: [
    {
      allergen: { codedAllergen: { uuid: 'pen', display: 'Penicillin' } },
      severity: { uuid: 's', display: 'Severe' },
      reactions: [{ reaction: { uuid: 'r', display: 'Rash' } }],
    },
  ],
  doctorLabels: new Map([['25900815', 'Mike Kibor - (CLINICAL OFFICER) (PUID-100669) (Licensed)']]),
  facility: { name: 'Uasin Gishu District Hospital', code: 'FID-1' },
};

describe('buildDischargeSummaryModel', () => {
  const m = buildDischargeSummaryModel(sources, config);

  it('fills the biodata from identifiers and attributes, skipping voided ones', () => {
    expect(m.biodata).toMatchObject({
      fullName: 'Jane Doe',
      sex: 'Female',
      idNumber: 'BC-9',
      shaNumber: 'SHA-123',
      inpatientNumber: '1234567-8',
      phone: '0700000000',
      nextOfKin: 'John Doe (Spouse)',
      residence: 'Eldoret, Uasin Gishu',
      allergies: ['Penicillin (Rash, Severe)'],
    });
    expect(m.facility).toEqual({ name: 'Uasin Gishu District Hospital', code: 'FID-1', ward: 'Ward 3' });
  });

  it('takes admission and discharge times from the ADT encounters', () => {
    expect(m.stay).toMatchObject({
      admittedAt: dayjs('2026-12-10T09:15:00.000+0300').format('DD MMM YYYY, HH:mm'),
      dischargedAt: dayjs('2026-12-16T15:00:00.000+0300').format('DD MMM YYYY, HH:mm'),
      lengthOfStay: '6 days',
      admissionType: 'Inpatient',
      attendingClinician: 'Mike Kibor (Clinical Officer)',
    });
  });

  it('separates admission, final and coded diagnoses', () => {
    expect(m.diagnosis).toMatchObject({
      admission: ['Fever for investigation'],
      primary: ['Pneumonia'],
      secondary: ['Hypertension'],
      codes: ['CA40.Z Pneumonia'],
      complications: 'Septic shock',
    });
  });

  it('uses the first vitals from admission on', () => {
    expect(m.examination.vitals).toMatchObject({ bp: '90/60 mmHg', pulse: '110 bpm', temperature: '' });
  });

  it('prefers the case summary vitals and fills gaps from the visit', () => {
    const withCase = buildDischargeSummaryModel(
      { ...sources, caseSummaryVitals: { temperature: '36.5 °C', bloodPressure: '140/95 mmHg', pulse: '--' } },
      config,
    );
    expect(withCase.examination.vitals).toMatchObject({
      bp: '140/95 mmHg',
      temperature: '36.5 °C',
      pulse: '110 bpm',
    });
  });

  it('lists investigations with results, and pending ones under pending results', () => {
    expect(m.investigations).toEqual([
      { date: '10 Dec 2026', test: 'Haemoglobin', result: '9.8' },
      { date: '15 Dec 2026', test: 'Blood culture', result: 'Pending' },
    ]);
    expect(m.condition.pending).toBe('Results awaited: Blood culture');
    expect(m.condition.outcome).toBe('Deceased');
  });

  it('breaks a panel result (e.g. CBC) into parameters in clinical order', () => {
    const triage = sources.visit!.encounters[0];
    const cbcVisit = {
      ...sources.visit!,
      encounters: [
        {
          ...triage,
          obs: [
            ...(triage.obs ?? []),
            obs('cbc', 'cbc-panel', null, {
              order: { uuid: 'cbc-order' },
              groupMembers: [
                obs('p', 'plt', 14, { display: 'PLATELETS' }),
                obs('h', 'hb', 10, { display: 'HEMOGLOBIN' }),
                obs('w', 'wbc', 17, { display: 'SERUM WHITE BLOOD CELLS COUNT' }),
              ],
            }),
          ],
          orders: [
            ...(triage.orders ?? []),
            {
              uuid: 'cbc-order',
              type: 'testorder',
              dateActivated: '2026-12-11T09:00:00.000+0300',
              concept: { uuid: 'cbc-panel', display: 'Complete blood count' },
            },
          ],
        },
        ...sources.visit!.encounters.slice(1),
      ],
    };
    const model = buildDischargeSummaryModel({ ...sources, visit: cbcVisit }, config);
    const cbc = model.investigations.find((i) => i.test === 'Complete blood count');
    expect(cbc?.components).toEqual([
      { name: 'WBC', value: '17' },
      { name: 'Hb', value: '10' },
      { name: 'Platelets', value: '14' },
    ]);
    expect(model.investigations.find((i) => i.test === 'Haemoglobin')?.components).toBeUndefined();
  });

  it('splits inpatient from discharge medications at the time the summary was saved', () => {
    expect(m.medicationsAdministered.map((r) => r.drug)).toEqual(['Ceftriaxone']);
    expect(m.dischargeMedications).toEqual([
      {
        drug: 'Amoxicillin',
        dose: '500 mg',
        route: 'Oral',
        frequency: 'Thrice daily',
        duration: '5 Days',
        quantity: '15 Tablet',
      },
    ]);
  });

  it('keeps answers from older form versions and drops voided ones', () => {
    expect(m.otherAnswers).toEqual([{ label: 'FREETEXT GENERAL', value: 'Old free text' }]);
    expect(m.examination.findings).toBe('');
    expect(m.courseOfManagement).toBe('IV antibiotics');
  });

  it('falls back to the saved dates, national ID and empty sections without a visit', () => {
    const bare = buildDischargeSummaryModel(
      { ...sources, visit: null, patient: null, allergies: null, doctorLabels: new Map(), facility: {} },
      config,
    );
    expect(bare.stay.admittedAt).toBe('10 Dec 2026');
    expect(bare.stay.dischargedAt).toBe('16 Dec 2026');
    expect(bare.stay.attendingClinician).toBe('National ID 25900815');
    expect(bare.facility.name).toBe('Hospital');
    expect(bare.biodata.allergies).toBeNull();
    expect(bare.investigations).toEqual([]);
    expect(bare.diagnosis.admission).toEqual([]);
  });

  it('signs off with the clinician, designation and PUID from the licensed-provider label', () => {
    expect(m.authentication).toMatchObject({
      clinician: 'Mike Kibor',
      designation: 'Clinical Officer',
      registrationNumber: 'PUID-100669',
    });
  });

  it('builds the letterhead from the facility registry and config', () => {
    expect(m.letterhead).toMatchObject({
      facilityName: 'Uasin Gishu District Hospital',
      contactLines: ['FID: FID-1'],
      headerLines: [],
    });
  });
});

describe('procedures', () => {
  it('lists procedure orders and leaves out billing orders such as SHA CONSULTATION', () => {
    const model = buildDischargeSummaryModel(sources, config);
    expect(model.procedures.map((p) => p.procedure)).toEqual(['Chest drain insertion']);
    expect(model.procedures[0].indication).toBe('Pleural effusion');
  });

  it('adds configured procedure order types', () => {
    const withType = {
      ...config,
      wardDischarge: {
        ...config.wardDischarge,
        summary: { ...config.wardDischarge.summary, procedureOrderTypeUuids: ['theatre-type'] },
      },
    };
    const theatre = {
      uuid: 'theatre',
      type: 'order',
      orderType: { uuid: 'theatre-type' },
      dateActivated: '2026-12-12T09:00:00.000+0300',
      concept: { uuid: 'lap', display: 'Laparotomy' },
    };
    const visitWithTheatre = {
      ...visit,
      encounters: [
        ...visit.encounters,
        { uuid: 'th', encounterDatetime: '2026-12-12T09:00:00.000+0300', orders: [theatre] },
      ],
    };
    const model = buildDischargeSummaryModel({ ...sources, visit: visitWithTheatre }, withType);
    expect(model.procedures.map((p) => p.procedure)).toEqual(['Chest drain insertion', 'Laparotomy']);
  });
});

describe('parseDoctorLabel', () => {
  const parse = (label: string) =>
    parseDoctorLabel(label, S.doctorDesignationPattern, S.doctorRegistrationNumberPattern);

  it('reads name, designation and PUID', () => {
    expect(parse('Jane Achieng - (MEDICAL OFFICER) (PUID-2001) (Licensed)')).toEqual({
      name: 'Jane Achieng',
      designation: 'Medical Officer',
      registrationNumber: 'PUID-2001',
    });
  });

  it('copes with labels missing parts and with a bad pattern', () => {
    expect(parse('Provider X')).toEqual({ name: 'Provider X', designation: '', registrationNumber: '' });
    expect(parseDoctorLabel('A - (NURSE) (PUID-1)', '(', S.doctorRegistrationNumberPattern)).toEqual({
      name: 'A',
      designation: '',
      registrationNumber: 'PUID-1',
    });
  });
});

describe('selectSummaryEncounter', () => {
  const summary = (uuid: string, savedAt: string, start: string, stop: string | null, voided = false) =>
    ({
      uuid,
      encounterDatetime: savedAt,
      voided,
      visit: { uuid: `v-${uuid}`, startDatetime: start, stopDatetime: stop },
    }) as SummaryEncounter;
  const march = summary(
    'march',
    '2026-03-12T10:00:00.000+0300',
    '2026-03-05T08:00:00.000+0300',
    '2026-03-12T16:00:00.000+0300',
  );
  const april = summary(
    'april',
    '2026-04-20T10:00:00.000+0300',
    '2026-04-15T08:00:00.000+0300',
    '2026-04-20T16:00:00.000+0300',
  );
  const current = summary('current', '2026-12-16T10:00:00.000+0300', '2026-12-10T08:00:00.000+0300', null);
  const all = [march, april, current];
  const now = '2026-12-16T12:00:00.000+0300';

  it('picks the stay covering the claim date, not the latest summary', () => {
    expect(selectSummaryEncounter(all, { visitDate: '2026-03-05' }, now)?.uuid).toBe('march');
    expect(selectSummaryEncounter(all, { visitDate: '2026-03-12' }, now)?.uuid).toBe('march');
    expect(selectSummaryEncounter(all, { visitDate: '2026-04-17' }, now)?.uuid).toBe('april');
  });

  it('treats an open visit as running until now', () => {
    expect(selectSummaryEncounter(all, { visitDate: '2026-12-14' }, now)?.uuid).toBe('current');
  });

  it('returns nothing rather than another stay when no stay covers the date', () => {
    expect(selectSummaryEncounter(all, { visitDate: '2026-03-20' }, now)).toBeNull();
    expect(selectSummaryEncounter([{ ...march, voided: true }], { visitDate: '2026-03-06' }, now)).toBeNull();
  });

  it('without a date: latest, or latest at or before a discharge time', () => {
    expect(selectSummaryEncounter(all, {}, now)?.uuid).toBe('current');
    expect(selectSummaryEncounter(all, { before: '2026-04-20T10:00:30.000+0300' }, now)?.uuid).toBe('april');
  });
});
