import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RecurringBillableServiceModal from './recurring-billable-service-modal.modal';
import { addRecurringBillableServiceToBill, createRecurringConsultationOrder, linkRecurringBillOrder, useRecurringBillableService } from './recurring-billable-service-modal.resource';
import { useProviderClaimPreview } from '../../billing-claims.resource';
import { usePreExistingIntervention } from '../../../claims/claims.resource';

jest.mock('@openmrs/esm-framework', () => ({
  showSnackbar: jest.fn(),
  useSession: () => ({ currentProvider: { uuid: 'provider' } }),
  useConfig: () => ({
    recurringBillableServiceTypeUuid: 'recurring', orderEncounterTypeUuid: 'encounter-type',
    outPatientCareSettingUuid: 'care-setting', shaConsultationOrderTypeUuid: 'consultation-type',
    cashConsultationOrderTypeUuid: 'cash-order-type', shaPaymentModes: { shif: 'shif-mode' },
    shaConsulationConceptUuid: 'sha-consultation', cashConsulationConceptUuid: 'cash-consultation',
  }),
}));
jest.mock('./recurring-billable-service-modal.resource', () => ({
  useRecurringBillableService: jest.fn(),
  createRecurringConsultationOrder: jest.fn(),
  addRecurringBillableServiceToBill: jest.fn(),
  linkRecurringBillOrder: jest.fn(),
}));
jest.mock('../../billing-claims.resource', () => ({ useProviderClaimPreview: jest.fn() }));
jest.mock('../../../claims/claims.resource', () => ({ usePreExistingIntervention: jest.fn() }));

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const intervention = { id: 'iv', intervention_code: 'IV-1', intervention_name: 'Inpatient', sub_benefit_code: 'BEN-1', workflow_state: 'ACTIVE' } as any;
const services = ['Bed', 'Meal'].map((name) => ({
  uuid: name, name, concept: { uuid: `${name}-concept` },
  servicePrices: [{ uuid: `${name}-price`, name: 'SHIF', price: 100, paymentMode: { uuid: 'shif-mode', name: 'SHIF' } }],
}));

function renderModal(closeModal = jest.fn(), onSuccess = jest.fn()) {
  return render(<RecurringBillableServiceModal billUuid="bill" patientUuid="patient" visitUuid="visit" locationUuid="location" consentToken="token" defaultPaymentModeName="SHIF" closeModal={closeModal} onSuccess={onSuccess} />);
}

describe('recurring service billing modal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useRecurringBillableService).mockReturnValue({ billableservices: services, isLoading: false, error: undefined, isValidating: false } as any);
    jest.mocked(useProviderClaimPreview).mockReturnValue({ claimVisit: { authorization_code: 'token', interventions: [intervention] }, isLoading: false, isValidating: false, error: undefined } as any);
    jest.mocked(usePreExistingIntervention).mockReturnValue({ preExistingInterventions: [], isLoadingPreExistingIntervention: false, error: undefined } as any);
    jest.mocked(createRecurringConsultationOrder).mockResolvedValue('ORD-1');
    jest.mocked(addRecurringBillableServiceToBill).mockResolvedValue({ data: { uuid: 'line-1' } } as any);
    jest.mocked(linkRecurringBillOrder).mockResolvedValue({ bill_uuid: 'bill' });
  });

  it('creates an order, line item and intervention link in order for each selected service', async () => {
    const user = userEvent.setup();
    const closeModal = jest.fn();
    renderModal(closeModal);
    const checkboxes = screen.getAllByRole('checkbox', { name: 'Bill' });
    await user.click(checkboxes[0]);
    await user.click(checkboxes[1]);
    await user.click(screen.getByRole('button', { name: 'Add bill items' }));
    await waitFor(() => expect(closeModal).toHaveBeenCalled());
    const orderCalls = jest.mocked(createRecurringConsultationOrder).mock.invocationCallOrder;
    const lineCalls = jest.mocked(addRecurringBillableServiceToBill).mock.invocationCallOrder;
    const linkCalls = jest.mocked(linkRecurringBillOrder).mock.invocationCallOrder;
    expect(orderCalls[0]).toBeLessThan(lineCalls[0]);
    expect(lineCalls[0]).toBeLessThan(linkCalls[0]);
    expect(linkCalls[0]).toBeLessThan(orderCalls[1]);
    expect(orderCalls[1]).toBeLessThan(lineCalls[1]);
    expect(lineCalls[1]).toBeLessThan(linkCalls[1]);
    expect(linkRecurringBillOrder).toHaveBeenCalledWith(expect.objectContaining({ intervention, orderNumber: 'ORD-1', lineItemUuid: 'line-1' }));
    expect(createRecurringConsultationOrder).toHaveBeenCalledWith(expect.objectContaining({ conceptUuid: 'Bed-concept' }));
  });

  it('uses the visit consultation concept when a selected service has no concept', async () => {
    const user = userEvent.setup();
    jest.mocked(useRecurringBillableService).mockReturnValue({
      billableservices: [{ ...services[0], concept: null }], isLoading: false, error: undefined, isValidating: false,
    } as any);
    const closeModal = jest.fn();
    renderModal(closeModal);
    await user.click(screen.getByRole('checkbox', { name: 'Bill' }));
    await user.click(screen.getByRole('button', { name: 'Add bill items' }));
    await waitFor(() => expect(closeModal).toHaveBeenCalled());
    expect(createRecurringConsultationOrder).toHaveBeenCalledWith(expect.objectContaining({
      conceptUuid: 'sha-consultation', orderTypeUuid: 'consultation-type',
    }));
  });

  it('allows an intervention without ACTIVE workflow status', async () => {
    const user = userEvent.setup();
    const nonActiveIntervention = { ...intervention, workflow_state: 'SUBMITTED' };
    const closeModal = jest.fn();
    jest.mocked(useProviderClaimPreview).mockReturnValue({ claimVisit: { authorization_code: 'token', interventions: [nonActiveIntervention] }, isLoading: false, isValidating: false, error: undefined } as any);
    renderModal(closeModal);

    expect(screen.queryByText('No intervention available')).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('checkbox', { name: 'Bill' })[0]);
    await user.click(screen.getByRole('button', { name: 'Add bill items' }));
    await waitFor(() => expect(closeModal).toHaveBeenCalled());
    expect(linkRecurringBillOrder).toHaveBeenCalledWith(expect.objectContaining({ intervention: nonActiveIntervention }));
  });

  it('loads claim interventions instead of reporting none while the claim is loading', () => {
    jest.mocked(useProviderClaimPreview).mockReturnValue({ claimVisit: undefined, isLoading: true, isValidating: true, error: undefined } as any);
    renderModal();
    expect(useProviderClaimPreview).toHaveBeenCalledWith('token', 'location');
    expect(screen.getByText('Loading claim interventions…')).toBeInTheDocument();
    expect(screen.queryByText('No intervention available')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add bill items' })).toBeDisabled();
  });

  it('does not use interventions from a different consent token', () => {
    jest.mocked(useProviderClaimPreview).mockReturnValue({ claimVisit: { authorization_code: 'different-token', interventions: [intervention] }, isLoading: false, isValidating: false, error: undefined } as any);
    renderModal();
    expect(screen.getByText('Unable to load interventions for this visit')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add bill items' })).toBeDisabled();
  });

  it('shows the claim-preview error returned in an HTTP 200 response', () => {
    jest.mocked(useProviderClaimPreview).mockReturnValue({ claimVisit: { error: 'Bad Request', message: "The facility can't preview this claim." }, isLoading: false, isValidating: false, error: undefined } as any);
    renderModal();
    expect(screen.getByText("The facility can't preview this claim.")).toBeInTheDocument();
    expect(screen.queryByText('No intervention available')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add bill items' })).toBeDisabled();
  });

  it('uses the existing bill order when the claim preview does not supply an intervention', async () => {
    const user = userEvent.setup();
    const existing = {
      id: 8, patient_uuid: 'patient', consent_token: 'token', line_item_uuid: 'existing-line',
      intervention_code: 'IV-1', sub_benefit_code: 'BEN-1', requires_preauth: true,
      normal_preauth: false, elective_preauth: true,
    };
    jest.mocked(useProviderClaimPreview).mockReturnValue({ claimVisit: { authorization_code: 'token', interventions: [] }, isLoading: false, isValidating: false, error: undefined } as any);
    jest.mocked(usePreExistingIntervention).mockReturnValue({ preExistingInterventions: [existing], isLoadingPreExistingIntervention: false, error: undefined } as any);
    const closeModal = jest.fn();
    render(<RecurringBillableServiceModal billUuid="bill" patientUuid="patient" visitUuid="visit" locationUuid="location" consentToken="token" existingInterventionLines={[{ lineItemUuid: 'existing-line', interventionCode: 'IV-1' }]} defaultPaymentModeName="SHIF" closeModal={closeModal} />);
    expect(screen.queryByText('No intervention available')).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('checkbox', { name: 'Bill' })[0]);
    await user.click(screen.getByRole('button', { name: 'Add bill items' }));
    await waitFor(() => expect(closeModal).toHaveBeenCalled());
    expect(linkRecurringBillOrder).toHaveBeenCalledWith(expect.objectContaining({
      intervention: expect.objectContaining({ intervention_code: 'IV-1', sub_benefit_code: 'BEN-1', elective_preauth: true }),
    }));
  });

  it.each([
    { patient_uuid: 'other', consent_token: 'token', line_item_uuid: 'existing-line' },
    { patient_uuid: 'patient', consent_token: 'other', line_item_uuid: 'existing-line' },
    { patient_uuid: 'patient', consent_token: 'token', line_item_uuid: 'other-line' },
  ])('does not reuse a bill order belonging to a different patient, token, or line', (identity) => {
    jest.mocked(useProviderClaimPreview).mockReturnValue({ claimVisit: { authorization_code: 'token', interventions: [] }, isLoading: false, isValidating: false, error: undefined } as any);
    jest.mocked(usePreExistingIntervention).mockReturnValue({ preExistingInterventions: [{ ...identity, id: 1, intervention_code: 'IV-1', sub_benefit_code: 'BEN-1' }], isLoadingPreExistingIntervention: false, error: undefined } as any);
    render(<RecurringBillableServiceModal billUuid="bill" patientUuid="patient" visitUuid="visit" locationUuid="location" consentToken="token" existingInterventionLines={[{ lineItemUuid: 'existing-line', interventionCode: 'IV-1' }]} defaultPaymentModeName="SHIF" closeModal={jest.fn()} />);
    expect(screen.getByText('No intervention available')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add bill items' })).toBeDisabled();
  });

  it('stops and blocks retry after a bill-order failure', async () => {
    const user = userEvent.setup();
    jest.mocked(linkRecurringBillOrder).mockRejectedValue(new Error('HIE unavailable'));
    const closeModal = jest.fn();
    renderModal(closeModal);
    await user.click(screen.getAllByRole('checkbox', { name: 'Bill' })[0]);
    await user.click(screen.getByRole('button', { name: 'Add bill items' }));
    expect(await screen.findByText(/Orders or bill items may have been created/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add bill items' })).toBeDisabled();
    expect(closeModal).not.toHaveBeenCalled();
  });
});
