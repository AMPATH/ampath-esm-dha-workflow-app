import { type ConfigObject } from '../../config-schema';

export type ConfiguredUuidKind = 'encountertype' | 'concept' | 'form' | 'encounterrole' | 'visittype';

export interface ConfiguredUuid {
  kind: ConfiguredUuidKind;
  uuid: string;
  /** Config paths that use this uuid, e.g. "adt.encounterTypes.admit". */
  paths: Array<string>;
}

export type UuidExists = (kind: ConfiguredUuidKind, uuid: string) => Promise<boolean | null>;

/**
 * Every uuid the ADT and ward-discharge config points at, de-duplicated by kind + uuid.
 * Empty values are skipped: they mean "not configured", not "missing".
 */
export function collectConfiguredUuids(config: Pick<ConfigObject, 'adt' | 'wardDischarge'>): Array<ConfiguredUuid> {
  const byKey = new Map<string, ConfiguredUuid>();
  const add = (kind: ConfiguredUuidKind, uuid: string | undefined, path: string) => {
    const value = uuid?.trim();
    if (!value) return;
    const key = `${kind}:${value}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.paths.push(path);
    } else {
      byKey.set(key, { kind, uuid: value, paths: [path] });
    }
  };

  const { adt, wardDischarge } = config;

  Object.entries(adt.encounterTypes).forEach(([k, v]) => add('encountertype', v, `adt.encounterTypes.${k}`));
  Object.entries(adt.concepts).forEach(([k, v]) => add('concept', v, `adt.concepts.${k}`));
  add('visittype', adt.inpatientVisitTypeUuid, 'adt.inpatientVisitTypeUuid');

  add('form', wardDischarge.form.formUuid, 'wardDischarge.form.formUuid');
  add('encountertype', wardDischarge.form.encounterTypeUuid, 'wardDischarge.form.encounterTypeUuid');
  wardDischarge.summary?.otherEncounterTypeUuids?.forEach((uuid, i) =>
    add('encountertype', uuid, `wardDischarge.summary.otherEncounterTypeUuids[${i}]`),
  );
  add('encounterrole', wardDischarge.form.encounterRoleUuid, 'wardDischarge.form.encounterRoleUuid');

  Object.entries(wardDischarge.fields).forEach(([key, field]) => {
    if (field.mode === 'hidden') return;
    add('concept', field.conceptUuid, `wardDischarge.fields.${key}.conceptUuid`);
    field.answers.forEach((a, i) => add('concept', a.conceptUuid, `wardDischarge.fields.${key}.answers[${i}]`));
  });
  wardDischarge.visibilityRules.forEach((rule, i) =>
    rule.values.forEach((v, j) => add('concept', v, `wardDischarge.visibilityRules[${i}].values[${j}]`)),
  );
  wardDischarge.followUpForms.forEach((f, i) => {
    add('form', f.formUuid, `wardDischarge.followUpForms[${i}].formUuid`);
    f.values.forEach((v, j) => add('concept', v, `wardDischarge.followUpForms[${i}].values[${j}]`));
  });
  wardDischarge.wardConceptByLocation.forEach((m, i) =>
    add('concept', m.wardConceptUuid, `wardDischarge.wardConceptByLocation[${i}].wardConceptUuid`),
  );

  return [...byKey.values()];
}

/**
 * Returns the entries the server says do not exist. An entry whose lookup failed for any
 * other reason (offline, 500, no privilege) is not reported: we only flag what we know is wrong.
 */
export async function findMissingUuids(
  items: Array<ConfiguredUuid>,
  exists: UuidExists,
  concurrency = 6,
): Promise<Array<ConfiguredUuid>> {
  const missing: Array<ConfiguredUuid> = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      const result = await exists(item.kind, item.uuid);
      if (result === false) missing.push(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return missing.sort((a, b) => a.paths[0].localeCompare(b.paths[0]));
}
