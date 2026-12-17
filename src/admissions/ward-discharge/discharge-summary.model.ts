import dayjs from 'dayjs';
import { type LabComponent, orderLabComponents } from './lab-panel';
import { type CaseSummaryVitals } from '../../case-summary/types/case-summary.types';
import { type AdtConfig, type ConfigObject, type WardDischargeConfig } from '../../config-schema';
import { DISCHARGE_FIELD_KEYS, type DischargeFieldKey } from '../config/adt-config.defaults';
import { dateOnly, DISCHARGE_FIELD_KINDS } from './discharge-form.logic';

/*
 * The discharge summary follows the facility's "Comprehensive Patient Discharge Summary" template
 * (14 sections). It also covers the core content discharge-summary standards expect (HL7 C-CDA
 * Discharge Summary, the UK PRSB eDischarge standard, the Joint Commission discharge
 * documentation requirements): allergies / adverse reactions, coded diagnoses, procedures,
 * condition and disposition at discharge, discharge medications, results still pending,
 * follow-up and an authenticating clinician.
 *
 * Everything here is pure: the resource loads the sources, this lays them out.
 */

// ---- sources (REST shapes) ----

interface Coded {
  uuid: string;
  display?: string;
}

export interface SummaryDiagnosis {
  rank: number;
  voided?: boolean;
  diagnosis?: {
    coded?: Coded & {
      mappings?: Array<{
        conceptReferenceTerm?: { code?: string; conceptSource?: { uuid: string; display?: string } };
      }>;
    };
    nonCoded?: string;
  };
}

export interface SummaryObs {
  uuid: string;
  voided?: boolean;
  display?: string;
  obsDatetime?: string;
  concept?: Coded;
  value?: unknown;
  order?: { uuid: string } | null;
  groupMembers?: Array<SummaryObs> | null;
}

export interface SummaryOrder {
  uuid: string;
  type?: string;
  orderType?: { uuid: string; display?: string } | null;
  voided?: boolean;
  action?: string;
  orderNumber?: string;
  dateActivated?: string;
  dateStopped?: string | null;
  display?: string;
  concept?: Coded;
  drug?: Coded | null;
  dose?: number | null;
  doseUnits?: Coded | null;
  route?: Coded | null;
  frequency?: Coded | null;
  duration?: number | null;
  durationUnits?: Coded | null;
  quantity?: number | null;
  quantityUnits?: Coded | null;
  dosingInstructions?: string | null;
  orderReason?: Coded | null;
  orderReasonNonCoded?: string | null;
}

/** The saved discharge summary encounter. */
export interface SummaryEncounter {
  uuid: string;
  encounterDatetime: string;
  voided?: boolean;
  auditInfo?: { dateCreated?: string };
  visit?: { uuid: string; startDatetime?: string; stopDatetime?: string | null } | null;
  location?: { display?: string };
  encounterProviders?: Array<{ provider?: { display?: string } }>;
  diagnoses?: Array<SummaryDiagnosis>;
  obs?: Array<SummaryObs>;
}

export interface SummaryVisitEncounter {
  uuid: string;
  voided?: boolean;
  encounterDatetime: string;
  encounterType?: Coded;
  location?: { display?: string } | null;
  diagnoses?: Array<SummaryDiagnosis>;
  obs?: Array<SummaryObs>;
  orders?: Array<SummaryOrder>;
}

export interface SummaryVisit {
  uuid: string;
  startDatetime?: string;
  stopDatetime?: string | null;
  visitType?: Coded;
  encounters?: Array<SummaryVisitEncounter>;
}

export interface SummaryPatient {
  identifiers?: Array<{ identifier: string; voided?: boolean; identifierType?: Coded }>;
  person?: {
    display?: string;
    gender?: string;
    birthdate?: string;
    birthdateEstimated?: boolean;
    preferredName?: { display?: string };
    preferredAddress?: Record<string, string | null> | null;
    attributes?: Array<{ value: unknown; voided?: boolean; attributeType?: Coded }>;
  };
}

export interface SummaryAllergy {
  allergen?: { codedAllergen?: Coded; nonCodedAllergen?: string };
  severity?: Coded | null;
  reactions?: Array<{ reaction?: Coded; reactionNonCoded?: string }>;
}

export interface SummarySources {
  encounter: SummaryEncounter;
  visit: SummaryVisit | null;
  patient: SummaryPatient | null;
  /** null when the allergy list could not be loaded. */
  allergies: Array<SummaryAllergy> | null;
  /** Licensed doctors' labels, by national ID. */
  doctorLabels: Map<string, string>;
  facility: { name?: string; code?: string; kephLevel?: string };
  /** The visit's vitals as the case summary (hie-saf) reports them; null when it could not be loaded. */
  caseSummaryVitals?: CaseSummaryVitals | null;
}

export type SummaryConfig = Pick<ConfigObject, 'concepts' | 'logo'> & {
  adt: AdtConfig;
  wardDischarge: WardDischargeConfig;
};

// ---- the summary ----

export interface MedicationRow {
  drug: string;
  dose: string;
  route: string;
  frequency: string;
  duration: string;
  quantity: string;
}

export interface DischargeSummaryModel {
  encounterUuid: string;
  /** Encounter datetime as saved (ISO). */
  recordedAtIso: string;
  title: string;
  footerText: string;
  facility: { name: string; code: string; ward: string };
  letterhead: {
    logoSrc: string;
    rightLogoSrc: string;
    headerLines: Array<string>;
    facilityName: string;
    /** e.g. "KEPH Level 4 | FID-27-104223-1" plus the configured address / phone lines. */
    contactLines: Array<string>;
  };
  biodata: {
    fullName: string;
    dateOfBirth: string;
    age: string;
    sex: string;
    idNumber: string;
    shaNumber: string;
    inpatientNumber: string;
    phone: string;
    nextOfKin: string;
    residence: string;
    /** null = the allergy list could not be loaded. */
    allergies: Array<string> | null;
  };
  stay: {
    admittedAt: string;
    dischargedAt: string;
    lengthOfStay: string;
    admissionType: string;
    attendingClinician: string;
    preauthReference: string;
  };
  diagnosis: {
    admission: Array<string>;
    primary: Array<string>;
    secondary: Array<string>;
    codesLabel: string;
    codes: Array<string>;
    complications: string;
  };
  history: string;
  examination: {
    vitals: { bp: string; pulse: string; respiratoryRate: string; temperature: string; spo2: string; weight: string };
    findings: string;
  };
  /** `components` is set for a panel (e.g. CBC): one row per parameter, laid out as a table. */
  investigations: Array<{ date: string; test: string; result: string; components?: Array<LabComponent> }>;
  investigationsSummary: string;
  courseOfManagement: string;
  procedures: Array<{ date: string; procedure: string; indication: string; outcome: string }>;
  medicationsAdministered: Array<MedicationRow>;
  dischargeMedications: Array<MedicationRow>;
  condition: { text: string; outcome: string; pending: string };
  instructions: string;
  followUp: { tcaDate: string; clinic: string; purpose: string };
  authentication: { clinician: string; designation: string; registrationNumber: string; dateTime: string };
  /** Answers saved by older versions of the form that no section shows. */
  otherAnswers: Array<{ label: string; value: string }>;
}

const DATE = 'DD MMM YYYY';
const DATE_TIME = 'DD MMM YYYY, HH:mm';
const MEDICATION_ORDER = 'drugorder';
const TEST_ORDER = 'testorder';
export const PENDING_RESULT = 'Pending';

const fmt = (iso: string | undefined | null, format = DATE) => (iso ? dayjs(iso).format(format) : '');
const join = (parts: Array<string | undefined | null | false>, sep = ' ') => parts.filter(Boolean).join(sep);
const notVoided = <T extends { voided?: boolean }>(items: Array<T> | undefined | null) =>
  (items ?? []).filter((i) => !i.voided);
const num = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

function codedDisplay(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return (value as Coded).display ?? '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return fmt(value, DATE_TIME);
  return String(value);
}

function obsValue(obs: SummaryObs): string {
  const members = notVoided(obs.groupMembers);
  if (members.length) {
    return members.map((m) => join([m.concept?.display, codedDisplay(m.value)], ': ')).join('; ');
  }
  return codedDisplay(obs.value);
}

function diagnosisName(d: SummaryDiagnosis) {
  return d.diagnosis?.coded?.display ?? d.diagnosis?.nonCoded ?? '';
}

function ageAt(birthdate: string | undefined, at: string) {
  if (!birthdate) return '';
  const years = dayjs(at).diff(dayjs(birthdate), 'year');
  if (years >= 1) return `${years} yrs`;
  const months = dayjs(at).diff(dayjs(birthdate), 'month');
  return months >= 1 ? `${months} months` : `${dayjs(at).diff(dayjs(birthdate), 'day')} days`;
}

function attribute(patient: SummaryPatient | null, typeUuid: string) {
  const match = notVoided(patient?.person?.attributes).find((a) => a.attributeType?.uuid === typeUuid);
  return match ? codedDisplay(match.value) : '';
}

function identifier(patient: SummaryPatient | null, typeUuids: Array<string>) {
  const ids = notVoided(patient?.identifiers);
  for (const typeUuid of typeUuids) {
    const match = ids.find((i) => i.identifierType?.uuid === typeUuid);
    if (match) return match.identifier;
  }
  return '';
}

const ADDRESS_PARTS = [
  'address1',
  'address2',
  'cityVillage',
  'address4',
  'address5',
  'address6',
  'countyDistrict',
  'stateProvince',
];

function residence(address: Record<string, string | null> | null | undefined) {
  if (!address) return '';
  const parts = ADDRESS_PARTS.map((k) => address[k]?.trim()).filter(Boolean);
  return [...new Set(parts)].join(', ') || (address.display ?? '');
}

function allergyText(a: SummaryAllergy) {
  const reactions = (a.reactions ?? []).map((r) => r.reaction?.display ?? r.reactionNonCoded).filter(Boolean);
  const detail = join([reactions.join(', '), a.severity?.display], ', ');
  return join([a.allergen?.codedAllergen?.display ?? a.allergen?.nonCodedAllergen, detail && `(${detail})`]);
}

function medicationRow(order: SummaryOrder): MedicationRow {
  return {
    drug: order.drug?.display ?? order.concept?.display ?? order.display ?? '',
    dose: join([num(order.dose), order.doseUnits?.display]) || (order.dosingInstructions ?? ''),
    route: order.route?.display ?? '',
    frequency: order.frequency?.display ?? '',
    duration: join([num(order.duration), order.durationUnits?.display]),
    quantity: join([num(order.quantity), order.quantityUnits?.display]),
  };
}

function daysText(days: number) {
  return Number.isNaN(days) ? '' : `${days} day${days === 1 ? '' : 's'}`;
}

/**
 * Picks one discharge summary encounter from the patient's list.
 * - `visitDate`: the summary of the stay that covers that day (e.g. a claim's visit date): the
 *   visit started on or before it and had not ended before it. No match gives null, never
 *   another stay's summary.
 * - `before`: the latest summary saved at or before that time (e.g. the final discharge).
 * - neither: the latest summary.
 */
export function selectSummaryEncounter(
  encounters: Array<SummaryEncounter>,
  { before, visitDate }: { before?: string; visitDate?: string } = {},
  now: string = new Date().toISOString(),
): SummaryEncounter | null {
  const latestFirst = encounters
    .filter((e) => !e.voided)
    .sort((a, b) => b.encounterDatetime.localeCompare(a.encounterDatetime));

  if (visitDate) {
    const day = dayjs(dateOnly(visitDate));
    const covering = latestFirst.filter((e) => {
      const start = e.visit?.startDatetime;
      if (!start) return false;
      const end = e.visit?.stopDatetime ?? now;
      return !dayjs(start).startOf('day').isAfter(day) && !dayjs(end).startOf('day').isBefore(day);
    });
    // Overlapping visits: the one that started last before the date is the stay in question.
    return (
      covering.sort((a, b) => (b.visit?.startDatetime ?? '').localeCompare(a.visit?.startDatetime ?? ''))[0] ?? null
    );
  }

  // A minute of slack: the summary and the final discharge can share a timestamp.
  const cutoff = before ? dayjs(before).add(1, 'minute') : null;
  return latestFirst.find((e) => !cutoff || !dayjs(e.encounterDatetime).isAfter(cutoff)) ?? null;
}

/** Splits a licensed-provider label into name, designation and registration number (PUID). */
export function parseDoctorLabel(
  label: string,
  designationPattern: string,
  registrationPattern: string,
): { name: string; designation: string; registrationNumber: string } {
  const capture = (pattern: string) => {
    try {
      return (pattern && new RegExp(pattern).exec(label)?.[1]?.trim()) || '';
    } catch {
      return '';
    }
  };
  const designation = capture(designationPattern);
  const registrationNumber = capture(registrationPattern);
  // The name is everything before the first " - (" (or " (" when there is no dash).
  const name = label.split(/\s+-\s+\(|\s+\(/)[0].trim();
  const titleCase = designation.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
  return { name, designation: titleCase, registrationNumber };
}

const byDatetime = (a: { encounterDatetime: string }, b: { encounterDatetime: string }) =>
  a.encounterDatetime.localeCompare(b.encounterDatetime);

/**
 * Lays the saved discharge answers and the rest of the stay (vitals, orders, results, diagnoses,
 * demographics) out in the template's sections. Missing data stays empty: the document shows a
 * blank box (to fill in by hand) or "None recorded", never a guess.
 */
export function buildDischargeSummaryModel(sources: SummarySources, config: SummaryConfig): DischargeSummaryModel {
  const { encounter, visit, patient, allergies, doctorLabels, facility, caseSummaryVitals } = sources;
  const { wardDischarge, adt, concepts } = config;
  const { fields, summary } = wardDischarge;

  // Discharge form answers, one per configured field; the rest become "other answers".
  const formObs = notVoided(encounter.obs).filter((o) => o.concept?.uuid);
  const used = new Set<string>();
  const raw: Partial<Record<DischargeFieldKey, unknown>> = {};
  DISCHARGE_FIELD_KEYS.forEach((key) => {
    const conceptUuid = fields[key]?.conceptUuid;
    if (!conceptUuid) return;
    const match = formObs.find((o) => o.concept.uuid === conceptUuid && !used.has(o.uuid));
    if (!match) return;
    used.add(match.uuid);
    raw[key] = match.value;
  });
  const answer = (key: DischargeFieldKey): string => {
    const value = raw[key];
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'object') {
      const coded = value as Coded;
      return fields[key].answers.find((a) => a.conceptUuid === coded.uuid)?.label ?? coded.display ?? '';
    }
    if (DISCHARGE_FIELD_KINDS[key] === 'date') return dayjs(dateOnly(value)).format(DATE);
    if (DISCHARGE_FIELD_KINDS[key] === 'doctor') {
      const id = String(Number(value));
      return doctorLabels.get(id) ?? `National ID ${id}`;
    }
    return String(value);
  };

  // The stay, from the visit's ADT encounters.
  const visitEncounters = notVoided(visit?.encounters).sort(byDatetime);
  const ofType = (uuid: string) => visitEncounters.filter((e) => e.encounterType?.uuid === uuid);
  const admissionEncounter = ofType(adt.encounterTypes.admit)[0] ?? ofType(adt.encounterTypes.bedAssignment)[0];
  const wardEncounter = [...ofType(adt.encounterTypes.admit), ...ofType(adt.encounterTypes.bedAssignment)]
    .sort(byDatetime)
    .pop();
  const finalDischarge = ofType(adt.encounterTypes.discharge).pop();

  const savedStay = raw.lengthOfStay;
  let lengthOfStay = '';
  if (savedStay !== undefined && savedStay !== null && savedStay !== '') {
    lengthOfStay = daysText(Number(savedStay));
  } else if (admissionEncounter && finalDischarge) {
    lengthOfStay = daysText(
      dayjs(finalDischarge.encounterDatetime)
        .startOf('day')
        .diff(dayjs(admissionEncounter.encounterDatetime).startOf('day'), 'day'),
    );
  }

  // Diagnoses: final ones from the summary; the admission diagnosis is the first recorded in the visit.
  const summaryDx = notVoided(encounter.diagnoses);
  const primaryDx = summaryDx.filter((d) => d.rank === wardDischarge.diagnoses.primaryRank);
  const secondaryDx = summaryDx.filter((d) => d.rank !== wardDischarge.diagnoses.primaryRank);
  const earlierDx =
    visitEncounters
      .filter((e) => e.uuid !== encounter.uuid)
      .map((e) => notVoided(e.diagnoses))
      .find((list) => list.length) ?? [];
  const codeSources = new Set(summary.diagnosisCodeSourceUuids);
  const codes = [...primaryDx, ...secondaryDx].flatMap((d) =>
    (d.diagnosis?.coded?.mappings ?? [])
      .map((m) => m.conceptReferenceTerm)
      .filter((term) => term?.code && codeSources.has(term.conceptSource?.uuid))
      .map((term) => `${term.code} ${diagnosisName(d)}`),
  );

  // Every other obs in the visit, oldest first, for vitals and results.
  const visitObs = visitEncounters
    .filter((e) => e.uuid !== encounter.uuid)
    .flatMap((e) => notVoided(e.obs).map((o) => ({ ...o, at: o.obsDatetime ?? e.encounterDatetime })))
    .sort((a, b) => a.at.localeCompare(b.at));

  // Vitals on admission: the first reading of each sign from admission (or the visit start) on.
  const from = admissionEncounter?.encounterDatetime ?? visit?.startDatetime ?? '';
  const firstReading = (conceptUuid: string) => {
    const readings = visitObs.filter(
      (o) => o.concept?.uuid === conceptUuid && o.value !== null && o.value !== undefined,
    );
    const atOrAfter = readings.find((o) => !from || !dayjs(o.at).isBefore(dayjs(from)));
    return (atOrAfter ?? readings[0])?.value;
  };
  const reading = (conceptUuid: string, unit: string) => {
    const value = firstReading(conceptUuid);
    return value === undefined ? '' : `${codedDisplay(value)}${unit}`;
  };
  const caseVital = (key: keyof CaseSummaryVitals): string => {
    const value = caseSummaryVitals?.[key]?.trim();
    return value && value !== '--' ? value : '';
  };
  const systolic = firstReading(concepts.systolicBloodPressureUuid);
  const diastolic = firstReading(concepts.diastolicBloodPressureUuid);

  // Orders across the stay. A drug order placed once the summary was being saved is a discharge medication.
  const orders = visitEncounters
    .flatMap((e) => notVoided(e.orders))
    .filter((o) => o.action !== 'DISCONTINUE')
    .sort((a, b) => (a.dateActivated ?? '').localeCompare(b.dateActivated ?? ''));
  const dischargeFrom = dayjs(encounter.auditInfo?.dateCreated ?? encounter.encounterDatetime).subtract(
    summary.dischargeMedicationWindowMinutes,
    'minute',
  );
  const isDischargeMedication = (o: SummaryOrder) =>
    !!o.dateActivated && !dayjs(o.dateActivated).isBefore(dischargeFrom);
  const drugOrders = orders.filter((o) => o.type === MEDICATION_ORDER);

  const resultsByOrder = new Map<string, Array<SummaryObs>>();
  visitObs.forEach((o) => {
    if (o.order?.uuid) resultsByOrder.set(o.order.uuid, [...(resultsByOrder.get(o.order.uuid) ?? []), o]);
  });
  const resultOf = (o: SummaryOrder) => (resultsByOrder.get(o.uuid) ?? []).map(obsValue).filter(Boolean).join('; ');
  // A panel's parameters, whether recorded as one obs group or as separate obs on the same order
  const componentsOf = (o: SummaryOrder) => {
    const parts = (resultsByOrder.get(o.uuid) ?? []).flatMap((r) => {
      const members = notVoided(r.groupMembers);
      return members.length ? members : [r];
    });
    const rows = parts
      .map((m) => ({ display: m.concept?.display ?? '', value: codedDisplay(m.value) }))
      .filter((m) => m.display && m.value);
    return rows.length > 1 ? orderLabComponents(rows) : undefined;
  };
  const investigations = orders
    .filter((o) => o.type === TEST_ORDER)
    .map((o) => ({
      date: fmt(o.dateActivated),
      test: o.concept?.display ?? o.display ?? '',
      result: resultOf(o) || PENDING_RESULT,
      components: componentsOf(o),
    }));
  const pendingTests = investigations.filter((i) => i.result === PENDING_RESULT).map((i) => i.test);

  // Only configured procedure order types: plain orders are billing / service orders (SHA
  // consultation, emergency, intervention switching), not care given.
  const procedureTypes = new Set(summary.procedureOrderTypeUuids);
  const procedureSubtypes = new Set(summary.procedureOrderSubtypes);
  const procedures = orders
    .filter((o) => (o.orderType?.uuid && procedureTypes.has(o.orderType.uuid)) || procedureSubtypes.has(o.type ?? ''))
    .map((o) => ({
      date: fmt(o.dateActivated),
      procedure: o.concept?.display ?? o.display ?? '',
      indication: o.orderReason?.display ?? o.orderReasonNonCoded ?? '',
      outcome: resultOf(o),
    }));

  // Outcome: status, then where the patient went.
  const outcome = join([
    answer('dischargeStatus'),
    answer('transferToMortuary') && `(${answer('transferToMortuary')})`,
    answer('referredTo') && `, referred to ${join([answer('referredTo'), answer('referralFacility')], ': ')}`,
  ]).replace(' ,', ',');

  const otherAnswers = formObs
    .filter((o) => !used.has(o.uuid))
    .map((o) => ({ label: o.concept.display ?? '', value: obsValue(o) }))
    .filter((row) => row.value);

  const person = patient?.person;
  const recordedAt = encounter.encounterDatetime;
  const doctorLabel = answer('doctor') || encounter.encounterProviders?.[0]?.provider?.display || '';
  const doctor = parseDoctorLabel(
    doctorLabel,
    summary.doctorDesignationPattern,
    summary.doctorRegistrationNumberPattern,
  );
  const doctorText = join([doctor.name, doctor.designation && `(${doctor.designation})`]);
  const nokRelationship = attribute(patient, summary.nextOfKinRelationshipAttributeTypeUuid);

  return {
    encounterUuid: encounter.uuid,
    recordedAtIso: recordedAt,
    title: summary.title,
    footerText: summary.footerText,
    facility: {
      name: facility.name || encounter.location?.display || '',
      code: facility.code ?? '',
      ward: join([wardEncounter?.location?.display, answer('admitToWard') && `(${answer('admitToWard')})`]),
    },
    letterhead: {
      logoSrc: summary.letterhead.logoSrc || config.logo?.src || '',
      rightLogoSrc: summary.letterhead.rightLogoSrc,
      headerLines: summary.letterhead.headerLines.filter(Boolean),
      facilityName: facility.name || encounter.location?.display || '',
      contactLines: [
        join(
          [
            facility.kephLevel && `KEPH Level ${facility.kephLevel.replace(/^level\s*/i, '')}`,
            facility.code && `FID: ${facility.code}`,
          ],
          '  |  ',
        ),
        ...summary.letterhead.contactLines,
      ].filter(Boolean),
    },
    biodata: {
      fullName: person?.preferredName?.display ?? person?.display ?? '',
      dateOfBirth: person?.birthdate ? `${fmt(person.birthdate)}${person.birthdateEstimated ? ' (est.)' : ''}` : '',
      age: ageAt(person?.birthdate, recordedAt),
      sex: { M: 'Male', F: 'Female', O: 'Other', U: 'Unknown' }[person?.gender ?? ''] ?? person?.gender ?? '',
      idNumber: identifier(patient, summary.idIdentifierTypeUuids),
      shaNumber: identifier(patient, [summary.shaIdentifierTypeUuid]),
      inpatientNumber: identifier(patient, [summary.inpatientNumberIdentifierTypeUuid]),
      phone: attribute(patient, summary.phoneAttributeTypeUuid),
      nextOfKin: join([
        attribute(patient, summary.nextOfKinNameAttributeTypeUuid),
        nokRelationship && `(${nokRelationship})`,
        attribute(patient, summary.nextOfKinPhoneAttributeTypeUuid),
      ]),
      residence: residence(person?.preferredAddress),
      allergies: allergies === null ? null : allergies.map(allergyText).filter(Boolean),
    },
    stay: {
      admittedAt: admissionEncounter ? fmt(admissionEncounter.encounterDatetime, DATE_TIME) : answer('dateAdmission'),
      dischargedAt: finalDischarge ? fmt(finalDischarge.encounterDatetime, DATE_TIME) : answer('dischargeDate'),
      lengthOfStay,
      admissionType: visit?.visitType?.display ?? '',
      attendingClinician: doctorText,
      preauthReference: '',
    },
    diagnosis: {
      admission: [...earlierDx]
        .sort((a, b) => a.rank - b.rank)
        .map(diagnosisName)
        .filter(Boolean),
      primary: primaryDx.map(diagnosisName).filter(Boolean),
      secondary: secondaryDx.map(diagnosisName).filter(Boolean),
      codesLabel: summary.diagnosisCodesLabel,
      codes: [...new Set(codes)],
      complications: answer('complications'),
    },
    history: answer('clinicalNotes'),
    examination: {
      // The case summary's vitals first (the same values the case summary prints); the visit's own obs fill gaps
      vitals: {
        bp:
          caseVital('bloodPressure') ||
          (systolic !== undefined && diastolic !== undefined
            ? `${codedDisplay(systolic)}/${codedDisplay(diastolic)} mmHg`
            : ''),
        pulse: caseVital('pulse') || reading(concepts.pulseUuid, ' bpm'),
        respiratoryRate: caseVital('respiratoryRate') || reading(concepts.respiratoryRateUuid, ' /min'),
        temperature: caseVital('temperature') || reading(concepts.temperatureUuid, ' °C'),
        spo2: caseVital('spo2') || reading(concepts.oxygenSaturationUuid, ' %'),
        weight: caseVital('weight') || reading(concepts.weightUuid, ' kg'),
      },
      findings: answer('examinationFindings'),
    },
    investigations,
    investigationsSummary: answer('investigationResultsReceived'),
    courseOfManagement: answer('courseOfManagement'),
    procedures,
    medicationsAdministered: drugOrders.filter((o) => !isDischargeMedication(o)).map(medicationRow),
    dischargeMedications: drugOrders.filter(isDischargeMedication).map(medicationRow),
    condition: {
      text: answer('conditionAtDischarge'),
      outcome,
      pending: pendingTests.length ? `Results awaited: ${pendingTests.join(', ')}` : '',
    },
    instructions: answer('dischargeInstructions'),
    followUp: { tcaDate: answer('rtc'), clinic: answer('followUpWith'), purpose: answer('followUpPlan') },
    authentication: {
      clinician: doctor.name,
      designation: doctor.designation,
      registrationNumber: doctor.registrationNumber,
      dateTime: fmt(recordedAt, DATE_TIME),
    },
    otherAnswers,
  };
}
