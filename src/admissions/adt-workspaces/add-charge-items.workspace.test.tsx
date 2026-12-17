import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockShowSnackbar = jest.fn();
jest.mock('@openmrs/esm-framework', () => ({
  showSnackbar: (...args: unknown[]) => mockShowSnackbar(...args),
  useSession: () => ({ sessionLocation: { uuid: 'hospital-uuid' } }),
  useVisit: () => ({ activeVisit: { uuid: 'visit-uuid' } }),
  Workspace2: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <h2>{title}</h2>
      {children}
    </div>
  ),
}));

const mockFetchBillableServices = jest.fn();
const mockFetchPendingBills = jest.fn();
const mockCreateBillLineItem = jest.fn();
const mockCreateBill = jest.fn();
const mockFetchCashPoints = jest.fn();
jest.mock('../../shared/services/billing.resource', () => ({
  fetchBillableServices: (...a: unknown[]) => mockFetchBillableServices(...a),
  fetchCurrentDayPendingPatientBills: (...a: unknown[]) => mockFetchPendingBills(...a),
  createBillLineItem: (...a: unknown[]) => mockCreateBillLineItem(...a),
  createBill: (...a: unknown[]) => mockCreateBill(...a),
  fetchCashPoints: (...a: unknown[]) => mockFetchCashPoints(...a),
}));

import AddChargeItemsWorkspace, { type AddChargeItemsWorkspaceProps } from './add-charge-items.workspace';

const services = [
  {
    uuid: 'svc-1',
    name: 'Bed charge',
    servicePrices: [{ uuid: 'price-1', name: 'Cash', price: 1500 }],
  },
  {
    uuid: 'svc-2',
    name: 'Oxygen',
    servicePrices: [{ uuid: 'price-2', name: 'Cash', price: 0 }],
  },
];

function renderWorkspace() {
  const workspaceProps: AddChargeItemsWorkspaceProps = {
    patientUuid: 'patient-uuid',
    patientName: 'Jane Doe',
    locationDisplay: 'Maternity Ward',
    onSaved: jest.fn(),
  };
  const closeWorkspace = jest.fn().mockResolvedValue(true);
  render(<AddChargeItemsWorkspace {...({ workspaceProps, closeWorkspace } as any)} />);
  return { workspaceProps, closeWorkspace };
}

async function pick(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('AddChargeItemsWorkspace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchBillableServices.mockResolvedValue(services);
  });

  it('adds the items to the patient’s pending bill for today, totals them, then closes', async () => {
    const user = userEvent.setup();
    mockFetchPendingBills.mockResolvedValue([{ uuid: 'bill-1' }]);
    mockCreateBillLineItem.mockResolvedValue({});
    const { workspaceProps, closeWorkspace } = renderWorkspace();

    await screen.findByRole('combobox', { name: 'Service 1' });
    await pick(user, 'Service 1', 'Bed charge');
    await pick(user, 'Price 1', 'Cash – KES 1,500.00');
    await user.click(screen.getByRole('button', { name: 'Add line item' }));
    await pick(user, 'Service 2', 'Oxygen');
    await pick(user, 'Price 2', 'Cash – KES 0.00');

    expect(screen.getByText('KES 1,500.00', { selector: 'strong' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add 2 charge items' }));

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(mockCreateBillLineItem).toHaveBeenCalledWith('bill-1', {
      quantity: 1,
      priceUuid: 'price-1',
      status: 'PENDING',
    });
    expect(mockCreateBillLineItem).toHaveBeenCalledWith('bill-1', {
      quantity: 1,
      priceUuid: 'price-2',
      status: 'PAID',
    });
    expect(mockCreateBill).not.toHaveBeenCalled();
    expect(workspaceProps.onSaved).toHaveBeenCalled();
  });

  it('opens a new bill at the location’s cash point when there is no pending bill', async () => {
    const user = userEvent.setup();
    mockFetchPendingBills.mockResolvedValue([]);
    mockFetchCashPoints.mockResolvedValue([
      { uuid: 'cp-other', location: { uuid: 'other' } },
      { uuid: 'cp-here', location: { uuid: 'hospital-uuid' } },
    ]);
    mockCreateBill.mockResolvedValue({});
    renderWorkspace();

    await screen.findByRole('combobox', { name: 'Service 1' });
    await pick(user, 'Service 1', 'Bed charge');
    await pick(user, 'Price 1', 'Cash – KES 1,500.00');
    await user.click(screen.getByRole('button', { name: 'Add 1 charge item' }));

    await waitFor(() =>
      expect(mockCreateBill).toHaveBeenCalledWith(
        expect.objectContaining({ cashPoint: 'cp-here', patient: 'patient-uuid', visit: 'visit-uuid' }),
      ),
    );
  });

  it('keeps submit disabled until an item has both a service and a price', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByRole('combobox', { name: 'Service 1' });
    expect(screen.getByRole('button', { name: 'Add charge items' })).toBeDisabled();
    await pick(user, 'Service 1', 'Bed charge');
    expect(screen.getByRole('button', { name: 'Add charge items' })).toBeDisabled();
  });

  it('shows the error and stays open when billing fails', async () => {
    const user = userEvent.setup();
    mockFetchPendingBills.mockRejectedValue(new Error('Billing unavailable'));
    const { closeWorkspace } = renderWorkspace();

    await screen.findByRole('combobox', { name: 'Service 1' });
    await pick(user, 'Service 1', 'Bed charge');
    await pick(user, 'Price 1', 'Cash – KES 1,500.00');
    await user.click(screen.getByRole('button', { name: 'Add 1 charge item' }));

    expect(await screen.findByText('Billing unavailable')).toBeInTheDocument();
    expect(closeWorkspace).not.toHaveBeenCalled();
  });
});
