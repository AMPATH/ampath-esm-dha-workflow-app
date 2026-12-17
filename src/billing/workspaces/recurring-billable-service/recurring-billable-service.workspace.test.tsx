import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import RecurringBillableServiceWorkspace from './recurring-billable-service.workspace';
import { useMaximizedWorkspace } from '../../../shared/utils/workspace-window';

jest.mock('@openmrs/esm-framework', () => ({
  Workspace2: ({ children, title, hasUnsavedChanges }) => (
    <section aria-label={title} data-dirty={String(hasUnsavedChanges)}>{children}</section>
  ),
}));
jest.mock('../../../shared/utils/workspace-window', () => ({ useMaximizedWorkspace: jest.fn() }));
jest.mock('../../modals/recurring-billable-service-modal/recurring-billable-service-modal.modal', () => ({
  __esModule: true,
  default: ({ closeModal, onDirtyChange, billUuid }) => (
    <div>
      <span>{billUuid}</span>
      <button onClick={() => onDirtyChange(true)}>Change</button>
      <button onClick={() => closeModal()}>Discard</button>
      <button onClick={() => closeModal(true)}>Save</button>
    </div>
  ),
}));

it('maximizes the workspace and protects unsaved selections while allowing saved closure', () => {
  const closeWorkspace = jest.fn();
  render(<RecurringBillableServiceWorkspace {...({ workspaceProps: { billUuid: 'bill' }, windowName: 'window', closeWorkspace } as any)} />);

  expect(useMaximizedWorkspace).toHaveBeenCalledWith('window');
  expect(screen.getByText('bill')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Change' }));
  expect(screen.getByRole('region', { name: 'Add items to bill' })).toHaveAttribute('data-dirty', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(closeWorkspace).toHaveBeenLastCalledWith({ closeWindow: true, discardUnsavedChanges: false });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(closeWorkspace).toHaveBeenLastCalledWith({ closeWindow: true, discardUnsavedChanges: true });
});