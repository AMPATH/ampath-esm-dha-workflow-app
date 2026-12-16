/**
 * Default values for the admissions (ADT) and ward-discharge configuration.
 *
 * Every value here can be overridden through the app's config (see `adt` and
 * `wardDischarge` in `config-schema.ts`). Code must read them through
 * `useConfig<ConfigObject>()`, never import these constants directly. This file
 * only seeds the schema defaults.
 *
 * Values were checked against kibana.ampath.or.ke on 2026-12-16.
 */

// ---------------------------------------------------------------- ADT

export const ADT_ENCOUNTER_TYPE_DEFAULTS = {
  admit: 'e22e39fd-7db2-45e7-80f1-60fa0d5a4378', // ADMISSION
  bedAssignment: 'f47ac10b-58cc-4372-a567-0e02b2c3d479', // BEDASSIGNMENT
  transferRequest: 'b2c4d5e6-7f8a-4e9b-8c1d-2e3f8e4a3b8f', // TRANSFERREQUEST
  discharge: '181820aa-88c9-479b-9077-af92f5364329', // DISCHARGE
  cancelAdmission: '550e8400-e29b-41d4-a716-446655440000', // CANCELADT
};

const GENERAL_DISCHARGE_ENCOUNTER_TYPE = '7649d97d-ac9f-444d-877c-7468ef286e7e'; // GENERALDISCHARGE

export const ADT_CONCEPT_DEFAULTS = {
  dispositionConstruct: '9ceedfb7-60e4-42ce-a11e-f2dbabc82112', // INPATIENT DISPOSITION CONSTRUCT
  patientDisposition: 'ce085d74-323c-4c9a-9fdf-051de81dd020', // INPATIENT PATIENT DISPOSITION
  /** Disposition value the ETL admission-requests query looks for; transfers reuse it. */
  admitToHospital: '77eafb3f-58d3-4397-a6dc-d2c06e9062f3', // Admit to Hospital
  /** Obs the ETL reads as the destination ward (value_text = location_id). */
  admissionLocation: 'b9cd9e47-da43-4a46-8f3c-e30ec9209cc7', // ADMISSION LOCATION
  admissionToHospitalDecision: 'ac4d3e94-03f3-458a-9cb1-9c2ab3c3a3f7', // ADMISSION TO HOSPITAL DECISION
  admissionDenied: 'cc6a6126-b8a1-4d2d-9a35-31f9be7c5e68', // ADMISSION DENIED
  transferOut: '5520f234-258e-49f0-97ab-701b98fab608', // TRANSFER OUT
  internalTransferLocation: '731318a6-9fa9-4f68-97a9-5bd4cbc707f7', // INTERNAL TRANSFER LOCATION
  clinicalNotes: '5e4dc798-2cce-4a1a-97e9-bcf22d64b07c', // CLINICAL COMMENTS, GENERAL
};

export const ADT_WARD_LOCATION_TAG_DEFAULT = 'Admission Location';

export const ADT_INPATIENT_VISIT_TYPE_DEFAULT = 'be7c422a-9f7d-4817-95d0-0e4d451ad153';

/** Wards are child locations of the login location; this many levels below it are included. */
export const ADT_CHILD_LOCATION_DEPTH_DEFAULT = 3;

// ---------------------------------------------------------------- Ward discharge

export const DECEASED_CONCEPT = 'a89335d6-1350-11df-a1f1-0026b9348838';
const RECOVERED = 'cc5128d7-826d-4489-86e3-a3a81b69ec36';
const REFERRALS_OUT = '79928a07-ab17-45c2-93ba-f3c106b257b6';
const REFERRED_TO_SPECIALIST = '9e5ddce7-ba78-47ef-a72f-007f5aa819b2';
const ANOTHER_HEALTH_FACILITY = 'ab396b67-273c-4c97-9f90-f858d79b13b1';

export const WARD_DISCHARGE_FORM_DEFAULTS = {
  formUuid: 'b4218b80-22da-3299-af36-c865fdf07696', // POC Inpatient Discharge Form v1.0
  encounterTypeUuid: GENERAL_DISCHARGE_ENCOUNTER_TYPE,
  /** OpenMRS's standard "Unknown" encounter role: what the legacy form's encounters carry. */
  encounterRoleUuid: 'a0b03050-c99b-11e0-9572-0800200c9a66',
  formFieldNamespace: 'O3',
  workspaceTitle: 'Inpatient Discharge',
  useNativeForm: false,
};

export type DischargeFieldMode = 'editable' | 'readonly' | 'hidden';

export interface DischargeAnswerConfig {
  conceptUuid: string;
  label: string;
}

export interface DischargeFieldConfig {
  conceptUuid: string;
  label: string;
  mode: DischargeFieldMode;
  required: boolean;
  /**
   * Written to obs.formFieldPath so that the form-engine viewer can still open the
   * encounter. Set it to the current form's `<id>~<n>` value once that is known.
   */
  formFieldPath: string;
  answers: Array<DischargeAnswerConfig>;
}

/** Obs-backed discharge fields, in display order. The keys are the field ids the form uses. */
export const DISCHARGE_FIELD_KEYS = [
  'dateAdmission',
  'dischargeDate',
  'admitToWard',
  'lengthOfStay',
  'complications',
  'clinicalNotes',
  'examinationFindings',
  'investigationResultsReceived',
  'courseOfManagement',
  'conditionAtDischarge',
  'dischargeStatus',
  'transferToMortuary',
  'referredTo',
  'referralFacility',
  'followUpWith',
  'dischargeInstructions',
  'followUpPlan',
  'rtc',
  'doctor',
] as const;

export type DischargeFieldKey = (typeof DISCHARGE_FIELD_KEYS)[number];

const field = (
  conceptUuid: string,
  label: string,
  mode: DischargeFieldMode,
  required: boolean,
  formFieldPath: string,
  answers: Array<DischargeAnswerConfig> = [],
): DischargeFieldConfig => ({ conceptUuid, label, mode, required, formFieldPath, answers });

export const DISCHARGE_FIELD_DEFAULTS: Record<DischargeFieldKey, DischargeFieldConfig> = {
  dateAdmission: field('a8a01652-1350-11df-a1f1-0026b9348838', 'Date of admission', 'readonly', true, 'dateAdmission'),
  dischargeDate: field('a8a01710-1350-11df-a1f1-0026b9348838', 'Date of discharge', 'editable', true, 'dischargeDate'),
  admitToWard: field('9edcf4d8-e30e-467d-99c2-b0ae4065ecab', 'Ward', 'readonly', false, 'admitToWard', [
    { conceptUuid: 'a0bc3144-651d-4723-992e-4557ad34f78c', label: 'Medical' },
    { conceptUuid: '3650d1b1-9d9e-442e-812a-81c200595a7d', label: 'Maternity' },
    { conceptUuid: '2066e785-dcd6-4342-ac8a-1b235d82b185', label: 'Surgical' },
    { conceptUuid: 'a8b0f634-1350-11df-a1f1-0026b9348838', label: 'OBST/ GYN' },
    { conceptUuid: '7e799394-d5aa-406c-a58f-6814da7190c8', label: 'Eye' },
    { conceptUuid: 'c00d6b35-ed72-4540-9079-9f5ba94e4948', label: 'Nursery / Newborn' },
    { conceptUuid: 'bd50ac6b-75f3-4faf-8e2c-56db64fe595b', label: 'Orthopaedic' },
    { conceptUuid: '3b48afa0-88df-4e18-ae13-60de2035a2a9', label: 'Isolation' },
    { conceptUuid: '16b42547-6bc6-4ee5-ba2f-d3212c9074d2', label: 'Amenity' },
    { conceptUuid: 'db35d3e3-1a81-44c8-b144-53b06c059a4e', label: 'ICU' },
  ]),
  lengthOfStay: field(
    '0d1435f6-ddbd-49b0-a95a-4edf334a75e3',
    'Length of stay (days)',
    'readonly',
    true,
    'lengthOfStay',
  ),
  complications: field('af601b06-f7ee-4b15-8fc8-d95a15bde6df', 'Complications', 'editable', true, 'complications'),
  clinicalNotes: field(
    '5e4dc798-2cce-4a1a-97e9-bcf22d64b07c',
    'Clinical history and presentation',
    'editable',
    true,
    'clinicalNotes',
  ),
  examinationFindings: field(
    'ff10f84d-39ad-40ca-8819-e24a84c45488',
    'Examination findings',
    'editable',
    true,
    'examinationFindings',
  ),
  investigationResultsReceived: field(
    '7b64016c-ae2d-4ec1-bdc1-e920b0e94b9d',
    'Investigation results received',
    'editable',
    true,
    'investigationResultsReceived',
  ),
  courseOfManagement: field(
    '7c4ca0f6-cc80-4e28-8e60-6e0fda1e5545',
    'Course of management during hospitalization',
    'editable',
    false,
    'courseOfManagement',
  ),
  conditionAtDischarge: field(
    'a8a0cc32-1350-11df-a1f1-0026b9348838',
    'Clinical condition at discharge',
    'editable',
    false,
    'conditionAtDischarge',
  ),
  dischargeStatus: field(
    '678bff8f-694d-42cc-9f70-b10e15daca9f',
    'Discharge outcome',
    'editable',
    true,
    'dischargeStatus',
    [
      { conceptUuid: RECOVERED, label: 'Recovered' },
      { conceptUuid: 'f3dd78da-98db-4346-8c25-e7051806a38f', label: 'Absconded' },
      { conceptUuid: 'd583db12-e5f3-49de-b7e6-7eda0d58b831', label: 'Left against medical advice' },
      { conceptUuid: REFERRALS_OUT, label: 'Referrals out of the facility' },
      { conceptUuid: REFERRED_TO_SPECIALIST, label: 'Referred to specialist' },
      { conceptUuid: DECEASED_CONCEPT, label: 'Deceased' },
    ],
  ),
  transferToMortuary: field(
    '7fa691cb-f153-477a-92dc-707d768aa405',
    'Transfer to mortuary/Funeral home',
    'editable',
    true,
    'transferToMortuary',
    [
      { conceptUuid: 'd28e360f-085d-48ae-aa28-aff612cbaa90', label: 'Released to another funeral home' },
      { conceptUuid: '59312903-dde9-4f7a-b6cf-7b41863b7e81', label: 'Facility funeral home' },
      { conceptUuid: '3d920c84-8cca-4d46-a6c5-b2af7737ce60', label: 'Body released to the family' },
    ],
  ),
  referredTo: field('6434322f-d050-4764-8c00-741e20c4c9e1', 'Referred to', 'editable', false, 'referredTo', [
    { conceptUuid: '9bc09285-7a04-4c81-a313-3a1c67f5c84a', label: 'Community Unit' },
    { conceptUuid: ANOTHER_HEALTH_FACILITY, label: 'Another Health Facility' },
  ]),
  /**
   * The legacy form stored this as the encounter *location* (a bug: the discharge then
   * left the ward's lists). The native form stores it as an obs. No concept has been
   * chosen yet, so the field stays hidden until `conceptUuid` is configured.
   */
  referralFacility: field('', 'Name of facility', 'hidden', true, 'OtherFacility'),
  followUpWith: field(
    'a89d1ed4-1350-11df-a1f1-0026b9348838',
    'Follow up with (Doctor/Specialist)',
    'editable',
    false,
    'followUpWith',
    [
      { conceptUuid: '32619189-1bd9-45fc-ba1c-62ce53ebd367', label: 'Gynaecologist/Obstetric' },
      { conceptUuid: 'ed614306-3a96-4924-be5e-3bd05002408e', label: 'Pediatrician' },
      { conceptUuid: '33ad52f9-9088-47d1-9469-4762ace5b780', label: 'Surgeon' },
      { conceptUuid: 'a8a06846-1350-11df-a1f1-0026b9348838', label: 'Physiotherapist' },
      { conceptUuid: '073ea366-834b-49bd-b4db-ce4e6c61bbc3', label: 'Oncologist' },
      { conceptUuid: '385aa16d-3af8-4fc8-b490-f861bc1da684', label: 'Nutritionist' },
    ],
  ),
  dischargeInstructions: field(
    'e0829546-d5ae-4d79-814a-06a2d38eaf12',
    'Discharge instructions and patient education',
    'editable',
    false,
    'dischargeInstructions',
  ),
  followUpPlan: field(
    '23f710cc-7f9c-4255-9b6b-c3e240215dba',
    'Purpose of follow-up',
    'editable',
    false,
    'followUpPlan',
  ),
  rtc: field('a8a666ba-1350-11df-a1f1-0026b9348838', 'Return to clinic date', 'editable', false, 'rtc'),
  /** CONSULTANT obs = the doctor's national ID. Claims read it, so it is required (legacy: optional). */
  doctor: field('a8a8c96e-1350-11df-a1f1-0026b9348838', 'Doctor', 'editable', true, 'doctor'),
};

export type VisibilityOperator = 'in' | 'notIn';

export interface DischargeVisibilityRule {
  /** Field key, or a launcher key (`medicationsLauncher`, `appointmentsLauncher`). */
  target: string;
  whenField: string;
  operator: VisibilityOperator;
  values: Array<string>;
}

/**
 * Show/hide rules, ported from the legacy form's hideWhenExpression.
 * `in`: shown only when the answer is one of `values` (hidden while unanswered).
 * `notIn`: shown unless the answer is one of `values` (shown while unanswered).
 */
export const DISCHARGE_VISIBILITY_RULE_DEFAULTS: Array<DischargeVisibilityRule> = [
  { target: 'transferToMortuary', whenField: 'dischargeStatus', operator: 'in', values: [DECEASED_CONCEPT] },
  { target: 'referredTo', whenField: 'dischargeStatus', operator: 'in', values: [REFERRALS_OUT] },
  { target: 'referralFacility', whenField: 'referredTo', operator: 'in', values: [ANOTHER_HEALTH_FACILITY] },
  { target: 'followUpWith', whenField: 'dischargeStatus', operator: 'in', values: [REFERRED_TO_SPECIALIST] },
  { target: 'medicationsLauncher', whenField: 'dischargeStatus', operator: 'notIn', values: [DECEASED_CONCEPT] },
  {
    target: 'appointmentsLauncher',
    whenField: 'dischargeStatus',
    operator: 'in',
    values: [RECOVERED, REFERRED_TO_SPECIALIST],
  },
  { target: 'rtc', whenField: 'dischargeStatus', operator: 'notIn', values: [DECEASED_CONCEPT] },
];

export interface DischargeFollowUpForm {
  whenField: string;
  values: Array<string>;
  formUuid: string;
  workspaceTitle: string;
}

/** Forms opened after a successful save when an answer matches (e.g. Deceased → death reporting). */
export const DISCHARGE_FOLLOW_UP_FORM_DEFAULTS: Array<DischargeFollowUpForm> = [
  {
    whenField: 'dischargeStatus',
    values: [DECEASED_CONCEPT],
    formUuid: 'b7750932-7fcb-3d1c-9561-faf6772d4d71', // POC Death Reporting Form v1.0
    workspaceTitle: 'Death Reporting Form',
  },
];

export const DISCHARGE_DIAGNOSIS_DEFAULTS = {
  primaryRank: 1,
  secondaryRank: 2,
  certainty: 'CONFIRMED',
  conceptSourceUuid: '43aaca5f-d623-43fd-993b-673b5d927cdd',
  minimumPrimary: 1,
  /** formFieldPath written on each encounter diagnosis (legacy question ids). */
  primaryFormFieldPath: 'FinAlDiagnosis',
  secondaryFormFieldPath: 'secondaryDiagnosisId',
};

export const DISCHARGE_DOCTOR_SOURCE_DEFAULTS = {
  /** Appended to `etlBaseUrl`. */
  endpointPath: '/providers/licensed',
  valueKey: 'provider_national_id',
  labelKey: 'display',
  /** Key in each row matched against the session provider's uuid to prefill the doctor. */
  providerUuidKey: 'uuid',
};

export const DISCHARGE_RULE_DEFAULTS = {
  allowFutureDischarge: false,
  /** How far back the discharge date may be set. 0 = no limit. */
  maxBackdateDays: 30,
  /** Count the admission day itself (same-day discharge = 1 day). */
  lengthOfStayCountsAdmissionDay: false,
  minimumLengthOfStay: 0,
};

export const DISCHARGE_LAUNCHER_DEFAULTS = {
  medicationsWorkspaceName: 'add-drug-order',
  appointmentsWorkspaceName: 'appointments-form-workspace',
};

/**
 * The printed / downloaded discharge summary. Patient details come from these identifier and
 * person-attribute types; the AMPATH values below match src/resources/identifier-types.ts and
 * src/shared/constants/person-attributes.ts.
 */
export const DISCHARGE_SUMMARY_DEFAULTS = {
  title: 'Comprehensive Patient Discharge Summary',
  /**
   * Other discharge forms whose encounters count as a discharge summary, besides the ward form's
   * own type. MATERNITYDISCHARGE is saved by the "POC Maternity Discharge Form v1.0".
   */
  otherEncounterTypeUuids: ['e3c2a17f-4d58-4725-b702-a5d75a2231d0'],
  footerText: 'Patient discharge summary | Confidential clinical record',
  /** First match wins: national ID, then birth certificate / notification, refugee, alien ID. */
  idIdentifierTypeUuids: [
    '58a47054-1359-11df-a1f1-0026b9348838',
    '7924e13b-131a-4da8-8efa-e294184a1b0d',
    '10a4349d-dd1b-4b0c-bd35-a00a22394266',
    '465e81af-8d69-47e9-9127-53a94adc75fb',
    '12f5b147-3403-4a73-913d-7ded9ffec094',
  ],
  shaIdentifierTypeUuid: 'cf5362b2-8049-4442-b3c6-36f870e320cb',
  /** Shown as the inpatient number. */
  inpatientNumberIdentifierTypeUuid: '58a4732e-1359-11df-a1f1-0026b9348838',
  phoneAttributeTypeUuid: '72a759a8-1359-11df-a1f1-0026b9348838',
  nextOfKinNameAttributeTypeUuid: '72a75bec-1359-11df-a1f1-0026b9348838',
  nextOfKinRelationshipAttributeTypeUuid: '5730994e-c267-426b-87b6-c152b606973d',
  nextOfKinPhoneAttributeTypeUuid: 'a657a4f1-9c0f-444b-a1fd-445bb91dd12d',
  /** Concept sources whose mappings are printed as diagnosis codes. */
  diagnosisCodeSourceUuids: ['43aaca5f-d623-43fd-993b-673b5d927cdd'],
  diagnosisCodesLabel: 'ICD-11 code(s)',
  /** Drug orders placed this long before the summary was saved, or later, are discharge medications. */
  dischargeMedicationWindowMinutes: 0,
  /**
   * Orders listed under "Procedures and surgical interventions": only these order types. Plain
   * orders (REST type "order") are billing / service orders (SHA or cash consultation, emergency,
   * intervention switching) and are never listed. Add procedure order type uuids here.
   */
  procedureOrderTypeUuids: [] as Array<string>,
  /** REST order subtypes listed as procedures (OpenMRS ProcedureOrder is "procedureorder"). */
  procedureOrderSubtypes: ['procedureorder'],
  /**
   * Reading the licensed-provider label, e.g. "Mike Kibor - (CLINICAL OFFICER) (PUID-100669) (Licensed)".
   * Each pattern's first capture group is used; the name is the text before the designation.
   */
  doctorDesignationPattern: '-\\s*\\(([^)]+)\\)',
  doctorRegistrationNumberPattern: '\\((PUID-[^)]+)\\)',
  /** Letterhead: logos (URL, ${openmrsSpaBase}-style paths allowed), header lines above and contact lines below the facility name. */
  letterhead: {
    logoSrc: '',
    rightLogoSrc: '',
    headerLines: [] as Array<string>,
    contactLines: [] as Array<string>,
  },
};
