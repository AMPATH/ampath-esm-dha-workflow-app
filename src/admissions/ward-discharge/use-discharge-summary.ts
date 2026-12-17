import { useMemo } from 'react';
import useSWR from 'swr';
import { useConfig, useSession } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
import { useFacilityStatus } from '../../shared/ui/page-header/facility-status.resource';
import { buildDischargeSummaryModel, type DischargeSummaryModel } from './discharge-summary.model';
import { type DischargeSummaryTarget } from './open-discharge-summary';
import { loadDischargeSummarySources } from './ward-discharge.resource';

/**
 * The patient's discharge summary, ready to render. `data` is undefined while loading and null
 * when no summary has been saved.
 */
export function useDischargeSummary(
  { patientUuid, encounterUuid, before, visitDate }: DischargeSummaryTarget,
  /** Keep checking (every 15 s) while no summary exists, so one saved meanwhile is picked up. */
  { pollWhileMissing = false }: { pollWhileMissing?: boolean } = {},
) {
  const config = useConfig<ConfigObject>();
  const { facility, sessionLocationName } = useFacilityStatus();
  const locationUuid = useSession()?.sessionLocation?.uuid;

  const {
    data: sources,
    error,
    isLoading,
  } = useSWR(
    patientUuid
      ? ['ward-discharge-summary', patientUuid, encounterUuid ?? '', before ?? '', visitDate ?? '', locationUuid ?? '']
      : null,
    () => loadDischargeSummarySources(patientUuid, config, { encounterUuid, before, visitDate, locationUuid }),
    { revalidateOnFocus: false, refreshInterval: (latest) => (pollWhileMissing && latest === null ? 15000 : 0) },
  );

  // The facility comes from the registry, which may answer after the summary has loaded.
  const data = useMemo<DischargeSummaryModel | null | undefined>(
    () =>
      sources
        ? buildDischargeSummaryModel(
            {
              ...sources,
              facility: {
                name: facility?.officialName ?? sessionLocationName,
                code: facility?.frCode,
                kephLevel: facility?.kephLevel,
              },
            },
            config,
          )
        : (sources as null | undefined),
    [sources, facility, sessionLocationName, config],
  );

  return { data, error: error as Error | undefined, isLoading };
}
