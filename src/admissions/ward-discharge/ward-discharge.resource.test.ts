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
jest.mock('../../shared/utils/get-base-url', () => ({ getEtlBaseUrl: jest.fn(), getHieBaseUrl: jest.fn() }));

import { configSchema, type ConfigObject } from '../../config-schema';
import { dischargeSummaryEncounterTypes, fetchDischargeSummaryEncounter } from './ward-discharge.resource';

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
