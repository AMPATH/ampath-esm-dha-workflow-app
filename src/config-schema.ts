import { Type, validator, validators } from '@openmrs/esm-framework';
import {
  ADT_CONCEPT_DEFAULTS,
  ADT_ENCOUNTER_TYPE_DEFAULTS,
  ADT_INPATIENT_VISIT_TYPE_DEFAULT,
  ADT_CHILD_LOCATION_DEPTH_DEFAULT,
  ADT_WARD_LOCATION_TAG_DEFAULT,
  DISCHARGE_DIAGNOSIS_DEFAULTS,
  DISCHARGE_DOCTOR_SOURCE_DEFAULTS,
  DISCHARGE_FIELD_DEFAULTS,
  DISCHARGE_FIELD_KEYS,
  DISCHARGE_FOLLOW_UP_FORM_DEFAULTS,
  DISCHARGE_LAUNCHER_DEFAULTS,
  DISCHARGE_SUMMARY_DEFAULTS,
  DISCHARGE_RULE_DEFAULTS,
  DISCHARGE_VISIBILITY_RULE_DEFAULTS,
  WARD_DISCHARGE_FORM_DEFAULTS,
  type DischargeFieldConfig,
  type DischargeFieldKey,
  type DischargeFollowUpForm,
  type DischargeVisibilityRule,
} from './admissions/config/adt-config.defaults';

const FIELD_MODES = ['editable', 'readonly', 'hidden'];

/** Schema for one ward-discharge field, seeded from DISCHARGE_FIELD_DEFAULTS. */
function dischargeFieldSchema(key: DischargeFieldKey) {
  const d = DISCHARGE_FIELD_DEFAULTS[key];
  return {
    conceptUuid: {
      _type: Type.String,
      _description: `Concept the "${d.label}" answer is saved under. Empty hides the field.`,
      _default: d.conceptUuid,
    },
    label: { _type: Type.String, _description: 'Label shown to the clinician.', _default: d.label },
    mode: {
      _type: Type.String,
      _description:
        'editable: the clinician fills it. readonly: prefilled by the system and shown locked. hidden: not shown and not saved.',
      _default: d.mode,
      _validators: [validator((v: string) => FIELD_MODES.includes(v), 'must be editable, readonly or hidden')],
    },
    required: { _type: Type.Boolean, _description: 'Whether the field must have a value.', _default: d.required },
    formFieldPath: {
      _type: Type.String,
      _description:
        'Written to obs.formFieldPath so the form-engine viewer can open the encounter (e.g. "dischargeDate~12").',
      _default: d.formFieldPath,
    },
    answers: {
      _type: Type.Array,
      _description: 'Answer options for coded fields, in display order.',
      _default: d.answers,
      _elements: {
        conceptUuid: { _type: Type.ConceptUuid, _description: 'Answer concept' },
        label: { _type: Type.String, _description: 'Answer label' },
      },
    },
  };
}

export const configSchema = {
  concepts: {
    defaultPriorityConceptUuid: {
      _type: Type.ConceptUuid,
      _default: false,
      _description: 'The UUID of the default priority for the queues eg Not urgent.',
    },
    defaultStatusConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '51ae5e4d-b72b-4912-bf31-a17efb690aeb',
      _description: 'The UUID of the default status for the queues eg Waiting.',
    },
    defaultTransitionStatus: {
      _type: Type.ConceptUuid,
      _default: 'ca7494ae-437f-4fd0-8aae-b88b9a2ba47d',
      _description: 'The UUID of the default status for attending a service in the queues eg In Service.',
    },
    systolicBloodPressureUuid: {
      _type: Type.ConceptUuid,
      _default: 'a8a65d5a-1350-11df-a1f1-0026b9348838',
    },
    diastolicBloodPressureUuid: {
      _type: Type.ConceptUuid,
      _default: 'a8a65e36-1350-11df-a1f1-0026b9348838',
    },
    emergencyPriorityConceptUuid: {
      _type: Type.ConceptUuid,
      _default: false,
      _description: 'The UUID of the priority with the highest sort weight for the queues eg Emergency.',
    },
    generalPatientNoteConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      _description:
        'The UUID of the free text note field intended to capture unstructured description of the patient encounter',
    },
    heightUuid: {
      _type: Type.ConceptUuid,
      _default: '5090AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    historicalObsConceptUuid: {
      _type: Type.Array,
      _default: ['161643AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'],
      _description: 'The Uuids of the obs that are displayed on the previous visit modal',
      _elements: {
        _type: Type.ConceptUuid,
      },
    },
    oxygenSaturationUuid: {
      _type: Type.ConceptUuid,
      _default: 'a8a66354-1350-11df-a1f1-0026b9348838',
    },
    pulseUuid: {
      _type: Type.ConceptUuid,
      _default: 'a8a65f12-1350-11df-a1f1-0026b9348838',
    },
    problemListConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '1284AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    respiratoryRateUuid: {
      _type: Type.ConceptUuid,
      _default: 'a8a6f71a-1350-11df-a1f1-0026b9348838',
    },
    temperatureUuid: {
      _type: Type.ConceptUuid,
      _default: 'a8a65fee-1350-11df-a1f1-0026b9348838',
    },
    visitDiagnosesConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '159947AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    weightUuid: {
      _type: Type.ConceptUuid,
      _default: 'a8a660ca-1350-11df-a1f1-0026b9348838',
    },
  },
  subDomainUrl: {
    _type: Type.String,
    _description: 'Subdomain e.g training,staging',
    _default: '',
  },
  etlBaseUrl: {
    _type: Type.String,
    _description: 'ETL Endpoint',
    _default: '/etl',
  },
  hieBaseUrl: {
    _type: Type.String,
    _description: 'HIE Endpoint',
    _default: '/hie',
  },
  claimsBaseUrl: {
    _type: Type.String,
    _description: '',
    _default: '',
  },
  claimsKey: {
    _type: Type.String,
    _description: '',
    _default: '',
  },
  registrationBillableServices: {
    _type: Type.String,
    _description: 'Billable services e.g consultation',
    _default: '',
  },
  cashConsultationOrderTypeUuid: {
    _type: Type.String,
    _description: 'CASH Consultation Order type uuid',
    _default: '',
  },
  shaConsultationOrderTypeUuid: {
    _type: Type.String,
    _description: 'SHA Consultation Order type uuid',
    _default: '',
  },
  shaInterventionSwitchingUuid: {
    _type: Type.String,
    _description: 'SHA Intervention Switching Order type uuid',
    _default: '',
  },
  cashConsulationConceptUuid: {
    _type: Type.String,
    _description: 'Cash Consultation concept uuid',
    _default: '',
  },
  shaConsulationConceptUuid: {
    _type: Type.String,
    _description: 'SHA Consultation concept uuid',
    _default: '',
  },
  outPatientCareSettingUuid: {
    _type: Type.String,
    _description: 'Outpatient care settings uuid',
    _default: '',
  },
  orderEncounterTypeUuid: {
    _type: Type.String,
    _description: 'Outpatient care settings uuid',
    _default: '',
  },
  nonSHAPaymentModes: {
    _type: Type.Array,
    _description: 'NON SHA payment modes',
    _default: [],
  },
  registrationServicequeues: {
    _type: Type.Array,
    _description: 'Service Queues to display at send to triage',
    _default: [],
  },
  consultationBillableServiceNames: {
    _type: Type.Array,
    _description: 'Consultation billable service names',
    _default: ['CONSULTATION', 'KESSES CONSULTATION'],
  },
  maternityDischargeFormUuid: {
    _type: Type.ConceptUuid,
    _default: 'a6f7d96d-7d6e-3c51-9786-7b817515ff5b',
  },
  maternityDischargeEncounterTypeUuid: {
    _type: Type.ConceptUuid,
    _default: 'e3c2a17f-4d58-4725-b702-a5d75a2231d0',
  },
  shaPaymentModes: {
    sha: {
      _type: Type.ConceptUuid,
      _default: '1be55f87-2931-41e0-89c8-8f5652c7c303',
    },
    phcUhc: {
      _type: Type.ConceptUuid,
      _description: 'Shared payment mode UUID for PHC and UHC',
      _default: '18763f02-16f7-4dfc-aff9-15b53eea20b2',
    },
    shif: {
      _type: Type.ConceptUuid,
      _default: '783ddd3c-52bb-489a-9b39-937eccc6c55c',
    },
    pomsf: {
      _type: Type.ConceptUuid,
      _default: '66e549f7-9de5-4557-ace7-53e64a663e18',
    },
  },
  cashPaymentModeUuid: {
    _type: Type.ConceptUuid,
    _default: '63eff7a4-6f82-43c4-a333-dbcc58fe9f74',
  },
  mobileMoneyPaymentModeUuid: {
    _type: Type.ConceptUuid,
    _default: '69ba50ac-2ac0-4d60-9291-ec9fc2f7fd08',
  },
  subBenefitCodesWithHiddenClaimWidget: {
    _type: Type.Array,
    _default: ['SHA-08-SC-02'],
  },
  startClaimVisitLocationAttributeUuid: {
    _type: Type.String,
    _default: '49df844d-79c0-40fc-8ca9-c27d6391f647',
  },
  autoRefreshIntervalSeconds: {
    _type: Type.Number,
    _description:
      'How often the queue and registration pages refresh themselves while open and in use. Keep this modest: every open screen at every facility calls the server at this rate. 0 turns auto-refresh off (the Refresh button still works).',
    _default: 120,
  },
  autoRefreshIdleMinutes: {
    _type: Type.Number,
    _description:
      'Pause auto-refresh after this many minutes without mouse or keyboard activity; it resumes (and catches up) as soon as someone uses the page. 0 never pauses.',
    _default: 10,
  },
  facilityRegistryCodeAttributeTypeUuid: {
    _type: Type.String,
    _description:
      'Location attribute type holding the facility registry code used to look up the facility (Keph level, license status) in the HIE facility registry.',
    _default: '124a2571-43de-40f3-829a-0e0352360891',
  },
  pmfSchemeNames: {
    _type: Type.Array,
    _default: ['POMSF', 'USALAMA', 'TSC'],
  },
  shrResourceTypes: {
    _type: Type.Array,
    _description:
      'FHIR resource types to request from the SHR patient-records endpoint, and how ' +
      'to label them as tabs in the viewer. Order controls tab order. Observation ' +
      'categories not listed here still appear, labelled from the payload — see ' +
      'categoryCode. The defaults cover every patient-record type the SHR holds; ' +
      'Medication (the drug-catalogue resource) is deliberately left to config.',
    _default: [
      { resourceType: 'AllergyIntolerance', label: 'Allergies' },
      { resourceType: 'Condition', label: 'Conditions' },
      { resourceType: 'Immunization', label: 'Immunizations' },
      { resourceType: 'MedicationRequest', label: 'Medications' },
      { resourceType: 'MedicationDispense', label: 'Dispensed' },
      { resourceType: 'MedicationAdministration', label: 'Administered' },
      { resourceType: 'Encounter', label: 'Encounters' },
      { resourceType: 'EpisodeOfCare', label: 'Episodes of care' },
      { resourceType: 'Procedure', label: 'Procedures' },
      { resourceType: 'Observation', label: 'Vitals', categoryCode: 'vital-signs' },
      { resourceType: 'Observation', label: 'Exam findings', categoryCode: 'exam' },
      { resourceType: 'Observation', label: 'Lab results', categoryCode: 'laboratory' },
      { resourceType: 'Observation', label: 'Other observations' },
      { resourceType: 'ServiceRequest', label: 'Requests' },
      { resourceType: 'Specimen', label: 'Specimens' },
    ],
    _elements: {
      resourceType: {
        _type: Type.String,
        _description: 'FHIR resource type name, spelled exactly as the SHR returns it, e.g. "MedicationRequest".',
      },
      label: {
        _type: Type.String,
        _description: 'Clinician-facing tab label for this resource type, e.g. "Medications".',
      },
      categoryCode: {
        _type: Type.String,
        _description:
          'Optional FHIR category code (e.g. "vital-signs", "exam") to split one resourceType across ' +
          'several tabs. Leave unset on one entry per resourceType to catch whatever no other entry claims.',
        _default: '',
      },
    },
  },
  electivePreauth: {
    encounterTypeUuid: {
      _type: Type.UUID,
      _description: 'Preauth encounter type used when saving elective capture obs',
      _default: '18b10189-a89f-430d-83e9-14663fef258c',
    },
    clientRegistryIdentifierTypeUuid: {
      _type: Type.UUID,
      _description: 'Patient identifier type UUID for Client Registry (CR) number',
      _default: 'e88dc246-3614-4ee3-8141-1f2a83054e72',
    },
    encounterRoleUuid: {
      _type: Type.String,
      _description:
        'Encounter role UUID for the session provider on elective preauth encounters (optional; defaults to Clinician/Unknown)',
      _default: '',
    },
    plannedServiceObsConceptUuid: {
      _type: Type.String,
      _description:
        'Text concept UUID that stores the planned orderable (order concept) UUID on elective preauth encounters. Leave empty to use the module default.',
      _default: '',
    },
  },
  formEncounterTypes: {
    clinicalEncounterTypeUuid: {
      _type: Type.UUID,
      _description: 'Clinical Encounter type UUID',
      _default: '81166f83-1ee6-486e-8f56-aca528fc0fc0',
    },
    inpatientDischargeEncounterTypeUuid: {
      _type: Type.UUID,
      _description: 'Inpatient Discharge Encounter type UUID',
      _default: '7649d97d-ac9f-444d-877c-7468ef286e7e',
    },
    deathReportingEncounterTypeUuid: {
      _type: Type.UUID,
      _description: 'Death Reporting Encounter type UUID',
      _default: '9ff78ba9-1338-446c-917a-c49368a102e8',
    },
  },
  inpatientConsultationComments: {
    admissionInstructionsConceptUuid: {
      _type: Type.UUID,
      _description: 'Admission instructions concept',
      _default: '492965a6-7351-44a4-acb1-62d597f8089c',
    },
  },
  observationValueCodableConcepts: {
    deceasedUuid: {
      _type: Type.UUID,
      _description: 'Deceased outcome',
      _default: 'a89335d6-1350-11df-a1f1-0026b9348838',
    },
  },
  formUuids: {
    deathReportingFormUuid: {
      _type: Type.UUID,
      _description: 'Death reporting form',
      _default: 'b7750932-7fcb-3d1c-9561-faf6772d4d71',
    },
  },
  adt: {
    encounterTypes: {
      admit: {
        _type: Type.UUID,
        _description: 'Admission encounter type (ADMISSION)',
        _default: ADT_ENCOUNTER_TYPE_DEFAULTS.admit,
      },
      bedAssignment: {
        _type: Type.UUID,
        _description: 'Bed assignment encounter type, used for bed swaps (BEDASSIGNMENT)',
        _default: ADT_ENCOUNTER_TYPE_DEFAULTS.bedAssignment,
      },
      transferRequest: {
        _type: Type.UUID,
        _description: 'Transfer request encounter type (TRANSFERREQUEST)',
        _default: ADT_ENCOUNTER_TYPE_DEFAULTS.transferRequest,
      },
      discharge: {
        _type: Type.UUID,
        _description: 'Final ward discharge encounter type, written when the bed is released (DISCHARGE)',
        _default: ADT_ENCOUNTER_TYPE_DEFAULTS.discharge,
      },
      cancelAdmission: {
        _type: Type.UUID,
        _description: 'Cancelled admission request encounter type (CANCELADT)',
        _default: ADT_ENCOUNTER_TYPE_DEFAULTS.cancelAdmission,
      },
    },
    concepts: {
      dispositionConstruct: {
        _type: Type.ConceptUuid,
        _description: 'INPATIENT DISPOSITION CONSTRUCT (obs group)',
        _default: ADT_CONCEPT_DEFAULTS.dispositionConstruct,
      },
      patientDisposition: {
        _type: Type.ConceptUuid,
        _description: 'INPATIENT PATIENT DISPOSITION',
        _default: ADT_CONCEPT_DEFAULTS.patientDisposition,
      },
      admitToHospital: {
        _type: Type.ConceptUuid,
        _description:
          'Disposition value read by the ETL admission-requests list. Transfers reuse it so the receiving ward sees them.',
        _default: ADT_CONCEPT_DEFAULTS.admitToHospital,
      },
      admissionLocation: {
        _type: Type.ConceptUuid,
        _description: 'ADMISSION LOCATION: the destination ward the ETL reads (value_text = location_id)',
        _default: ADT_CONCEPT_DEFAULTS.admissionLocation,
      },
      admissionToHospitalDecision: {
        _type: Type.ConceptUuid,
        _description: 'ADMISSION TO HOSPITAL DECISION, written when an admission request is cancelled',
        _default: ADT_CONCEPT_DEFAULTS.admissionToHospitalDecision,
      },
      admissionDenied: {
        _type: Type.ConceptUuid,
        _description: 'ADMISSION DENIED',
        _default: ADT_CONCEPT_DEFAULTS.admissionDenied,
      },
      transferOut: {
        _type: Type.ConceptUuid,
        _description: 'TRANSFER OUT',
        _default: ADT_CONCEPT_DEFAULTS.transferOut,
      },
      internalTransferLocation: {
        _type: Type.ConceptUuid,
        _description: 'INTERNAL TRANSFER LOCATION',
        _default: ADT_CONCEPT_DEFAULTS.internalTransferLocation,
      },
      clinicalNotes: {
        _type: Type.ConceptUuid,
        _description: 'CLINICAL COMMENTS, GENERAL: reason text on cancel and transfer requests',
        _default: ADT_CONCEPT_DEFAULTS.clinicalNotes,
      },
    },
    includeChildLocations: {
      _type: Type.Boolean,
      _description:
        'Count admissions, requests, awaiting discharge and discharges at child locations (wards) of the login location. Wards are not login locations.',
      _default: true,
    },
    childLocationDepth: {
      _type: Type.Number,
      _description: 'How many levels of child locations below the login location to include.',
      _default: ADT_CHILD_LOCATION_DEPTH_DEFAULT,
    },
    inpatientVisitTypeUuid: {
      _type: Type.UUID,
      _description:
        'Inpatient visit type. The discharge is attached to the active visit of this type (any active visit if none).',
      _default: ADT_INPATIENT_VISIT_TYPE_DEFAULT,
    },
    wardLocationTag: {
      _type: Type.String,
      _description: 'Location tag that marks a location as a ward (transfer destinations)',
      _default: ADT_WARD_LOCATION_TAG_DEFAULT,
    },
    checkConfiguredUuids: {
      _type: Type.Boolean,
      _description:
        'On the admissions dashboard, check once per session that every configured encounter type, concept and form exists, and show a warning if not.',
      _default: true,
    },
    discharged: {
      defaultDays: {
        _type: Type.Number,
        _description:
          'The Discharged tab shows discharges from this many days back (today included) until another range is picked. Keeps the list small as discharges build up.',
        _default: 7,
      },
      maxEncounters: {
        _type: Type.Number,
        _description:
          'Most discharge encounters loaded for one date range. Past it the tab says the list is incomplete and asks for a shorter range.',
        _default: 1000,
      },
    },
  },
  wardDischarge: {
    form: {
      useNativeForm: {
        _type: Type.Boolean,
        _description: 'Use the native ward discharge form. false keeps the form-engine form (formUuid) as before.',
        _default: WARD_DISCHARGE_FORM_DEFAULTS.useNativeForm,
      },
      formUuid: {
        _type: Type.UUID,
        _description:
          'POC Inpatient Discharge form. The form engine opens it when useNativeForm is off; the native form links its encounters to it.',
        _default: WARD_DISCHARGE_FORM_DEFAULTS.formUuid,
      },
      encounterTypeUuid: {
        _type: Type.UUID,
        _description:
          'Encounter type of the discharge form (GENERALDISCHARGE). The awaiting-discharge list depends on it.',
        _default: WARD_DISCHARGE_FORM_DEFAULTS.encounterTypeUuid,
      },
      encounterRoleUuid: {
        _type: Type.String,
        _description: 'Encounter role recorded for the signed-in provider (default: Unknown, as on legacy encounters).',
        _default: WARD_DISCHARGE_FORM_DEFAULTS.encounterRoleUuid,
      },
      formFieldNamespace: {
        _type: Type.String,
        _description: 'obs.formFieldNamespace written on every answer (the legacy form uses "O3").',
        _default: WARD_DISCHARGE_FORM_DEFAULTS.formFieldNamespace,
      },
      workspaceTitle: {
        _type: Type.String,
        _description: 'Title of the discharge workspace.',
        _default: WARD_DISCHARGE_FORM_DEFAULTS.workspaceTitle,
      },
    },
    fields: Object.fromEntries(DISCHARGE_FIELD_KEYS.map((key) => [key, dischargeFieldSchema(key)])),
    visibilityRules: {
      _type: Type.Array,
      _description:
        'Show/hide rules. "in": shown only when whenField is one of values. "notIn": shown unless whenField is one of values.',
      _default: DISCHARGE_VISIBILITY_RULE_DEFAULTS,
      _elements: {
        target: { _type: Type.String, _description: 'Field key, medicationsLauncher or appointmentsLauncher' },
        whenField: { _type: Type.String, _description: 'Field key whose answer controls visibility' },
        operator: {
          _type: Type.String,
          _description: 'in or notIn',
          _validators: [validator((v: string) => v === 'in' || v === 'notIn', 'must be in or notIn')],
        },
        values: { _type: Type.Array, _description: 'Answer concept uuids', _elements: { _type: Type.String } },
      },
    },
    followUpForms: {
      _type: Type.Array,
      _description:
        'Forms opened after the discharge is saved when an answer matches (e.g. Deceased → death reporting).',
      _default: DISCHARGE_FOLLOW_UP_FORM_DEFAULTS,
      _elements: {
        whenField: { _type: Type.String, _description: 'Field key to test' },
        values: { _type: Type.Array, _description: 'Answer concept uuids', _elements: { _type: Type.String } },
        formUuid: { _type: Type.UUID, _description: 'Form to open' },
        workspaceTitle: { _type: Type.String, _description: 'Workspace title' },
      },
    },
    wardConceptByLocation: {
      _type: Type.Array,
      _description:
        'Maps a ward location to its PATIENT ADMISSION WARD answer, so the Ward field can be prefilled. Unmapped wards are picked by hand.',
      _default: [],
      _elements: {
        locationUuid: { _type: Type.UUID, _description: 'Ward location' },
        wardConceptUuid: { _type: Type.ConceptUuid, _description: 'PATIENT ADMISSION WARD answer concept' },
      },
    },
    diagnoses: {
      primaryRank: {
        _type: Type.Number,
        _description: 'Encounter diagnosis rank for primary diagnoses (legacy form used 2)',
        _default: DISCHARGE_DIAGNOSIS_DEFAULTS.primaryRank,
      },
      secondaryRank: {
        _type: Type.Number,
        _description: 'Encounter diagnosis rank for secondary diagnoses (legacy form used 3)',
        _default: DISCHARGE_DIAGNOSIS_DEFAULTS.secondaryRank,
      },
      certainty: {
        _type: Type.String,
        _description: 'CONFIRMED or PROVISIONAL',
        _default: DISCHARGE_DIAGNOSIS_DEFAULTS.certainty,
        _validators: [
          validator((v: string) => v === 'CONFIRMED' || v === 'PROVISIONAL', 'must be CONFIRMED or PROVISIONAL'),
        ],
      },
      conceptSourceUuid: {
        _type: Type.String,
        _description: 'Concept source searched for diagnoses',
        _default: DISCHARGE_DIAGNOSIS_DEFAULTS.conceptSourceUuid,
      },
      minimumPrimary: {
        _type: Type.Number,
        _description: 'Minimum number of primary diagnoses',
        _default: DISCHARGE_DIAGNOSIS_DEFAULTS.minimumPrimary,
      },
      primaryFormFieldPath: {
        _type: Type.String,
        _description: 'formFieldPath written on primary diagnoses',
        _default: DISCHARGE_DIAGNOSIS_DEFAULTS.primaryFormFieldPath,
      },
      secondaryFormFieldPath: {
        _type: Type.String,
        _description: 'formFieldPath written on secondary diagnoses',
        _default: DISCHARGE_DIAGNOSIS_DEFAULTS.secondaryFormFieldPath,
      },
    },
    doctorSource: {
      endpointPath: {
        _type: Type.String,
        _description: 'ETL path (appended to etlBaseUrl) listing licensed providers',
        _default: DISCHARGE_DOCTOR_SOURCE_DEFAULTS.endpointPath,
      },
      valueKey: {
        _type: Type.String,
        _description: 'Row key saved as the CONSULTANT obs (the national ID the claims query matches)',
        _default: DISCHARGE_DOCTOR_SOURCE_DEFAULTS.valueKey,
      },
      labelKey: {
        _type: Type.String,
        _description: 'Row key shown to the clinician',
        _default: DISCHARGE_DOCTOR_SOURCE_DEFAULTS.labelKey,
      },
      providerUuidKey: {
        _type: Type.String,
        _description: 'Row key matched against the session provider uuid to prefill the doctor',
        _default: DISCHARGE_DOCTOR_SOURCE_DEFAULTS.providerUuidKey,
      },
    },
    rules: {
      allowFutureDischarge: {
        _type: Type.Boolean,
        _description: 'Allow a discharge date in the future',
        _default: DISCHARGE_RULE_DEFAULTS.allowFutureDischarge,
      },
      maxBackdateDays: {
        _type: Type.Number,
        _description: 'How many days back the discharge date may be set. 0 = no limit.',
        _default: DISCHARGE_RULE_DEFAULTS.maxBackdateDays,
      },
      lengthOfStayCountsAdmissionDay: {
        _type: Type.Boolean,
        _description: 'Count the admission day in the length of stay (same-day discharge = 1)',
        _default: DISCHARGE_RULE_DEFAULTS.lengthOfStayCountsAdmissionDay,
      },
      minimumLengthOfStay: {
        _type: Type.Number,
        _description: 'Smallest length of stay recorded, in days',
        _default: DISCHARGE_RULE_DEFAULTS.minimumLengthOfStay,
      },
    },
    launchers: {
      medicationsWorkspaceName: {
        _type: Type.String,
        _description: 'Workspace opened by "Prescribe drugs". Empty hides the button.',
        _default: DISCHARGE_LAUNCHER_DEFAULTS.medicationsWorkspaceName,
      },
      appointmentsWorkspaceName: {
        _type: Type.String,
        _description: 'Workspace opened by "Add appointments". Empty hides the button.',
        _default: DISCHARGE_LAUNCHER_DEFAULTS.appointmentsWorkspaceName,
      },
    },
    summary: {
      title: {
        _type: Type.String,
        _description: 'Heading of the printed discharge summary',
        _default: DISCHARGE_SUMMARY_DEFAULTS.title,
      },
      footerText: {
        _type: Type.String,
        _description: 'Footer on every page of the printed summary',
        _default: DISCHARGE_SUMMARY_DEFAULTS.footerText,
      },
      otherEncounterTypeUuids: {
        _type: Type.Array,
        _elements: { _type: Type.UUID },
        _description:
          'Other discharge encounter types shown as the discharge summary, besides the ward form (default: MATERNITYDISCHARGE, from the POC Maternity Discharge Form)',
        _default: DISCHARGE_SUMMARY_DEFAULTS.otherEncounterTypeUuids,
      },
      idIdentifierTypeUuids: {
        _type: Type.Array,
        _elements: { _type: Type.String },
        _description: 'Identifier types shown as "ID / birth certificate no."; the first one the patient has is used',
        _default: DISCHARGE_SUMMARY_DEFAULTS.idIdentifierTypeUuids,
      },
      shaIdentifierTypeUuid: {
        _type: Type.String,
        _description: 'Identifier type shown as the SHA membership number',
        _default: DISCHARGE_SUMMARY_DEFAULTS.shaIdentifierTypeUuid,
      },
      inpatientNumberIdentifierTypeUuid: {
        _type: Type.String,
        _description: 'Identifier type shown as the inpatient number',
        _default: DISCHARGE_SUMMARY_DEFAULTS.inpatientNumberIdentifierTypeUuid,
      },
      phoneAttributeTypeUuid: {
        _type: Type.String,
        _description: 'Person attribute type holding the patient phone number',
        _default: DISCHARGE_SUMMARY_DEFAULTS.phoneAttributeTypeUuid,
      },
      nextOfKinNameAttributeTypeUuid: {
        _type: Type.String,
        _description: 'Person attribute type holding the next of kin name',
        _default: DISCHARGE_SUMMARY_DEFAULTS.nextOfKinNameAttributeTypeUuid,
      },
      nextOfKinRelationshipAttributeTypeUuid: {
        _type: Type.String,
        _description: 'Person attribute type holding the next of kin relationship',
        _default: DISCHARGE_SUMMARY_DEFAULTS.nextOfKinRelationshipAttributeTypeUuid,
      },
      nextOfKinPhoneAttributeTypeUuid: {
        _type: Type.String,
        _description: 'Person attribute type holding the next of kin phone number',
        _default: DISCHARGE_SUMMARY_DEFAULTS.nextOfKinPhoneAttributeTypeUuid,
      },
      diagnosisCodeSourceUuids: {
        _type: Type.Array,
        _elements: { _type: Type.String },
        _description: 'Concept sources whose codes are printed against the diagnoses',
        _default: DISCHARGE_SUMMARY_DEFAULTS.diagnosisCodeSourceUuids,
      },
      diagnosisCodesLabel: {
        _type: Type.String,
        _description: 'Label for the diagnosis codes (match it to the sources above)',
        _default: DISCHARGE_SUMMARY_DEFAULTS.diagnosisCodesLabel,
      },
      dischargeMedicationWindowMinutes: {
        _type: Type.Number,
        _description:
          'Drug orders placed this many minutes before the summary was saved, or later, count as discharge medications',
        _default: DISCHARGE_SUMMARY_DEFAULTS.dischargeMedicationWindowMinutes,
      },
      procedureOrderTypeUuids: {
        _type: Type.Array,
        _elements: { _type: Type.UUID },
        _description:
          'Order types listed as procedures. Billing / service orders (e.g. SHA consultation) must not be added.',
        _default: DISCHARGE_SUMMARY_DEFAULTS.procedureOrderTypeUuids,
      },
      procedureOrderSubtypes: {
        _type: Type.Array,
        _elements: { _type: Type.String },
        _description: 'REST order subtypes listed as procedures (e.g. "procedureorder")',
        _default: DISCHARGE_SUMMARY_DEFAULTS.procedureOrderSubtypes,
      },
      doctorDesignationPattern: {
        _type: Type.String,
        _description: 'Regular expression; its first group is the designation in the licensed-provider label',
        _default: DISCHARGE_SUMMARY_DEFAULTS.doctorDesignationPattern,
      },
      doctorRegistrationNumberPattern: {
        _type: Type.String,
        _description:
          'Regular expression; its first group is the registration number (PUID) in the licensed-provider label',
        _default: DISCHARGE_SUMMARY_DEFAULTS.doctorRegistrationNumberPattern,
      },
      letterhead: {
        logoSrc: {
          _type: Type.String,
          _description: 'Left letterhead logo. Empty uses the global logo.src.',
          _default: DISCHARGE_SUMMARY_DEFAULTS.letterhead.logoSrc,
        },
        rightLogoSrc: {
          _type: Type.String,
          _description: 'Optional right letterhead logo (e.g. county or ministry emblem)',
          _default: DISCHARGE_SUMMARY_DEFAULTS.letterhead.rightLogoSrc,
        },
        headerLines: {
          _type: Type.Array,
          _elements: { _type: Type.String },
          _description: 'Lines above the facility name, e.g. "County Government of Uasin Gishu"',
          _default: DISCHARGE_SUMMARY_DEFAULTS.letterhead.headerLines,
        },
        contactLines: {
          _type: Type.Array,
          _elements: { _type: Type.String },
          _description: 'Lines below the facility name, e.g. postal address, telephone, email',
          _default: DISCHARGE_SUMMARY_DEFAULTS.letterhead.contactLines,
        },
      },
    },
  },
  logo: {
    src: {
      _type: Type.String,
      _default: '',
      _description: 'The path or URL to the logo image. If set to an empty string, the alt text will be used.',
      _validators: [validators.isUrl],
    },
    alt: {
      _type: Type.String,
      _default: '',
      _description:
        'The alternative text for the logo image, displayed when the image cannot be loaded or on hover. If not provided and src is empty, the default OpenMRS SVG sprite will be used.',
    },
  },
  country: {
    _type: Type.String,
    _description: 'The text that gets printed on the top right of the invoice, typically the name of the country',
    _default: 'Kenya',
  },
  defaultCurrency: {
    _type: Type.String,
    _description: 'The default currency for the application. Specify the currency code (e.g., KES, UGX, GBP).',
    _default: 'KES',
  },
  recurringBillableServiceTypeUuid: {
    _type: Type.UUID,
    _description: 'Recurring billable service type',
    _default: '72554264-e455-49c7-b2be-04cec26c1c1a',
  },
};

/** One SHR record-viewer category: a FHIR resource type plus its clinician-facing tab label. */
export interface ShrResourceTypeConfig {
  resourceType: string;
  label: string;
  /**
   * Optional: restrict this category to resources whose `category[].coding[].code`
   * includes this value (e.g. `"vital-signs"`, `"exam"`, `"laboratory"`). Lets one
   * FHIR `resourceType` be split across several tabs — `Observation` is every
   * kind of observation in FHIR, told apart only by this code.
   *
   * This list does **not** have to be exhaustive. Any category present in the
   * payload that no entry here claims still gets its own tab, labelled from the
   * data (see `buildCategories` in `shr-viewer/shr-categories.ts`) — so listing a
   * code here is about choosing its wording and position, not about making it
   * visible. `Observation.category` has a *preferred*, not required, binding in
   * FHIR R4, so an SHR can and does send codes outside the standard value set.
   *
   * An entry with no `categoryCode`, for a `resourceType` that some other entry
   * splits by category, holds only the resources carrying no category at all —
   * not "everything else". For a `resourceType` nothing splits, it holds every
   * resource of that type as usual.
   */
  categoryCode?: string;
}

export interface ConfigObject {
  // priorityConfigs: Array<PriorityConfig>;
  appointmentStatuses: Array<string>;
  // biometrics: BiometricsConfigObject;
  concepts: {
    defaultPriorityConceptUuid: string;
    defaultStatusConceptUuid: string;
    defaultTransitionStatus: string;
    diastolicBloodPressureUuid: string;
    emergencyPriorityConceptUuid: string;
    generalPatientNoteConceptUuid: string;
    heightUuid: string;
    historicalObsConceptUuid: Array<string>;
    oxygenSaturationUuid: string;
    pulseUuid: string;
    problemListConceptUuid: string;
    respiratoryRateUuid: string;
    systolicBloodPressureUuid: string;
    temperatureUuid: string;
    visitDiagnosesConceptUuid: string;
    weightUuid: string;
  };
  defaultInitialServiceQueue: string;
  contactAttributeType: string;
  customPatientChartUrl: string;
  defaultIdentifierTypes: Array<string>;
  dashboardTitle: {
    key: string;
    value: string;
  };
  // queueTables: TablesConfig;
  showRecommendedVisitTypeTab: boolean;
  visitQueueNumberAttributeUuid: string | null;
  visitTypeResourceUrl: string;
  subDomainUrl: string;
  etlBaseUrl: string;
  hieBaseUrl: string;
  claimsBaseUrl: string;
  claimsKey: string;
  registrationBillableServices: Array<string>;
  cashConsultationOrderTypeUuid: string;
  cashConsulationConceptUuid: string;
  shaConsultationOrderTypeUuid: string;
  shaInterventionSwitchingUuid: string;
  shaConsulationConceptUuid: string;
  outPatientCareSettingUuid: string;
  orderEncounterTypeUuid: string;
  // vitals: VitalsConfigObject;
  nonSHAPaymentModes: Array<string>;
  registrationServicequeues: Array<string>;
  consultationBillableServiceNames: Array<string>;
  maternityDischargeFormUuid: string;
  maternityDischargeEncounterTypeUuid: string;
  shaPaymentModes: ShaPaymentModes;
  cashPaymentModeUuid: string;
  mobileMoneyPaymentModeUuid: string;
  subBenefitCodesWithHiddenClaimWidget: Array<string>;
  startClaimVisitLocationAttributeUuid: string;
  autoRefreshIntervalSeconds: number;
  autoRefreshIdleMinutes: number;
  facilityRegistryCodeAttributeTypeUuid: string;
  pmfSchemeNames: Array<string>;
  shrResourceTypes: Array<ShrResourceTypeConfig>;
  electivePreauth: {
    encounterTypeUuid: string;
    clientRegistryIdentifierTypeUuid: string;
    encounterRoleUuid: string;
    plannedServiceObsConceptUuid: string;
  };
  emergencyConceptUuid: string;
  formEncounterTypes: {
    clinicalEncounterTypeUuid: Type.UUID;
    inpatientDischargeEncounterTypeUuid: Type.UUID;
    deathReportingEncounterTypeUuid: Type.UUID;
  };
  inpatientConsultationComments: {
    admissionInstructionsConceptUuid: string;
  };
  observationValueCodableConcepts: {
    deceasedUuid: Type.UUID;
  };
  formUuids: {
    deathReportingFormUuid: Type.UUID;
  };
  adt: AdtConfig;
  wardDischarge: WardDischargeConfig;
  logo: {
    src: string;
    alt: string;
  };
  country: string;
  defaultCurrency: string;
  recurringBillableServiceTypeUuid: string;
}

export interface AdtConfig {
  encounterTypes: {
    admit: string;
    bedAssignment: string;
    transferRequest: string;
    discharge: string;
    cancelAdmission: string;
  };
  concepts: {
    dispositionConstruct: string;
    patientDisposition: string;
    admitToHospital: string;
    admissionLocation: string;
    admissionToHospitalDecision: string;
    admissionDenied: string;
    transferOut: string;
    internalTransferLocation: string;
    clinicalNotes: string;
  };
  includeChildLocations: boolean;
  childLocationDepth: number;
  inpatientVisitTypeUuid: string;
  wardLocationTag: string;
  checkConfiguredUuids: boolean;
  discharged: {
    defaultDays: number;
    maxEncounters: number;
  };
}

export interface WardDischargeConfig {
  form: {
    useNativeForm: boolean;
    formUuid: string;
    encounterTypeUuid: string;
    encounterRoleUuid: string;
    formFieldNamespace: string;
    workspaceTitle: string;
  };
  fields: Record<DischargeFieldKey, DischargeFieldConfig>;
  visibilityRules: Array<DischargeVisibilityRule>;
  followUpForms: Array<DischargeFollowUpForm>;
  wardConceptByLocation: Array<{ locationUuid: string; wardConceptUuid: string }>;
  diagnoses: {
    primaryRank: number;
    secondaryRank: number;
    certainty: 'CONFIRMED' | 'PROVISIONAL';
    conceptSourceUuid: string;
    minimumPrimary: number;
    primaryFormFieldPath: string;
    secondaryFormFieldPath: string;
  };
  doctorSource: {
    endpointPath: string;
    valueKey: string;
    labelKey: string;
    providerUuidKey: string;
  };
  rules: {
    allowFutureDischarge: boolean;
    maxBackdateDays: number;
    lengthOfStayCountsAdmissionDay: boolean;
    minimumLengthOfStay: number;
  };
  launchers: {
    medicationsWorkspaceName: string;
    appointmentsWorkspaceName: string;
  };
  summary: typeof DISCHARGE_SUMMARY_DEFAULTS;
}

export interface ShaPaymentModes {
  sha: string;
  phcUhc: string;
  shif: string;
  pomsf: string;
}
