import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { type Bill } from '../types';

export async function fetchPatientBills(patientUuid: string): Promise<Bill[]> {
  const billUrl = `${restBaseUrl}/billing/bill?v=full&patientUuid=${patientUuid}`;
  const resp = await openmrsFetch<Bill>(billUrl);
  const result = await resp.json();
  return result.results ?? [];
}
