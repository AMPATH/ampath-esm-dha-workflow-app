export interface ConceptName {
  uuid: string;
  display: string;
  resourceVersion: string;
}

export interface ServiceType {
  uuid: string;
  display: string;
  name: ConceptName;
  resourceVersion: string;
}

export interface PaymentMode {
  uuid: string;
  name: string;
  resourceVersion: string;
}

export interface ServicePrice {
  uuid: string;
  display: string;
  name: string;
  price: number;
  paymentMode: PaymentMode;
  resourceVersion: string;
}

export interface BillableService {
  uuid: string;
  display: string;
  name: string;
  serviceType: ServiceType;
  concept?: { uuid: string } | null;
  servicePrices: ServicePrice[];
  resourceVersion: string;
}

export interface RecurringIntervention {
  id: string;
  intervention_code: string;
  intervention_name?: string;
  sub_benefit_code: string;
  needs_preauth?: boolean;
  normal_preauth?: boolean;
  elective_preauth?: boolean;
  requires_surgical_preauth?: boolean;
  requires_renal_preauth?: boolean;
  requires_oncology_preauth?: boolean;
  requires_radiology_preauth?: boolean;
  requires_optical_preauth?: boolean;
  applicable_document_types?: string[];
  required_preauth_document_types?: unknown;
}