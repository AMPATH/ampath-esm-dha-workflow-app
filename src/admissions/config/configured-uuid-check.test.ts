// The full framework mock pulls in an ESM-only dependency jest can't load; the schema only needs these.
jest.mock('@openmrs/esm-framework', () => ({
  Type: new Proxy({}, { get: (_target, key) => String(key) }),
  validator: (fn: unknown, message: string) => ({ fn, message }),
  validators: { isUrl: {} },
}));

import { configSchema, type ConfigObject } from '../../config-schema';
import { collectConfiguredUuids, findMissingUuids } from './configured-uuid-check';
import { DECEASED_CONCEPT, DISCHARGE_FIELD_KEYS } from './adt-config.defaults';

/** Same rule as the framework's getDefaultsFromConfigSchema: take `_default`, recurse into plain sections. */
function defaultsOf(schema: Record<string, any>): any {
  if ('_default' in schema) return schema._default;
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key, value]) => !key.startsWith('_') && value && typeof value === 'object')
      .map(([key, value]) => [key, defaultsOf(value)]),
  );
}

const defaults = defaultsOf(configSchema) as ConfigObject;

describe('config schema validators', () => {
  const modeValidator = (configSchema.wardDischarge.fields as any).doctor.mode._validators[0];
  it('accepts only known field modes', () => {
    expect(modeValidator.fn('readonly')).toBe(true);
    expect(modeValidator.fn('locked')).toBe(false);
  });
});

describe('ADT and ward-discharge config defaults', () => {
  it('defines every discharge field with a valid mode', () => {
    expect(Object.keys(defaults.wardDischarge.fields).sort()).toEqual([...DISCHARGE_FIELD_KEYS].sort());
    Object.values(defaults.wardDischarge.fields).forEach((f) =>
      expect(['editable', 'readonly', 'hidden']).toContain(f.mode),
    );
  });

  it('applies the agreed decisions', () => {
    expect(defaults.wardDischarge.diagnoses.primaryRank).toBe(1);
    expect(defaults.wardDischarge.diagnoses.secondaryRank).toBe(2);
    expect(defaults.wardDischarge.fields.doctor.required).toBe(true);
    // No concept chosen yet for the referral facility, so it must not be shown or saved.
    expect(defaults.wardDischarge.fields.referralFacility.mode).toBe('hidden');
    expect(defaults.wardDischarge.form.useNativeForm).toBe(false);
  });

  it('counts wards below the login location by default', () => {
    expect(defaults.adt.includeChildLocations).toBe(true);
    expect(defaults.adt.childLocationDepth).toBeGreaterThan(0);
  });

  it('keeps the death-reporting follow-up in step with the existing config', () => {
    const [deathFollowUp] = defaults.wardDischarge.followUpForms;
    expect(deathFollowUp.values).toEqual([defaults.observationValueCodableConcepts.deceasedUuid]);
    expect(deathFollowUp.values).toEqual([DECEASED_CONCEPT]);
    expect(deathFollowUp.formUuid).toBe(defaults.formUuids.deathReportingFormUuid);
  });
});

describe('collectConfiguredUuids', () => {
  it('collects each uuid once and records every config path that uses it', () => {
    const items = collectConfiguredUuids(defaults);
    const keys = items.map((i) => `${i.kind}:${i.uuid}`);
    expect(new Set(keys).size).toBe(keys.length);

    const deceased = items.find((i) => i.kind === 'concept' && i.uuid === DECEASED_CONCEPT);
    expect(deceased.paths).toEqual(
      expect.arrayContaining([
        'wardDischarge.fields.dischargeStatus.answers[5]',
        'wardDischarge.followUpForms[0].values[0]',
      ]),
    );
    const clinicalNotes = items.find((i) => i.uuid === defaults.adt.concepts.clinicalNotes);
    expect(clinicalNotes.paths).toEqual(
      expect.arrayContaining(['adt.concepts.clinicalNotes', 'wardDischarge.fields.clinicalNotes.conceptUuid']),
    );
  });

  it('skips empty values and hidden fields', () => {
    const items = collectConfiguredUuids(defaults);
    expect(items.some((i) => i.uuid === '')).toBe(false);
    expect(items.filter((i) => i.kind === 'encounterrole').map((i) => i.uuid)).toEqual([
      defaults.wardDischarge.form.encounterRoleUuid,
    ]);
    expect(items.some((i) => i.paths.some((p) => p.startsWith('wardDischarge.fields.referralFacility')))).toBe(false);
  });
});

describe('findMissingUuids', () => {
  it('reports only uuids the server says do not exist', async () => {
    const items = [
      { kind: 'concept' as const, uuid: 'a', paths: ['x.a'] },
      { kind: 'concept' as const, uuid: 'b', paths: ['x.b'] },
      { kind: 'form' as const, uuid: 'c', paths: ['x.c'] },
    ];
    const answers = { a: true, b: false, c: null };
    const missing = await findMissingUuids(items, async (_kind, uuid) => answers[uuid], 2);
    expect(missing.map((m) => m.uuid)).toEqual(['b']);
  });
});
