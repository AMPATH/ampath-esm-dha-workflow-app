import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import EmergencySelectionFields from './emergency-selection.component';
import { fetchEmergencyInterventions, fetchEmergencyProtocals } from '../../../registry/emergency/emergency.resource';

jest.mock('../../../registry/emergency/emergency.resource', () => ({
  fetchEmergencyInterventions: jest.fn(),
  fetchEmergencyProtocals: jest.fn(),
}));

const interventions = [{ code: 'I-1', name: 'Emergency care' }, { code: 'I-2', name: 'Other care' }];
const protocol = { protocolCode: 'P-1', name: 'Protocol one' };
const fetchInterventions = jest.mocked(fetchEmergencyInterventions);
const fetchProtocols = jest.mocked(fetchEmergencyProtocals);

beforeEach(() => {
  jest.resetAllMocks();
  fetchInterventions.mockResolvedValue({ results: interventions });
  fetchProtocols.mockResolvedValue({ results: [protocol] });
});

it('loads protocols for the selected intervention and clears the selection when it changes', async () => {
  const onChange = jest.fn();
  render(<EmergencySelectionFields locationUuid="location-1" onChange={onChange} />);

  await screen.findByRole('option', { name: 'Emergency care - I-1' });
  fireEvent.change(screen.getByLabelText('Emergency intervention *'), { target: { value: 'I-1' } });
  await screen.findByRole('option', { name: 'Protocol one (P-1)' });
  expect(fetchProtocols).toHaveBeenCalledWith('I-1', 'location-1');
  fireEvent.change(screen.getByLabelText('Protocol *'), { target: { value: 'P-1' } });
  expect(onChange).toHaveBeenLastCalledWith({ intervention: interventions[0], protocol });

  fireEvent.change(screen.getByLabelText('Emergency intervention *'), { target: { value: 'I-2' } });
  expect(onChange).toHaveBeenLastCalledWith(null);
  expect(screen.getByLabelText('Protocol *')).toHaveValue('');
  await waitFor(() => expect(fetchProtocols).toHaveBeenCalledWith('I-2', 'location-1'));
});

it('ignores stale protocol responses after changing intervention', async () => {
  let resolveFirst: (value: any) => void;
  fetchProtocols.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }));
  const onChange = jest.fn();
  render(<EmergencySelectionFields locationUuid="location-1" onChange={onChange} />);
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
  fireEvent.change(screen.getByLabelText('Emergency intervention *'), { target: { value: 'I-1' } });
  fireEvent.change(screen.getByLabelText('Emergency intervention *'), { target: { value: 'I-2' } });
  await screen.findByRole('option', { name: 'Protocol one (P-1)' });
  resolveFirst({ results: [{ protocolCode: 'OLD', name: 'Old protocol' }] });
  await waitFor(() => expect(screen.queryByRole('option', { name: 'Old protocol (OLD)' })).not.toBeInTheDocument());
});

it('reports failed protocol lookups and allows retrying', async () => {
  fetchProtocols.mockRejectedValueOnce(new Error('Network error'));
  render(<EmergencySelectionFields locationUuid="location-1" onChange={jest.fn()} />);
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
  fireEvent.change(screen.getByLabelText('Emergency intervention *'), { target: { value: 'I-1' } });
  await screen.findByText('Unable to load emergency protocols.');
  expect(screen.getByLabelText('Protocol *')).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByRole('option', { name: 'Protocol one (P-1)' });
});

it('does not allow a protocol selection when no protocols exist', async () => {
  fetchProtocols.mockResolvedValue({ results: [] });
  const onChange = jest.fn();
  render(<EmergencySelectionFields locationUuid="location-1" onChange={onChange} />);
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
  fireEvent.change(screen.getByLabelText('Emergency intervention *'), { target: { value: 'I-1' } });
  await screen.findByText('No protocols available for this intervention.');
  expect(screen.getByLabelText('Protocol *')).toBeDisabled();
  expect(onChange).toHaveBeenLastCalledWith(null);
});

it('does not request protocols without a session location', async () => {
  render(<EmergencySelectionFields onChange={jest.fn()} />);
  await screen.findByRole('option', { name: 'Emergency care - I-1' });
  fireEvent.change(screen.getByLabelText('Emergency intervention *'), { target: { value: 'I-1' } });
  expect(screen.getByText('A session location is required to load protocols.')).toBeInTheDocument();
  expect(fetchProtocols).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Protocol *')).toBeDisabled();
});