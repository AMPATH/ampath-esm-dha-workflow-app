import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { showModal } from '@openmrs/esm-framework';
import AddBillItemButton from './add-bill-item-button.extension';

jest.mock('@openmrs/esm-framework', () => ({ showModal: jest.fn() }));

describe('AddBillItemButton', () => {
  it('opens the recurring-services modal at the large size', async () => {
    const user = userEvent.setup();
    render(
      <AddBillItemButton
        billUuid="bill"
        patientUuid="patient"
        visitUuid="visit"
        locationUuid="location"
        consentToken="token"
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Add daily bills' }));
    expect(showModal).toHaveBeenCalledWith(
      'recurring-billable-service-modal',
      expect.objectContaining({ size: 'lg', billUuid: 'bill' }),
    );
  });
});
