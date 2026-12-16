jest.mock('@openmrs/esm-framework', () => ({
  openmrsFetch: jest.fn(),
  restBaseUrl: '/ws/rest/v1',
  useConfig: jest.fn(),
}));

jest.mock('../claims/utils', () => ({
  getHieBaseUrl: jest.fn(),
}));

jest.mock('../shared/utils/get-base-url', () => ({
  getEtlBaseUrl: jest.fn(),
}));

import { openmrsFetch } from '@openmrs/esm-framework';
import { getHieBaseUrl } from '../claims/utils';
import { DischargeReasonType } from './dashboard/v3/types';
import { submitClaim } from './billing-claims.resource';

const mockOpenmrsFetch = jest.mocked(openmrsFetch);
const mockGetHieBaseUrl = jest.mocked(getHieBaseUrl);
const BASE_URL = 'http://localhost:3000';

beforeEach(() => {
  jest.resetAllMocks();
  mockGetHieBaseUrl.mockResolvedValue({ hieBaseUrl: BASE_URL });
  mockOpenmrsFetch.mockResolvedValue({
    json: async () => ({ status: 'submitted' }),
  } as Response);
});

describe('submitClaim for emergency visits', () => {
  it('uses the outpatient endpoint and submits the emergency payload in camelCase', async () => {
    await submitClaim(
      {
        consentToken: 'consent-token',
        invoiceNumber: 'INV/6834/87226',
        locationUuid: 'location-uuid',
        dischargeReason: DischargeReasonType.OTHER,
        notes: 'Any notes',
      },
      'EMERGENCY',
    );

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(`${BASE_URL}/claim-submission`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        consentToken: 'consent-token',
        invoiceNumber: 'INV/6834/87226',
        locationUuid: 'location-uuid',
        dischargeReason: DischargeReasonType.OTHER,
        notes: 'Any notes',
      }),
    });
  });

  it('omits optional fields when they are not supplied', async () => {
    await submitClaim(
      {
        consentToken: 'consent-token',
        invoiceNumber: 'INV/6834/87226',
        locationUuid: 'location-uuid',
        dischargeReason: DischargeReasonType.RECOVERED,
      },
      'EMERGENCY',
    );

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      `${BASE_URL}/claim-submission`,
      expect.objectContaining({
        body: JSON.stringify({
          consentToken: 'consent-token',
          invoiceNumber: 'INV/6834/87226',
          locationUuid: 'location-uuid',
          dischargeReason: DischargeReasonType.RECOVERED,
        }),
      }),
    );
  });
});
