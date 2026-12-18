import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import BillDetails from './bill-details';
import AddClaimLineModal from '../modals/add-claim-line/add-claim-line.modal';
import { getClientEligibityStatus } from '../../../../../shared/services/eligibility.resource';

jest.mock('@openmrs/esm-framework', () => ({
  ExtensionSlot: () => null,
  formatDate: jest.fn(), parseDate: jest.fn(), showSnackbar: jest.fn(),
  useConfig: () => ({ recurringBillableServiceTypeUuid: 'recurring' }),
}));
jest.mock('../../../../billing-claims.resource', () => ({
  useInvalidatePatientBillDetails: () => jest.fn(),
  useInvalidateProviderClaimPreview: () => jest.fn(),
}));
jest.mock('../../../../../shared/services/eligibility.resource', () => ({ getClientEligibityStatus: jest.fn() }));
jest.mock('../../../../../claims/claims.resource', () => ({ fetchPomsfBalance: jest.fn() }));
jest.mock('../../../../modals/recurring-billable-service-modal/recurring-billable-service-modal.resource', () => ({
  useRecurringBillableService: () => ({ billableservices: [{ name: 'Bed' }, { name: 'Meal' }] }),
}));
jest.mock('../modals/bill-item-payment/bill-item-payment.modal', () => () => null);
jest.mock('../modals/add-claim-line/add-claim-line.modal', () => jest.fn(() => null));
jest.mock('../visit-diagnosis-details/visit-diagnosis-details.component', () => () => null);
jest.mock('../modals/pomsf/set-effective-pomsf-coverage.component', () => () => null);

const makeBill = (name: string, interventionCode: string, id: string, hasClaimLine = 0) => ({
  billable_service: name, intervention_code: interventionCode, cashier_bill_line_item_uuid: id,
  patient_uuid: 'patient', bill_uuid: 'bill', service_type: 'INPATIENT', payment_scheme: 'POMSF',
  has_claim_line: hasClaimLine, item_quantity: 1, item_total_price: 100,
} as any);

function renderBills(workflowState = 'DRAFT') {
  render(<BillDetails
    patientBillDetails={[
      makeBill('Bed', 'IV-1', 'bed'),
      makeBill('Consultation', 'IV-1', 'consultation'),
      makeBill('Meal', '', 'meal'),
      makeBill('Other', 'IV-1', 'other', 1),
    ]}
    patientPayments={[]} amrsVisitDiagnosis={[]} consentToken="token" locationUuid="location"
    claimsVisit={{ member_number: 'member', workflow_state: workflowState } as any}
    billUuid="bill" patientUuid="patient" visitUuid="visit" isInpatientVisit
  />);
}

describe('POMSF bill claim actions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('enables claim actions for recurring and non-recurring rows with their own intervention', async () => {
    jest.mocked(getClientEligibityStatus).mockResolvedValue({ schemes: [
      { schemeName: 'POMSF', coverage: { status: '1' } },
    ] } as any);
    renderBills();
    const bed = screen.getByText('Bed').closest('tr');
    expect(await within(bed).findByRole('button', { name: 'Add Claim Line' })).toBeInTheDocument();
    expect(within(screen.getByText('Consultation').closest('tr')).getByRole('button', { name: 'Add Claim Line' })).toBeInTheDocument();
    // Meal may display the reference intervention, but it does not own one.
    expect(within(screen.getByText('Meal').closest('tr')).queryByRole('button', { name: 'Add Claim Line' })).not.toBeInTheDocument();
    expect(within(screen.getByText('Other').closest('tr')).queryByRole('button', { name: 'Add Claim Line' })).not.toBeInTheDocument();
  });

  it('does not expose recurring claim actions when POMSF coverage is inactive', async () => {
    jest.mocked(getClientEligibityStatus).mockResolvedValue({ schemes: [
      { schemeName: 'POMSF', coverage: { status: '0' } },
    ] } as any);
    renderBills();
    expect(await screen.findByRole('button', { name: 'Add Claim Line' })).toBeInTheDocument();
    expect(within(screen.getByText('Bed').closest('tr')).queryByRole('button', { name: 'Add Claim Line' })).not.toBeInTheDocument();
  });

  it('does not permit adding a claim line to a submitted claim', async () => {
    jest.mocked(getClientEligibityStatus).mockResolvedValue({ schemes: [
      { schemeName: 'POMSF', coverage: { status: '1' } },
    ] } as any);
    renderBills('SUBMITTED');
    expect(await within(screen.getByText('Bed').closest('tr')).findByText('Submitted')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Claim Line' })).not.toBeInTheDocument();
  });

  it('passes the matching intervention and member to the claim line modal', async () => {
    jest.mocked(getClientEligibityStatus).mockResolvedValue({ schemes: [] } as any);
    const intervention = {
      intervention_code: 'IV-1',
      intervention_payment_mechanism: 'CASE BASED',
      intervention_overall_tariff: '10000',
    };
    render(<BillDetails
      patientBillDetails={[makeBill('Consultation', 'IV-1', 'consultation')]}
      patientPayments={[]} amrsVisitDiagnosis={[]} consentToken="token" locationUuid="location"
      claimsVisit={{ member_number: 'member', workflow_state: 'DRAFT', interventions: [
        { intervention_code: 'OTHER', intervention_overall_tariff: '20000' }, intervention,
      ] } as any}
      billUuid="bill" patientUuid="patient" visitUuid="visit" isInpatientVisit
    />);

    fireEvent.click(screen.getByRole('button', { name: 'Add Claim Line' }));
    expect(jest.mocked(AddClaimLineModal)).toHaveBeenLastCalledWith(
      expect.objectContaining({ visitIntervention: intervention, memberNumber: 'member' }),
      expect.anything(),
    );
  });

  it('hides the action only for a case-based intervention with an active matching claim line', () => {
    jest.mocked(getClientEligibityStatus).mockResolvedValue({ schemes: [] } as any);
    render(<BillDetails
      patientBillDetails={[
        makeBill('Duplicate', 'sha-08-005', '1'),
        makeBill('New case', 'SHA-08-006', '2'),
        makeBill('Capitation', 'SHA-12-020', '3'),
        makeBill('Inactive case', 'SHA-08-007', '4'),
      ]}
      patientPayments={[]} amrsVisitDiagnosis={[]} consentToken="token" locationUuid="location"
      claimsVisit={{ member_number: 'member', workflow_state: 'DRAFT', interventions: [
        { intervention_code: 'SHA-08-005', intervention_payment_mechanism: 'CASE BASED' },
        { intervention_code: 'SHA-08-006', intervention_payment_mechanism: 'CASE BASED' },
        { intervention_code: 'SHA-12-020', intervention_payment_mechanism: 'CAPITATION' },
        { intervention_code: 'SHA-08-007', intervention_payment_mechanism: 'CASE_BASED' },
      ], invoices: [{ lines: [
        { intervention_code: ' SHA-08-005 ', is_active: true },
        { intervention_code: 'SHA-12-020', is_active: true },
        { intervention_code: 'SHA-08-007', is_active: false },
      ] }] } as any}
      billUuid="bill" patientUuid="patient" visitUuid="visit" isInpatientVisit
    />);

    const duplicate = within(screen.getByText('Duplicate').closest('tr'));
    expect(duplicate.queryByRole('button', { name: 'Add Claim Line' })).not.toBeInTheDocument();
    for (const name of ['New case', 'Capitation', 'Inactive case']) {
      expect(within(screen.getByText(name).closest('tr')).getByRole('button', { name: 'Add Claim Line' })).toBeEnabled();
    }
  });
});
