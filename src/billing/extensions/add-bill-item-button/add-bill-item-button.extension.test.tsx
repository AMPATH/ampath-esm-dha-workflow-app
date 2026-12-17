import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AddBillItemButton from './add-bill-item-button.extension';
import { launchMaximizedWorkspace } from '../../../shared/utils/workspace-window';

jest.mock('../../../shared/utils/workspace-window', () => ({ launchMaximizedWorkspace: jest.fn() }));

it('opens the recurring billing workspace with the bill context and refresh callback', () => {
  const onBillItemsAdded = jest.fn();
  render(
    <AddBillItemButton
      billUuid="bill"
      patientUuid="patient"
      visitUuid="visit"
      locationUuid="location"
      consentToken="token"
      preferredInterventionCode="IV-1"
      onBillItemsAdded={onBillItemsAdded}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Add daily bills' }));
  expect(launchMaximizedWorkspace).toHaveBeenCalledWith(
    'recurring-billable-service-workspace',
    expect.objectContaining({
      billUuid: 'bill', patientUuid: 'patient', visitUuid: 'visit', locationUuid: 'location',
      consentToken: 'token', preferredInterventionCode: 'IV-1', onSuccess: onBillItemsAdded,
    }),
  );
});
