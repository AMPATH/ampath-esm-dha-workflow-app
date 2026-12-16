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
  servicePrices: ServicePrice[];
  resourceVersion: string;
}