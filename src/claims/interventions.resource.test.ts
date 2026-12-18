import { openmrsFetch } from '@openmrs/esm-framework';
import { getHieBaseUrl } from './utils';
import { retireIntervention } from './interventions.resource';

jest.mock('@openmrs/esm-framework', () => ({ openmrsFetch: jest.fn() }));
jest.mock('./utils', () => ({ getHieBaseUrl: jest.fn() }));

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getHieBaseUrl).mockResolvedValue({ hieBaseUrl: '/hie' });
});

it('posts the backend retirement DTO to the intervention endpoint', async () => {
  jest.mocked(openmrsFetch).mockResolvedValue({ data: { workflow_state: 'RETIRED' } } as any);
  await expect(retireIntervention('token', 'code', 'location')).resolves.toEqual({ workflow_state: 'RETIRED' });
  expect(openmrsFetch).toHaveBeenCalledWith('/hie/interventions/retire', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ consentToken: 'token', interventionCode: 'code', locationUuid: 'location' }),
  });
});

it('rejects upstream errors and empty responses', async () => {
  jest.mocked(openmrsFetch).mockResolvedValueOnce({ data: { error: 'Bad Request', message: 'Cannot retire' } } as any)
    .mockResolvedValueOnce({ data: null } as any);
  await expect(retireIntervention('token', 'code', 'location')).rejects.toThrow('Cannot retire');
  await expect(retireIntervention('token', 'code', 'location')).rejects.toThrow('No response received');
});