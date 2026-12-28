import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddClaimLineModal from './add-claim-line.modal';
import { addClaimItem, fetchProviderClaimPreview } from '../../../../../billing-claims.resource';
import { showSnackbar } from '@openmrs/esm-framework';
import { fetchShaInterventionByCode } from '../../../../../../claims/claims.resource';
import { addEmergencyProtocal } from '../../../../../../registry/emergency/emergency.resource';

jest.mock('@openmrs/esm-framework', () => ({ showSnackbar: jest.fn() }));
jest.mock('../../../../../billing-claims.resource', () => ({ addClaimItem: jest.fn(), fetchProviderClaimPreview: jest.fn() }));
jest.mock('../../../../../../claims/claims.resource', () => ({ fetchShaInterventionByCode: jest.fn() }));
jest.mock('../../../../../../registry/emergency/emergency.resource', () => ({ addEmergencyProtocal: jest.fn() }));

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const billItem = {
  intervention_code: 'SHA-12-020',
  item_price: 400,
  item_quantity: 3,
  order_no: 'ORD-1',
  cr_no: 'CR-1',
  service_type: 'INPATIENT',
} as any;
const visitIntervention = {
  intervention_code: 'SHA-12-020',
  intervention_payment_mechanism: 'CASE BASED',
  sub_benefit_code: 'SHA-12-SC-01',
} as any;

function renderModal(overrides: Record<string, unknown> = {}) {
  return render(
    <AddClaimLineModal
      open
      onClose={jest.fn()}
      onSuccess={jest.fn()}
      billItem={billItem}
      locationUuid="location"
      consentToken="token"
      memberNumber="member"
      visitIntervention={visitIntervention}
      {...overrides}
    />,
  );
}

describe('AddClaimLineModal', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(addClaimItem).mockResolvedValue({} as any);
    jest.mocked(addEmergencyProtocal).mockResolvedValue({} as any);
    jest.mocked(fetchProviderClaimPreview).mockResolvedValue({ authorization_code: 'token', invoices: [{ lines: [] }] } as any);
  });

  it('uses the overall tariff directly from the claim visit when provided', async () => {
    renderModal({ visitIntervention: { ...visitIntervention, intervention_overall_tariff: '10000' } });
    expect(await screen.findByDisplayValue('10000')).toHaveAttribute('readonly');
    expect(screen.getByText('Overall tariff of Ksh 10000 will be used for this claim line.')).toBeInTheDocument();
    expect(screen.getByLabelText('Quantity')).toHaveValue('1');
    fireEvent.click(screen.getByRole('button', { name: 'Add Claim Line' }));
    await waitFor(() => expect(addClaimItem).toHaveBeenCalledWith(expect.objectContaining({ unitPrice: '10000', quantity: '1' })));
    expect(fetchShaInterventionByCode).not.toHaveBeenCalled();
  });

  it('uses the overall tariff as the whole case-based claim line amount', async () => {
    jest.mocked(fetchShaInterventionByCode).mockResolvedValue({ paymentMechanism: 'CASE_BASED', overallTariff: '10650.00' } as any);
    renderModal();

    expect(await screen.findByDisplayValue('10650.00')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Quantity')).toHaveValue('1');
    expect(fetchShaInterventionByCode).toHaveBeenCalledWith('member', 'location', 'SHA-12-020', 'SHA-12-SC-01');
    fireEvent.click(screen.getByRole('button', { name: 'Add Claim Line' }));
    await waitFor(() => expect(addClaimItem).toHaveBeenCalledWith({
      consentToken: 'token', interventionCode: 'SHA-12-020', unitPrice: '10650.00', quantity: '1',
      locationUuid: 'location', orderNo: 'ORD-1',
      prescriptionStatus: 'NOT ISSUED', dispenseStatus: 'NOT APPLICABLE',
    }));
  });

  it('keeps the existing price and quantity for capitation interventions', async () => {
    renderModal({ visitIntervention: { ...visitIntervention, intervention_payment_mechanism: 'CAPITATION' } });
    fireEvent.change(screen.getByLabelText('Unit Price (Ksh)'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Claim Line' }));
    await waitFor(() => expect(addClaimItem).toHaveBeenCalledWith(expect.objectContaining({ unitPrice: '500', quantity: '3' })));
    expect(fetchShaInterventionByCode).not.toHaveBeenCalled();
  });

  it('looks up the mechanism when the visit intervention is unavailable', async () => {
    jest.mocked(fetchShaInterventionByCode).mockResolvedValue({ paymentMechanism: 'CASE BASED', overallTariff: '900' } as any);
    renderModal({ visitIntervention: undefined });
    expect(await screen.findByDisplayValue('900')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Quantity')).toHaveValue('1');
  });

  it('blocks submission and permits retry when the tariff is missing', async () => {
    jest.mocked(fetchShaInterventionByCode)
      .mockResolvedValueOnce({ paymentMechanism: 'CASE BASED', overallTariff: '' } as any)
      .mockResolvedValueOnce({ paymentMechanism: 'CASE BASED', overallTariff: '500' } as any);
    renderModal();
    expect(await screen.findByText('Unable to verify intervention tariff')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Claim Line' })).toBeDisabled();
    expect(addClaimItem).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByDisplayValue('500')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Claim Line' })).toBeEnabled();
  });

  it('does not alter emergency protocol amounts', async () => {
    renderModal({ billItem: { ...billItem, service_type: 'EMERGENCY', protocal_code: 'P-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Protocol' }));
    await waitFor(() => expect(addEmergencyProtocal).toHaveBeenCalledWith(expect.objectContaining({ unitPrice: 400, quantity: 3 })));
    expect(fetchShaInterventionByCode).not.toHaveBeenCalled();
    expect(fetchProviderClaimPreview).not.toHaveBeenCalled();
  });

  it('blocks a duplicate case-based line found in the latest claim preview', async () => {
    jest.mocked(fetchProviderClaimPreview).mockResolvedValue({
      authorization_code: 'token',
      invoices: [{ lines: [] }, { lines: [{ intervention_code: ' sha-12-020 ', is_active: true }] }],
    } as any);
    const onSuccess = jest.fn();
    renderModal({ visitIntervention: { ...visitIntervention, intervention_overall_tariff: '10000' }, onSuccess });
    fireEvent.click(await screen.findByRole('button', { name: 'Add Claim Line' }));
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ title: 'Case-based intervention already claimed' })));
    expect(addClaimItem).not.toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalled();
  });

  it('does not block a case-based line for an inactive, returned, cancelled or different line', async () => {
    jest.mocked(fetchProviderClaimPreview).mockResolvedValue({ invoices: [{ lines: [
      { intervention_code: 'SHA-12-020', is_active: false },
      { intervention_code: 'SHA-12-020', is_active: true, is_return: true },
      { intervention_code: 'SHA-12-020', is_active: true, is_cancellation: true },
      { intervention_code: 'OTHER', is_active: true },
    ] }] } as any);
    renderModal({ visitIntervention: { ...visitIntervention, intervention_overall_tariff: '10000' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Add Claim Line' }));
    await waitFor(() => expect(addClaimItem).toHaveBeenCalled());
  });

  it('blocks case-based submission if the latest claim lines cannot be verified', async () => {
    jest.mocked(fetchProviderClaimPreview).mockRejectedValue(new Error('Preview unavailable'));
    renderModal({ visitIntervention: { ...visitIntervention, intervention_overall_tariff: '10000' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Add Claim Line' }));
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ subtitle: 'Preview unavailable' })));
    expect(addClaimItem).not.toHaveBeenCalled();
  });

  it('rejects a claim preview without invoice lines', async () => {
    jest.mocked(fetchProviderClaimPreview).mockResolvedValue({ invoices: [{ id: 'invoice' }] } as any);
    renderModal({ visitIntervention: { ...visitIntervention, intervention_overall_tariff: '10000' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Add Claim Line' }));
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      subtitle: 'Unable to verify existing claim lines. Please refresh the claim and retry.',
    })));
    expect(addClaimItem).not.toHaveBeenCalled();
  });
});