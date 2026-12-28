import { openmrsFetch } from '@openmrs/esm-framework';
import { getHieBaseUrl } from '../../shared/utils/get-base-url';
import { fetchEmergencyInterventions, fetchEmergencyProtocals } from './emergency.resource';

jest.mock('@openmrs/esm-framework', () => ({ openmrsFetch: jest.fn() }));
jest.mock('../../shared/utils/get-base-url', () => ({ getHieBaseUrl: jest.fn(), getEtlBaseUrl: jest.fn() }));

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getHieBaseUrl).mockResolvedValue('https://hie.example');
});

it('fetches emergency interventions', async () => {
  jest.mocked(openmrsFetch).mockResolvedValue({ ok: true, json: async () => ({ results: [] }) } as Response);
  await expect(fetchEmergencyInterventions()).resolves.toEqual({ results: [] });
  expect(openmrsFetch).toHaveBeenCalledWith('https://hie.example/emergency/claim/interventions');
});

it('passes active, intervention and location filters to the protocol endpoint', async () => {
  jest.mocked(openmrsFetch).mockResolvedValue({ ok: true, json: async () => ({ results: [] }) } as Response);
  await expect(fetchEmergencyProtocals('I 1', 'location-1')).resolves.toEqual({ results: [] });
  expect(openmrsFetch).toHaveBeenCalledWith('https://hie.example/emergency/claim/protocols?active=true&interventionCode=I+1&locationUuid=location-1');
});

it('throws a protocol lookup error on a failed response', async () => {
  jest.mocked(openmrsFetch).mockResolvedValue({ ok: false, status: 503, json: async () => ({ message: 'Unavailable' }) } as Response);
  await expect(fetchEmergencyProtocals('I-1', 'location-1')).rejects.toThrow('Request failed with 503: Unavailable');
});