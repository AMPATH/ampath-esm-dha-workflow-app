import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ProgressBar, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import { claimVisitToken, useFacilityClaimVisits } from '../../../billing-claims.resource';
import { fetchPreauthPreviewRowsForTokens, type PreauthPreviewRow } from '../../../../claims/claims.resource';
import type { ConfigObject } from '../../../../config-schema';
import {
  enrichElectiveHolds,
  fetchElectiveHolds,
  type ElectiveHoldRow,
} from '../../v3/preauth/elective/elective-preauth.resource';
import { PREAUTH_BUCKETS, preauthBucketKeyForStatus, type StatusBucket } from './claim-status';
import PreauthPreviewTable from './preauths-datatables/preauth-preview-table.component';
import styles from './facility-bills.component.scss';

/** When HIE preview omits doctor profiles (common for PENDING elective), use the hold provider. */
function withElectiveDoctorFallback(rows: PreauthPreviewRow[], holds: ElectiveHoldRow[]): PreauthPreviewRow[] {
  if (!holds.length) return rows;
  return rows.map((row) => {
    if (row.practitionerRegistrationNumber?.trim()) return row;
    const token = String(row.consentToken ?? '').trim();
    const code = String(row.interventionCode ?? '').trim().toUpperCase();
    const hold = holds.find(
      (h) =>
        String(h.consentToken ?? '').trim() === token &&
        String(h.interventionCode ?? '').trim().toUpperCase() === code,
    );
    const reg = String(hold?.providerNationalId ?? '').trim();
    if (!reg && !hold?.providerDisplay) return row;
    return {
      ...row,
      practitionerRegistrationNumber: reg || row.practitionerRegistrationNumber,
      doctorName: row.doctorName || hold?.providerDisplay || '',
    };
  });
}

const defaultBucketKey = (buckets: StatusBucket[]): string =>
  (buckets.find((b) => b.key === 'pending') ?? buckets[0])?.key ?? '';

interface PreauthsProps {
  locationUuid: string;
  billingDate: string;
}

/**
 * Preauthorisations Status — HIE preview rows for:
 * - claim-visit consent tokens on the selected billing date
 * - elective hold consent tokens for this facility (pre-visit; not on claim visits)
 */
/**
 * Last answer per facility and date, kept for the session: opening Status again shows it at
 * once while a fresh check runs, instead of an empty skeleton for the whole round of calls.
 */
const lastPreviews = new Map<string, PreauthPreviewRow[]>();

const Preauths: React.FC<PreauthsProps> = ({ locationUuid, billingDate }) => {
  const config = useConfig<ConfigObject>();
  const [statusFilter, setStatusFilter] = useState<string>(() => defaultBucketKey(PREAUTH_BUCKETS));
  const cacheKey = `${locationUuid}|${billingDate}`;
  const [rows, setRows] = useState<PreauthPreviewRow[]>(() => lastPreviews.get(cacheKey) ?? []);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const runId = useRef(0);

  const {
    claimVisits,
    loading: visitsLoading,
    reload: reloadVisits,
  } = useFacilityClaimVisits(locationUuid, billingDate);

  // `force` skips the short cache that stops the several places reading this endpoint from
  // each paying for the same call. Refresh is someone asking for the current answer, so it
  // goes to the HIE; the load that happens on its own is content to share.
  const loadPreviews = useCallback(
    async (force = false) => {
      if (!locationUuid) return;
      const run = ++runId.current;
      const isCancelled = () => run !== runId.current;
      const cached = lastPreviews.get(cacheKey);
      setRows(cached ?? []);

      const claimTokens = (claimVisits ?? []).map(claimVisitToken).filter(Boolean);
      let electiveTokens: string[] = [];
      let enrichedHolds: ElectiveHoldRow[] = [];
      try {
        const holds = await fetchElectiveHolds({ locationUuid });
        if (isCancelled()) return;
        enrichedHolds = await enrichElectiveHolds(
          holds,
          config.electivePreauth?.clientRegistryIdentifierTypeUuid,
        );
        if (isCancelled()) return;
        electiveTokens = [
          ...new Set(
            enrichedHolds.map((h) => String(h.consentToken ?? '').trim()).filter(Boolean),
          ),
        ];
      } catch {
        // Claim-visit Status still works if elective holds cannot be listed.
      }
      if (isCancelled()) return;

      const tokens = [...new Set([...claimTokens, ...electiveTokens])];
      if (!tokens.length) {
        setRows([]);
        setProgress(null);
        lastPreviews.set(cacheKey, []);
        return;
      }
      setProgress({ done: 0, total: tokens.length });
      const previewRows = await fetchPreauthPreviewRowsForTokens(tokens, locationUuid, {
        force,
        isCancelled,
        onProgress: ({ rows: soFar, done, total }) => {
          setProgress({ done, total });
          // With a previous answer on screen, keep it until the new one is complete rather
          // than letting the counts drop to zero and climb back; without one, fill in as we go.
          if (!cached) setRows(withElectiveDoctorFallback(soFar, enrichedHolds));
        },
      });
      if (isCancelled()) return;
      const merged = withElectiveDoctorFallback(previewRows, enrichedHolds);
      lastPreviews.set(cacheKey, merged);
      setRows(merged);
      setProgress(null);
    },
    [claimVisits, locationUuid, cacheKey, config.electivePreauth?.clientRegistryIdentifierTypeUuid],
  );

  // A new date (or facility): stop the old round of calls and show that date's last answer,
  // if any, rather than the previous date's rows while its claims load.
  // Declared before the load below, so on a new date it clears first and the load then starts.
  useEffect(() => {
    runId.current += 1;
    setRows(lastPreviews.get(cacheKey) ?? []);
    setProgress(null);
  }, [cacheKey]);

  useEffect(() => {
    if (visitsLoading) return;
    loadPreviews();
  }, [visitsLoading, loadPreviews]);

  // Leaving stops the round of calls still to be made
  useEffect(
    () => () => {
      runId.current += 1;
    },
    [],
  );

  const handleRefresh = useCallback(() => {
    lastPreviews.delete(cacheKey);
    reloadVisits();
    loadPreviews(true);
  }, [reloadVisits, loadPreviews, cacheKey]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const bucket of PREAUTH_BUCKETS) {
      map[bucket.key] = 0;
    }
    for (const row of rows) {
      const key = preauthBucketKeyForStatus(row.status);
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (!statusFilter) return rows;
    return rows.filter((r) => preauthBucketKeyForStatus(r.status) === statusFilter);
  }, [rows, statusFilter]);

  const statusTabItems: StatusBucket[] = [...PREAUTH_BUCKETS, { key: '', label: 'All', statuses: [] }];
  const statusTabIndex = Math.max(
    0,
    statusTabItems.findIndex((b) => b.key === statusFilter),
  );

  // Skeleton only until there's something to show; after that the bar reports the check
  const checking = visitsLoading || progress !== null;
  const loading = checking && rows.length === 0;

  // No answer for this date yet: the counts aren't known, so they pulse rather than read 0.
  // With an earlier answer on screen, its counts stay until the fresh check replaces them.
  const countsUnknown = checking && !lastPreviews.has(cacheKey);
  const countPill = (key: string) =>
    countsUnknown ? (
      <span className={styles.pillSkeleton} aria-label="Loading count" />
    ) : (
      <span className={styles.pill}>{key ? (counts[key] ?? 0) : rows.length}</span>
    );

  return (
    // Not `.panel`: the Preauthorizations tab that renders this has already drawn the box,
    // and a second one around the same table put a border inside a border. No heading or
    // blurb either — the dashboard tab names this, and its hint says what the two views
    // are for, including the doctor-consent resend that paragraph used to explain.
    <div className={styles.subPanel}>
      {/* Shown for the whole check, found rows or not: each claim is a separate call to SHA */}
      {progress ? (
        <ProgressBar
          className={styles.checkProgress}
          size="small"
          label="Checking preauths with SHA…"
          helperText={`${progress.done} of ${progress.total} claims`}
          value={progress.done}
          max={progress.total}
        />
      ) : null}
      <Tabs
        selectedIndex={statusTabIndex}
        onChange={({ selectedIndex }) => setStatusFilter(statusTabItems[selectedIndex]?.key ?? '')}
      >
        <TabList aria-label="Preauth statuses" className={styles.statusTabs} scrollDebounceWait={200}>
          {statusTabItems.map((bucket) => (
            <Tab key={bucket.key || 'all'}>
              {bucket.label}
              {countPill(bucket.key)}
            </Tab>
          ))}
        </TabList>
        <TabPanels>
          {statusTabItems.map((bucket) => (
            <TabPanel key={bucket.key || 'all'}>
              {statusFilter === bucket.key ? (
                <div className={styles.tableCard}>
                  <PreauthPreviewTable
                    rows={filteredRows}
                    locationUuid={locationUuid}
                    loading={loading}
                    onRefresh={handleRefresh}
                  />
                </div>
              ) : null}
            </TabPanel>
          ))}
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default Preauths;
