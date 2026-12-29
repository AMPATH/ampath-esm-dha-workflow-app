const mockFetch = jest.fn();
jest.mock('@openmrs/esm-framework', () => ({
  Type: new Proxy({}, { get: (_target, key) => String(key) }),
  validator: (fn: unknown, message: string) => ({ fn, message }),
  validators: { isUrl: {} },
  restBaseUrl: '/ws/rest/v1',
  openmrsFetch: (url: string) => mockFetch(url),
  useConfig: jest.fn(),
  useSession: jest.fn(),
}));

// get-base-url pulls in the whole app entry; the summary lookup does not use it.
jest.mock('../../shared/utils/get-base-url', () => ({ getEtlBaseUrl: jest.fn(), getHieBaseUrl: async () => '/hie' }));

import { configSchema, type ConfigObject } from '../../config-schema';
import {
  dischargeSummaryEncounterTypes,
  fetchDischargeSummaryEncounter,
  loadDischargeSummarySources,
} from './ward-discharge.resource';

function defaultsOf(schema: Record<string, any>): any {
  if ('_default' in schema) return schema._default;
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key, value]) => !key.startsWith('_') && value && typeof value === 'object')
      .map(([key, value]) => [key, defaultsOf(value)]),
  );
}

const config = defaultsOf(configSchema) as ConfigObject;
const GENERAL = config.wardDischarge.form.encounterTypeUuid;
const MATERNITY = 'e3c2a17f-4d58-4725-b702-a5d75a2231d0';

describe('discharge summary encounter types', () => {
  it('reads the ward form and, by default, the maternity discharge form', () => {
    expect(dischargeSummaryEncounterTypes(config.wardDischarge)).toEqual([GENERAL, MATERNITY]);
  });

  it('drops duplicates and empty entries', () => {
    const wardDischarge = {
      ...config.wardDischarge,
      summary: { ...config.wardDischarge.summary, otherEncounterTypeUuids: [GENERAL, '', MATERNITY] },
    };
    expect(dischargeSummaryEncounterTypes(wardDischarge)).toEqual([GENERAL, MATERNITY]);
  });
});

describe('fetchDischargeSummaryEncounter', () => {
  const enc = (uuid: string, start: string, stop: string) => ({
    uuid,
    encounterDatetime: stop,
    visit: { uuid: `v-${uuid}`, startDatetime: start, stopDatetime: stop },
  });

  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockImplementation(async (url: string) => {
      const type = new URL(url, 'http://x').searchParams.get('encounterType');
      if (type === GENERAL)
        return { data: { results: [enc('general', '2026-03-01T08:00:00.000+0300', '2026-03-04T12:00:00.000+0300')] } };
      if (type === MATERNITY)
        return {
          data: { results: [enc('maternity', '2026-06-10T08:00:00.000+0300', '2026-06-12T12:00:00.000+0300')] },
        };
      return { data: { results: [] } };
    });
  });

  it('finds a maternity discharge summary for the admission covering the date', async () => {
    const found = await fetchDischargeSummaryEncounter('p1', [GENERAL, MATERNITY], { visitDate: '2026-06-11' });
    expect(found?.uuid).toBe('maternity');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('still finds the ward discharge summary for its own admission', async () => {
    const found = await fetchDischargeSummaryEncounter('p1', [GENERAL, MATERNITY], { visitDate: '2026-03-02' });
    expect(found?.uuid).toBe('general');
  });

  it('takes the latest across both forms when no date is given', async () => {
    const found = await fetchDischargeSummaryEncounter('p1', [GENERAL, MATERNITY]);
    expect(found?.uuid).toBe('maternity');
  });
});

describe('the discharging doctor', () => {
  const load = async (obs: Array<unknown>, registry: () => unknown) => {
    mockFetch.mockReset();
    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes('/practitioner/search')) return { data: registry() };
      if (url.includes('/encounter/e1')) return { data: { uuid: 'e1', encounterDatetime: '2026-12-28', obs } };
      return { data: null };
    });
    const sources = await loadDischargeSummarySources('p1', config, { encounterUuid: 'e1', locationUuid: 'loc' });
    const urls = mockFetch.mock.calls.map(([url]) => String(url));
    return { sources, urls, searches: urls.filter((url) => url.includes('/practitioner/search')) };
  };
  const doctorObs = { uuid: 'o', concept: { uuid: config.wardDischarge.fields.doctor.conceptUuid }, value: 25900815 };

  it('is looked up in the registry by the saved national ID, not in the provider list', async () => {
    const record = { membership: { full_name: 'Mike Kibor' } };
    const { sources, urls, searches } = await load([doctorObs], () => [{ message: record }]);
    expect(sources?.doctor).toEqual(record);
    expect(searches).toHaveLength(1);
    const params = new URL(searches[0], 'http://x').searchParams;
    expect(Object.fromEntries(params)).toEqual({
      identifierType: 'National ID',
      identifierValue: '25900815',
      locationUuid: 'loc',
    });
    expect(urls.some((url) => url.includes('/providers/licensed'))).toBe(false);
  });

  it('is not looked up when none was saved', async () => {
    const { sources, searches } = await load([{ ...doctorObs, voided: true }], () => null);
    expect(sources?.doctor).toBeNull();
    expect(searches).toEqual([]);
  });

  it('is not filled from an error the registry reports with HTTP 200', async () => {
    const { sources } = await load([doctorObs], () => ({
      error: 'Bad Request',
      message: 'failed to fetch practitioner: Unauthorized.',
    }));
    expect(sources?.doctor).toBeNull();
  });

  it('does not stop the summary loading when the registry fails', async () => {
    const { sources } = await load([doctorObs], () => {
      throw new Error('registry down');
    });
    expect(sources?.encounter.uuid).toBe('e1');
    expect(sources?.doctor).toBeNull();
  });
});
