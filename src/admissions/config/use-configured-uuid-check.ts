import { useMemo } from 'react';
import useSWRImmutable from 'swr/immutable';
import { openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
import {
  collectConfiguredUuids,
  findMissingUuids,
  type ConfiguredUuid,
  type ConfiguredUuidKind,
} from './configured-uuid-check';

const STORAGE_PREFIX = 'adt-config-uuid-check:';

/** true = exists, false = the server answered 404, null = could not tell. */
async function uuidExists(kind: ConfiguredUuidKind, uuid: string): Promise<boolean | null> {
  try {
    await openmrsFetch(`${restBaseUrl}/${kind}/${encodeURIComponent(uuid)}?v=custom:(uuid)`);
    return true;
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    return status === 404 ? false : null;
  }
}

/** A short stable hash of the set of uuids, so a config change triggers a fresh check. */
function fingerprint(items: Array<ConfiguredUuid>) {
  const text = items
    .map((i) => `${i.kind}:${i.uuid}`)
    .sort()
    .join('|');
  let hash = 5381;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  }
  return `${items.length}-${(hash >>> 0).toString(36)}`;
}

/**
 * Checks once per browser session that every configured ADT / ward-discharge uuid exists.
 * Results are kept in sessionStorage per config fingerprint, so the lookups (one per distinct
 * uuid, six at a time) run once per session, not on every dashboard visit.
 */
export function useConfiguredUuidCheck() {
  const { adt, wardDischarge } = useConfig<ConfigObject>();
  const enabled = adt?.checkConfiguredUuids !== false;
  const items = useMemo(
    () => (enabled ? collectConfiguredUuids({ adt, wardDischarge }) : []),
    [enabled, adt, wardDischarge],
  );
  const key = enabled && items.length ? STORAGE_PREFIX + fingerprint(items) : null;

  const { data } = useSWRImmutable<Array<ConfiguredUuid>>(key, async () => {
    const cached = sessionStorage.getItem(key);
    if (cached) return JSON.parse(cached);
    const missing = await findMissingUuids(items, uuidExists);
    sessionStorage.setItem(key, JSON.stringify(missing));
    if (missing.length) {
      console.warn('[admissions] Configured uuids not found on the server:', missing);
    }
    return missing;
  });

  return { missing: data ?? [] };
}
