import { openmrsFetch } from '@openmrs/esm-framework';
import { createOrderEncounter, getOrder } from '../../../shared/services/encounters.resource';
import { createOrderBillInHie } from '../../../shared/services/billing.resource';
import { type VisitIntervention } from '../../dashboard/v3/types';
import { addRecurringBillableServiceToBill, createRecurringConsultationOrder, linkRecurringBillOrder } from './recurring-billable-service-modal.resource';

jest.mock('@openmrs/esm-framework', () => ({ restBaseUrl: '/ws/rest/v1', openmrsFetch: jest.fn(), useSession: jest.fn() }));
jest.mock('../../../shared/services/encounters.resource', () => ({ createOrderEncounter: jest.fn(), getOrder: jest.fn() }));
jest.mock('../../../shared/services/billing.resource', () => ({ createOrderBillInHie: jest.fn() }));

describe('recurring service billing resources', () => {
  beforeEach(() => jest.clearAllMocks());

  it('creates an order for the recurring service concept using the consultation order type', async () => {
    jest.mocked(createOrderEncounter).mockResolvedValue({ orders: [{ uuid: 'order-uuid' }] } as any);
    jest.mocked(getOrder).mockResolvedValue({ orderNumber: 'ORD-1' } as any);

    const result = await createRecurringConsultationOrder({
      patientUuid: 'patient', visitUuid: 'visit', locationUuid: 'location', providerUuid: 'provider',
      encounterTypeUuid: 'encounter-type', careSettingUuid: 'care-setting', conceptUuid: 'bed-concept',
      orderTypeUuid: 'consultation-type',
    });

    expect(result).toBe('ORD-1');
    expect(createOrderEncounter).toHaveBeenCalledWith(expect.objectContaining({
      patient: 'patient', visit: 'visit', orders: [expect.objectContaining({ concept: 'bed-concept', orderType: { uuid: 'consultation-type' } })],
    }));
    expect(getOrder).toHaveBeenCalledWith('order-uuid');
  });

  it('creates a line item with the correct payment status', () => {
    addRecurringBillableServiceToBill('bill', 'price', 2, 0);
    expect(openmrsFetch).toHaveBeenCalledWith('/ws/rest/v1/billing/bill/bill/lineItem', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ priceUuid: 'price', quantity: 2, status: 'PAID' }),
    }));
    addRecurringBillableServiceToBill('bill', 'price', 3, 100);
    expect(openmrsFetch).toHaveBeenLastCalledWith('/ws/rest/v1/billing/bill/bill/lineItem', expect.objectContaining({
      body: JSON.stringify({ priceUuid: 'price', quantity: 3, status: 'PENDING' }),
    }));
  });

  it('links the line item to the selected inpatient intervention', () => {
    const intervention = {
      intervention_code: 'intervention', sub_benefit_code: 'benefit', needs_preauth: false,
      applicable_document_types: [],
    } as VisitIntervention;
    linkRecurringBillOrder({ billUuid: 'bill', patientUuid: 'patient', orderNumber: 'ORD-1', lineItemUuid: 'line', consentToken: 'token', intervention });
    expect(createOrderBillInHie).toHaveBeenCalledWith(expect.objectContaining({
      bill_uuid: 'bill', patient_uuid: 'patient', order_no: 'ORD-1', line_item_uuid: 'line',
      consent_token: 'token', intervention_code: 'intervention', sub_benefit_code: 'benefit', service_type: 'INPATIENT',
    }));
  });
});
