const mockOpenmrsFetch = jest.fn();
jest.mock('@openmrs/esm-framework', () => ({
  openmrsFetch: (...args: unknown[]) => mockOpenmrsFetch(...args),
  restBaseUrl: '/ws/rest/v1',
  fhirBaseUrl: '/ws/fhir2/R4',
}));
jest.mock('../shared/utils/get-base-url', () => ({ getEtlBaseUrl: jest.fn() }));

import { fetchDischargeEncountersInRange, getScopedBedData } from './admissions.resource';

const jsonResponse = (body: unknown) => ({ json: () => Promise.resolve(body) });

describe('getScopedBedData', () => {
  beforeEach(() => mockOpenmrsFetch.mockReset());

  it('adds up the beds of every location and tags each bed with its location', async () => {
    mockOpenmrsFetch.mockImplementation((url: string) => {
      if (url.includes('/admissionLocation/hospital')) {
        return Promise.resolve(
          jsonResponse({ totalBeds: 2, occupiedBeds: 1, bedLayouts: [{ bedId: 1 }, { bedId: 2 }] }),
        );
      }
      if (url.includes('/admissionLocation/maternity')) {
        return Promise.resolve(jsonResponse({ totalBeds: 1, occupiedBeds: 0, bedLayouts: [{ bedId: 3 }] }));
      }
      return Promise.reject(new Error('not an admission location'));
    });

    const result = await getScopedBedData(['hospital', 'maternity', 'office']);

    expect(result.totalBeds).toBe(3);
    expect(result.occupiedBeds).toBe(1);
    expect(result.bedLayouts.map((b) => [b.bedId, b.locationUuid])).toEqual([
      [1, 'hospital'],
      [2, 'hospital'],
      [3, 'maternity'],
    ]);
  });
});

describe('fetchDischargeEncountersInRange', () => {
  const encounter = (id: string) => ({ resource: { resourceType: 'Encounter', id } });

  beforeEach(() => mockOpenmrsFetch.mockReset());

  it('filters by date and follows pages until the total is reached', async () => {
    mockOpenmrsFetch
      .mockResolvedValueOnce({ data: { total: 150, entry: Array.from({ length: 100 }, (_, i) => encounter(`a${i}`)) } })
      .mockResolvedValueOnce({ data: { total: 150, entry: Array.from({ length: 50 }, (_, i) => encounter(`b${i}`)) } });

    const result = await fetchDischargeEncountersInRange('t1,t2', 'loc', '2026-12-11', '2026-12-17');

    expect(result.encounters).toHaveLength(150);
    expect(result.truncated).toBe(false);
    const firstUrl = decodeURIComponent(mockOpenmrsFetch.mock.calls[0][0]);
    expect(firstUrl).toContain('date=ge2026-12-11');
    expect(firstUrl).toContain('date=le2026-12-17');
    expect(firstUrl).toContain('type=t1,t2');
    expect(decodeURIComponent(mockOpenmrsFetch.mock.calls[1][0])).toContain('_getpagesoffset=100');
  });

  it('stops at the cap and reports the list as incomplete', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: { total: 500, entry: Array.from({ length: 100 }, (_, i) => encounter(`x${i}`)) },
    });

    const result = await fetchDischargeEncountersInRange('t', 'loc', '2026-01-01', '2026-12-17', 200);

    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
    expect(result.encounters).toHaveLength(200);
    expect(result.truncated).toBe(true);
  });
});
