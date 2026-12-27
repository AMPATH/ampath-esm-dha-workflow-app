import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useConfig, useSession, useVisit } from '@openmrs/esm-framework';
import CreateOrderBillForm from './create-order-bill-form.workspace';
import * as resources from './create-order-bill-form.resource';
import { fetchEmergencyInterventions, fetchEmergencyProtocals } from '../../../registry/emergency/emergency.resource';
import { VisitTypeUuids } from '../../../shared/constants/visit-types';
import { IdentifierTypesUuids } from '../../../resources/identifier-types';
import { getPaymentMode } from '../../../shared/services/claims.resource';

jest.mock('@openmrs/esm-framework', () => ({
  useConfig: jest.fn(), useSession: jest.fn(), useVisit: jest.fn(),
  useLayoutType: () => 'desktop', useDebounce: (value) => value,
  showSnackbar: jest.fn(),
  ExtensionSlot: () => <div data-testid="claims-slot" />,
  Workspace2: ({ children }) => <div>{children}</div>,
  ResponsiveWrapper: ({ children }) => <div>{children}</div>,
}));
jest.mock('./create-order-bill-form.resource', () => ({
  useActiveVisitBills: jest.fn(), usePatientIdentifiers: jest.fn(), useCashPoint: jest.fn(),
  useDrugFormulations: jest.fn(), useOrderBillableItems: jest.fn(), useInventoryBatches: jest.fn(),
  useLocationAttributes: jest.fn(), createPatientBill: jest.fn(), createBillLineItem: jest.fn(),
  createOrderBillInHie: jest.fn(), removePatientBill: jest.fn(),
}));
jest.mock('../../../registry/emergency/emergency.resource', () => ({
  fetchEmergencyInterventions: jest.fn(), fetchEmergencyProtocals: jest.fn(),
}));
jest.mock('../../../shared/services/claims.resource', () => ({
  getConsentToken: () => 'consent-1', getPaymentMode: jest.fn(), getServiceType: () => 'OUTPATIENT',
}));
jest.mock('../../../registry/eligibility/eliigibility-tags/eligibility-tags', () => () => null);
jest.mock('../../../registry/modal/send-to-triage/send-to-queue.modal', () => () => null);

const billableItem = {
  uuid: 'service-1', name: 'Service', concept: { uuid: 'concept-1' },
  servicePrices: [
    { uuid: 'price-sha', name: 'SHA', price: 100, paymentMode: { uuid: 'sha', name: 'SHA' } },
    { uuid: 'price-phc', name: 'PHC/UHC', price: 100, paymentMode: { uuid: 'phc', name: 'PHC/UHC' } },
    { uuid: 'price-shif', name: 'SHIF', price: 100, paymentMode: { uuid: 'shif', name: 'SHIF' } },
    { uuid: 'price-pomsf', name: 'POMSF', price: 100, paymentMode: { uuid: 'pomsf', name: 'POMSF' } },
    { uuid: 'price-cash', name: 'Cash', price: 50, paymentMode: { uuid: 'cash', name: 'Cash' } },
  ],
};
const order = { orderNumber: 'ORD-1', display: 'Service order', patient: { uuid: 'patient-1' }, concept: { uuid: 'concept-1' } };

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getPaymentMode).mockReturnValue('sha');
  jest.mocked(useConfig).mockReturnValue({ shaPaymentModes: { sha: 'sha', phcUhc: 'phc', shif: 'shif', pomsf: 'pomsf' }, nonSHAPaymentModes: ['cash'], consultationBillableServiceNames: [], startClaimVisitLocationAttributeUuid: 'claim' } as any);
  jest.mocked(useSession).mockReturnValue({ sessionLocation: { uuid: 'location-1' } } as any);
  jest.mocked(useVisit).mockReturnValue({ activeVisit: { uuid: 'visit-1', visitType: { uuid: VisitTypeUuids.EMERGENCY_VISIT_TYPE_UUID } } } as any);
  jest.mocked(resources.useActiveVisitBills).mockReturnValue({ currentDayBills: [] } as any);
  jest.mocked(resources.usePatientIdentifiers).mockReturnValue({ identifiers: [{ identifier: 'CR-1', identifierType: { uuid: IdentifierTypesUuids.CLIENT_REGISTRY_NO_UUID } }] } as any);
  jest.mocked(resources.useCashPoint).mockReturnValue({ cashPoints: [{ uuid: 'cashpoint-1', name: 'Cashpoint' }] } as any);
  jest.mocked(resources.useDrugFormulations).mockReturnValue({ drugFormulations: [] } as any);
  jest.mocked(resources.useOrderBillableItems).mockReturnValue({ lineItems: [billableItem] } as any);
  jest.mocked(resources.useInventoryBatches).mockReturnValue({} as any);
  jest.mocked(resources.useLocationAttributes).mockReturnValue({ locationAttributes: [] } as any);
  jest.mocked(resources.createPatientBill).mockResolvedValue({ data: { uuid: 'bill-1', lineItems: [{ uuid: 'line-1' }] } } as any);
  jest.mocked(resources.createOrderBillInHie).mockResolvedValue({} as any);
  jest.mocked(fetchEmergencyInterventions).mockResolvedValue({ results: [{ code: 'I-1', name: 'Emergency care' }] });
  jest.mocked(fetchEmergencyProtocals).mockResolvedValue({ results: [{ protocolCode: 'P-1', name: 'Protocol one' }] });
});

function renderWorkspace(workspaceProps: Record<string, unknown> = {}) {
  return render(
    <CreateOrderBillForm
      closeWorkspace={jest.fn()}
      workspaceProps={{ order, quantity: 1, mutated: jest.fn(), serviceTypeUuid: 'type', ...workspaceProps } as any}
    />,
  );
}

it.each([
  ['SHA', 'sha'],
  ['PHC/UHC', 'phc'],
  ['SHIF', 'shif'],
  ['POMSF', 'pomsf'],
])('requires an emergency protocol and saves the intervention for %s', async (_name, mode) => {
  renderWorkspace();
  await screen.findByLabelText('Select service price *');
  fireEvent.change(screen.getByLabelText('Select service price *'), { target: { value: `service-1#price-${mode}#${mode}` } });
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
  expect(screen.queryByTestId('claims-slot')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save & close' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Emergency intervention *'), { target: { value: 'I-1' } });
  await screen.findByRole('option', { name: 'Protocol one (P-1)' });
  expect(screen.getByRole('button', { name: 'Save & close' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Protocol *'), { target: { value: 'P-1' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save & close' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Save & close' }));
  await waitFor(() => expect(resources.createOrderBillInHie).toHaveBeenCalledWith(expect.objectContaining({
    bill_uuid: 'bill-1', line_item_uuid: 'line-1', intervention_code: 'I-1', protocal_code: 'P-1', service_type: 'EMERGENCY', consent_token: 'consent-1',
  })));
});

it('does not attach emergency claim fields to cash bills', async () => {
  renderWorkspace();
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
  fireEvent.change(screen.getByLabelText('Select service price *'), { target: { value: 'service-1#price-cash#cash' } });
  await waitFor(() => expect(screen.queryByLabelText('Emergency intervention *')).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Save & close' }));
  await waitFor(() => expect(resources.createOrderBillInHie).toHaveBeenCalledWith({ bill_uuid: 'bill-1', order_no: 'ORD-1', line_item_uuid: 'line-1', patient_uuid: 'patient-1' }));
});

it('keeps the normal SHA claims selector for outpatient visits', async () => {
  jest.mocked(useVisit).mockReturnValue({ activeVisit: { uuid: 'visit-1', visitType: { uuid: VisitTypeUuids.OPD_VISIT_TYPE_UUID } } } as any);
  renderWorkspace();
  await screen.findByTestId('claims-slot');
  expect(fetchEmergencyInterventions).not.toHaveBeenCalled();
});

it('automatically displays emergency selectors for the visit POMSF price', async () => {
  jest.mocked(getPaymentMode).mockReturnValue('pomsf');
  renderWorkspace();
  await waitFor(() => expect(screen.getByLabelText('Select service price *')).toHaveValue('service-1#price-pomsf#pomsf'));
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
});

it('initializes the selected price after billable service prices load', async () => {
  jest.mocked(getPaymentMode).mockReturnValue('pomsf');
  jest.mocked(resources.useOrderBillableItems).mockReturnValue({ lineItems: [{ ...billableItem, servicePrices: [] }] } as any);
  const { rerender } = renderWorkspace();
  await screen.findByText('No service price has been configured for this order.');
  jest.mocked(resources.useOrderBillableItems).mockReturnValue({ lineItems: [billableItem] } as any);
  rerender(<CreateOrderBillForm closeWorkspace={jest.fn()} workspaceProps={{ order, quantity: 1, mutated: jest.fn(), serviceTypeUuid: 'type' } as any} />);
  await waitFor(() => expect(screen.getByLabelText('Select service price *')).toHaveValue('service-1#price-pomsf#pomsf'));
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
});

it('does not show a price as selected when the visit payment mode has no matching price', async () => {
  jest.mocked(getPaymentMode).mockReturnValue('missing-mode');
  renderWorkspace();
  const price = await screen.findByLabelText('Select service price *');
  await waitFor(() => expect(price).toHaveValue(''));
  expect(screen.getByRole('button', { name: 'Save & close' })).toBeDisabled();
  fireEvent.change(price, { target: { value: 'service-1#price-pomsf#pomsf' } });
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
});

it('clears a stale price when the billable item changes', async () => {
  const secondItem = { uuid: 'service-2', name: 'Other service', concept: { uuid: 'other' }, servicePrices: [billableItem.servicePrices[4]] };
  jest.mocked(resources.useOrderBillableItems).mockReturnValue({ lineItems: [billableItem, secondItem] } as any);
  renderWorkspace();
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
  fireEvent.change(screen.getByPlaceholderText('Search billable item'), { target: { value: 'Other' } });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Other service' }));
  await waitFor(() => expect(screen.getByLabelText('Select service price *')).toHaveValue(''));
  expect(screen.queryByLabelText('Emergency intervention *')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save & close' })).toBeDisabled();
});

it('adds prescription fields to emergency SHA drug bills', async () => {
  const drugOrder = { ...order, drug: { uuid: 'drug-1', display: 'Test drug' } };
  jest.mocked(resources.useOrderBillableItems).mockReturnValue({
    lineItems: [{
      ...billableItem,
      drug: { uuid: 'drug-1' },
      drugPrices: billableItem.servicePrices,
    }],
  } as any);
  jest.mocked(resources.useInventoryBatches).mockReturnValue({
    drugBatches: { lots: [{ name: 'LOT-1', quantity: 10, expiration_date: '2027-01-01' }] },
  } as any);

  renderWorkspace({ order: drugOrder, servicePointName: 'PHARMACY' });
  await screen.findByLabelText('Select service price *');
  fireEvent.change(screen.getByLabelText('Select service price *'), {
    target: { value: 'service-1#price-sha#sha' },
  });
  fireEvent.change(screen.getByLabelText('Select batch *'), { target: { value: 'LOT-1' } });
  fireEvent.change(await screen.findByLabelText('Emergency intervention *'), { target: { value: 'I-1' } });
  fireEvent.change(await screen.findByLabelText('Protocol *'), { target: { value: 'P-1' } });

  await waitFor(() => expect(screen.getByRole('button', { name: 'Save & close' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Save & close' }));

  await waitFor(() =>
    expect(resources.createOrderBillInHie).toHaveBeenCalledWith(
      expect.objectContaining({
        intervention_code: 'I-1',
        protocal_code: 'P-1',
        prescription_status: true,
        dispense_status: true,
      }),
    ),
  );
});