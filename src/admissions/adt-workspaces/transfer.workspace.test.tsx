import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockShowSnackbar = jest.fn();
const mockUseVisit = jest.fn();
jest.mock('@openmrs/esm-framework', () => ({
  showSnackbar: (...args: unknown[]) => mockShowSnackbar(...args),
  useSession: () => ({ sessionLocation: { uuid: 'hospital-uuid' } }),
  useVisit: (...args: unknown[]) => mockUseVisit(...args),
  useConfig: () => ({
    adt: {
      wardLocationTag: 'Admission Location',
      encounterTypes: { transferRequest: 'transfer-request-type' },
      concepts: {
        dispositionConstruct: 'disposition-construct',
        patientDisposition: 'patient-disposition',
        admitToHospital: 'admit-to-hospital',
        admissionLocation: 'admission-location',
        clinicalNotes: 'clinical-notes',
      },
    },
  }),
  Workspace2: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <h2>{title}</h2>
      {children}
    </div>
  ),
}));

const mockAdmitPatientElseWhere = jest.fn();
const mockFetchTransferWards = jest.fn();
jest.mock('../admissions.resource', () => ({
  admitPatientElseWhere: (...args: unknown[]) => mockAdmitPatientElseWhere(...args),
  fetchTransferWards: (...args: unknown[]) => mockFetchTransferWards(...args),
}));

import TransferWorkspace, { type TransferWorkspaceProps } from './transfer.workspace';

const wards = [
  { uuid: 'men-ward-uuid', display: 'General Ward - Men', locationId: 578 },
  { uuid: 'maternity-uuid', display: 'Maternity Ward', locationId: 577 },
];

function renderWorkspace() {
  const workspaceProps: TransferWorkspaceProps = {
    patientUuid: 'patient-uuid',
    patientName: 'Jane Doe',
    wardLocationUuid: 'men-ward-uuid',
    onSaved: jest.fn(),
  };
  const closeWorkspace = jest.fn().mockResolvedValue(true);
  const props = { workspaceProps, closeWorkspace } as any;
  render(<TransferWorkspace {...props} />);
  return { workspaceProps, closeWorkspace };
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('combobox', { name: 'Transfer to ward' }));
  await user.click(screen.getByText('Maternity Ward'));
  await user.type(screen.getByLabelText('Transfer reason'), 'Needs maternity care');
  await user.click(screen.getByRole('button', { name: 'Send transfer request' }));
}

// Carbon's TextArea measures itself with ResizeObserver, which jsdom lacks.
beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe('TransferWorkspace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseVisit.mockReturnValue({ activeVisit: { uuid: 'visit-uuid' }, isLoading: false });
    mockFetchTransferWards.mockResolvedValue(wards);
  });

  it("lists the facility's other wards and keeps submit disabled until a ward and reason are given", async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(await screen.findByRole('combobox', { name: 'Transfer to ward' }));
    expect(mockFetchTransferWards).toHaveBeenCalledWith('hospital-uuid', 'Admission Location');
    expect(screen.getByText('Maternity Ward')).toBeInTheDocument();
    expect(screen.queryByText('General Ward - Men')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send transfer request' })).toBeDisabled();
  });

  it("sends an admit-to-hospital request with the destination's numeric location id, then closes", async () => {
    const user = userEvent.setup();
    mockAdmitPatientElseWhere.mockResolvedValue({ uuid: 'encounter-uuid' });
    const { workspaceProps, closeWorkspace } = renderWorkspace();

    await fillAndSubmit(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(workspaceProps.onSaved).toHaveBeenCalled();
    expect(mockAdmitPatientElseWhere).toHaveBeenCalledWith({
      patient: 'patient-uuid',
      encounterType: { uuid: 'transfer-request-type' },
      location: 'men-ward-uuid',
      visit: 'visit-uuid',
      obs: [
        {
          concept: 'disposition-construct',
          groupMembers: [
            { concept: 'patient-disposition', value: 'admit-to-hospital' },
            { concept: 'admission-location', value: '577' },
            { concept: 'clinical-notes', value: 'Needs maternity care' },
          ],
        },
      ],
    });
  });

  it('shows the server error and stays open when the request fails', async () => {
    const user = userEvent.setup();
    mockAdmitPatientElseWhere.mockRejectedValue({ responseBody: { error: { message: 'Invalid obs' } } });
    const { closeWorkspace } = renderWorkspace();

    await fillAndSubmit(user);

    expect(await screen.findByText('Invalid obs')).toBeInTheDocument();
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('blocks the request when the patient has no active visit', async () => {
    mockUseVisit.mockReturnValue({ activeVisit: null, isLoading: false });
    renderWorkspace();

    expect(await screen.findByText('No active visit')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send transfer request' })).toBeDisabled();
  });

  it('shows the error when wards cannot be loaded', async () => {
    mockFetchTransferWards.mockRejectedValue(new Error('Server unavailable'));
    renderWorkspace();

    expect(await screen.findByText('Could not load wards')).toBeInTheDocument();
    expect(screen.getByText('Server unavailable')).toBeInTheDocument();
  });
});
