import { Type, validator, validators } from '@openmrs/esm-framework';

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
      _default: '5085AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    diastolicBloodPressureUuid: {
      _type: Type.ConceptUuid,
      _default: '5086AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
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
      _default: '5092AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    pulseUuid: {
      _type: Type.ConceptUuid,
      _default: '5087AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    problemListConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '1284AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    respiratoryRateUuid: {
      _type: Type.ConceptUuid,
      _default: '5242AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    temperatureUuid: {
      _type: Type.ConceptUuid,
      _default: '5088AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    visitDiagnosesConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '159947AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    },
    weightUuid: {
      _type: Type.ConceptUuid,
      _default: '5089AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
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
      _description:
        'Admission instructions concept',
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
  }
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

export type Config = {
  casualGreeting: boolean;
  whoToGreet: Array<string>;
};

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
  logo: {
    src: string;
    alt: string;
  };
  country: string;
  defaultCurrency: string;
  recurringBillableServiceTypeUuid: string;
}

export interface ShaPaymentModes {
  sha: string;
  phcUhc: string;
  shif: string;
  pomsf: string;
}

const queueEntryActions = ['move', 'call', 'edit', 'transition', 'signOff', 'remove', 'delete', 'undo'] as const;
export type QueueEntryAction = (typeof queueEntryActions)[number];
