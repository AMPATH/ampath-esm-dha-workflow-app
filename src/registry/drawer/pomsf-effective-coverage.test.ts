jest.mock('@openmrs/esm-framework', () => ({
  openmrsFetch: jest.fn(),
}));

jest.mock('../../claims/utils', () => ({
  getHieBaseUrl: jest.fn(),
}));

import { openmrsFetch } from '@openmrs/esm-framework';
import { getHieBaseUrl } from '../../claims/utils';
import { setEffectiveCoverage } from './pomsf-balance.util';

const mockOpenmrsFetch = jest.mocked(openmrsFetch);
const mockGetHieBaseUrl = jest.mocked(getHieBaseUrl);

beforeEach(() => {
  jest.resetAllMocks();
  mockGetHieBaseUrl.mockResolvedValue({ hieBaseUrl: 'https://hie.example' });
});

it('treats the effective coverage response body as a successful response', async () => {
  const data = { principal_cr_id: '', policy_number: '' };
  mockOpenmrsFetch.mockResolvedValue({
    ok: true,
    json: async () => data,
  } as Response);

  await expect(
    setEffectiveCoverage({
      principalCrId: 'client-id',
      consentToken: 'consent-token',
      policyNumber: 'policy-number',
      locationUuid: 'location-uuid',
    }),
  ).resolves.toEqual({ success: true, data });
});

it('returns the API error for a non-successful response', async () => {
  mockOpenmrsFetch.mockResolvedValue({
    ok: false,
    status: 500,
    json: async () => ({ message: 'HIE error' }),
  } as Response);

  await expect(
    setEffectiveCoverage({
      principalCrId: 'client-id',
      consentToken: 'consent-token',
      policyNumber: 'policy-number',
      locationUuid: 'location-uuid',
    }),
  ).resolves.toEqual({ success: false, status: 500, message: 'HIE error' });
});
