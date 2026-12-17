import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockShowSnackbar = jest.fn();
const mockUseVisit = jest.fn();
jest.mock('@openmrs/esm-framework', () => ({
  showSnackbar: (...args: unknown[]) => mockShowSnackbar(...args),
  useVisit: (...args: unknown[]) => mockUseVisit(...args),
  useConfig: () => ({ adt: { encounterTypes: { bedAssignment: 'bed-assignment-encounter-type' } } }),
  Workspace2: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <h2>{title}</h2>
      {children}
    </div>
  ),
}));

const mockBedSwapRequest = jest.fn();
const mockAssignBedToPatient = jest.fn();
jest.mock('../admissions.resource', () => ({
  bedSwapRequest: (...args: unknown[]) => mockBedSwapRequest(...args),
  assignBedToPatient: (...args: unknown[]) => mockAssignBedToPatient(...args),
}));

import BedSwapWorkspace, { type BedSwapWorkspaceProps } from './bed-swap.workspace';
import { type BedLayout } from '../types';

const bed = (bedId: number, bedNumber: string, status: string) =>
  ({ bedId, bedNumber, status, bedUuid: `bed-${bedId}`, patients: [] }) as unknown as BedLayout;

const bedLayouts = [bed(1, 'B1', 'OCCUPIED'), bed(2, 'B2', 'AVAILABLE'), bed(3, 'B3', 'AVAILABLE')];

function renderWorkspace(overrides: Partial<BedSwapWorkspaceProps> = {}) {
  const workspaceProps: BedSwapWorkspaceProps = {
    patientUuid: 'patient-uuid',
    patientName: 'Jane Doe',
    currentBedNumber: 'B1',
    wardLocationUuid: 'ward-uuid',
    bedLayouts,
    onSaved: jest.fn(),
    ...overrides,
  };
  const closeWorkspace = jest.fn().mockResolvedValue(true);
  const props = { workspaceProps, closeWorkspace } as any;
  render(<BedSwapWorkspace {...props} />);
  return { workspaceProps, closeWorkspace };
}

describe('BedSwapWorkspace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseVisit.mockReturnValue({ activeVisit: { uuid: 'visit-uuid' }, isLoading: false });
  });

  it('only offers available beds and disables submit until a bed is chosen', () => {
    renderWorkspace();
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Select', 'B2 (AVAILABLE)', 'B3 (AVAILABLE)']);
    expect(screen.getByRole('button', { name: 'Swap bed' })).toBeDisabled();
  });

  it('records a bed assignment encounter at the ward on the active visit, assigns the bed, then closes', async () => {
    const user = userEvent.setup();
    mockBedSwapRequest.mockResolvedValue({ uuid: 'encounter-uuid' });
    mockAssignBedToPatient.mockResolvedValue({});
    const { workspaceProps, closeWorkspace } = renderWorkspace();

    await user.selectOptions(screen.getByLabelText('Move patient to bed'), '3');
    await user.click(screen.getByRole('button', { name: 'Swap bed' }));

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(mockBedSwapRequest).toHaveBeenCalledWith({
      patient: 'patient-uuid',
      encounterType: { uuid: 'bed-assignment-encounter-type' },
      location: 'ward-uuid',
      obs: [],
      visit: 'visit-uuid',
    });
    expect(mockAssignBedToPatient).toHaveBeenCalledWith(3, {
      patientUuid: 'patient-uuid',
      encounterUuid: 'encounter-uuid',
    });
    expect(workspaceProps.onSaved).toHaveBeenCalled();
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'success', subtitle: 'Patient moved to bed B3' }),
    );
  });

  it('shows the server error, assigns no bed and stays open when the encounter fails', async () => {
    const user = userEvent.setup();
    mockBedSwapRequest.mockRejectedValue({ responseBody: { error: { message: 'Invalid encounter' } } });
    const { workspaceProps, closeWorkspace } = renderWorkspace();

    await user.selectOptions(screen.getByLabelText('Move patient to bed'), '2');
    await user.click(screen.getByRole('button', { name: 'Swap bed' }));

    expect(await screen.findByText('Invalid encounter')).toBeInTheDocument();
    expect(mockAssignBedToPatient).not.toHaveBeenCalled();
    expect(workspaceProps.onSaved).not.toHaveBeenCalled();
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('shows a warning when no beds are free', () => {
    renderWorkspace({ bedLayouts: [bed(1, 'B1', 'OCCUPIED')] });
    expect(screen.getByText('No available beds')).toBeInTheDocument();
    expect(screen.queryByLabelText('Move patient to bed')).not.toBeInTheDocument();
  });
});
