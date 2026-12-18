import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { showSnackbar } from '@openmrs/esm-framework';
import { retireIntervention } from '../../../../../claims/interventions.resource';
import { interventionHasBlockingPreauth } from '../../../../../claims/claims.resource';
import ClaimInterventionDetails from './claim-intervention-details.component';

jest.mock('@openmrs/esm-framework', () => ({ useSession: () => ({ sessionLocation: { uuid: 'location' } }), showSnackbar: jest.fn() }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback: string, values?: Record<string, string>) =>
      fallback.replace(/{{(\w+)}}/g, (_, key) => values?.[key] ?? ''),
  }),
}));
jest.mock('../../../../../claims/interventions.resource', () => ({ retireIntervention: jest.fn() }));
jest.mock('../../../../../claims/claims.resource', () => ({
  usePreauthPreview: () => ({ preview: {} }),
  interventionHasBlockingPreauth: jest.fn(() => false),
  interventionHasFailedPreauth: () => false,
  extractPreauthStatusForIntervention: () => undefined,
  fetchShaInterventionByCode: jest.fn(),
}));
jest.mock('../../../../billing-claims.resource', () => ({ useInvalidateProviderClaimPreview: () => jest.fn() }));
jest.mock('../../../v2/preauth/preauth.resource', () => ({ invalidatePreauthPreview: jest.fn(), parseDocTypes: jest.fn(), readSpecialtyFlags: jest.fn() }));
jest.mock('../../preauth/preauth.resource', () => ({ resolvePatientUuidFromCr: jest.fn() }));
jest.mock('../../../../../shared/utils/workspace-window', () => ({ launchWorkspaceReturningToCurrent: jest.fn() }));
jest.mock('../claim-documents/attachment-preview.modal', () => () => null);
jest.mock('../../../../../shared/ui/confirm-modal/confirm-modal.component', () => ({ open, children, onCancel, onConfirm, busy, confirmDisabled }) =>
  open ? <div role="dialog">{children}<button onClick={onCancel} disabled={busy}>Cancel</button><button onClick={onConfirm} disabled={busy || confirmDisabled}>Confirm retirement</button></div> : null,
);

const intervention = { id: '1', intervention_code: 'INT-1', intervention_name: 'Emergency care', workflow_state: 'ACTIVE' };
const onSuccess = jest.fn();
const renderDetails = (overrides = {}) => render(<ClaimInterventionDetails
  claimInterventions={[intervention] as any} consentToken="token" visitUuid="visit" billingDate="2026-01-01"
  canSwitchIntervention onSwitchSuccess={onSuccess} {...overrides}
/>);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(interventionHasBlockingPreauth).mockReturnValue(false);
  jest.mocked(retireIntervention).mockResolvedValue({} as any);
});

it('confirms before retiring and refreshes the claim on success', async () => {
  renderDetails();
  const retireTag = screen.getByRole('button', { name: 'Retire intervention' });
  expect(retireTag.closest('.cds--tag--red')).toBeInTheDocument();
  fireEvent.click(retireTag);
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByText(/Emergency care \(INT-1\)/)).toBeInTheDocument();
  expect(retireIntervention).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm retirement' }));
  await waitFor(() => expect(retireIntervention).toHaveBeenCalledWith('token', 'INT-1', 'location'));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('does not allow retirement for inactive, locked, or preauth-blocked interventions', () => {
  const { rerender } = renderDetails({ canSwitchIntervention: false });
  expect(screen.getByRole('button', { name: 'Retire intervention' })).toBeDisabled();
  rerender(<ClaimInterventionDetails claimInterventions={[{ ...intervention, workflow_state: 'RETIRED' }] as any} consentToken="token" visitUuid="visit" billingDate="2026-01-01" canSwitchIntervention />);
  expect(screen.getByRole('button', { name: 'Retire intervention' })).toBeDisabled();
  jest.mocked(interventionHasBlockingPreauth).mockReturnValue(true);
  rerender(<ClaimInterventionDetails claimInterventions={[intervention] as any} consentToken="token" visitUuid="visit" billingDate="2026-01-01" canSwitchIntervention />);
  expect(screen.getByRole('button', { name: 'Retire intervention' })).toBeDisabled();
});

it('reports failures without refreshing or closing confirmation', async () => {
  jest.mocked(retireIntervention).mockRejectedValue(new Error('Cannot retire'));
  renderDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Retire intervention' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm retirement' }));
  await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error', subtitle: 'Cannot retire' })));
  expect(onSuccess).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('does not send a request after cancellation or without a token', async () => {
  renderDetails({ consentToken: '' });
  fireEvent.click(screen.getByRole('button', { name: 'Retire intervention' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(retireIntervention).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Retire intervention' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm retirement' }));
  expect(retireIntervention).not.toHaveBeenCalled();
  expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' }));
});

it('disables confirmation if the claim becomes locked while the modal is open', () => {
  const { rerender } = renderDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Retire intervention' }));
  rerender(<ClaimInterventionDetails claimInterventions={[intervention] as any} consentToken="token" visitUuid="visit" billingDate="2026-01-01" canSwitchIntervention={false} />);
  expect(screen.getByRole('button', { name: 'Confirm retirement' })).toBeDisabled();
  expect(retireIntervention).not.toHaveBeenCalled();
});