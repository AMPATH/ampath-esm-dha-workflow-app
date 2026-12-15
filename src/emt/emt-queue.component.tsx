import React, { useEffect, useMemo, useState } from 'react';
import {
  ActionableNotification,
  Button,
  Pagination,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabList,
  TabPanel,
  TabPanels,
  Tag,
  InlineLoading,
} from '@carbon/react';
import { ArrowRight, Renew, HealthCross } from '@carbon/react/icons';
import { launchWorkspace2, navigate, showSnackbar, useSession } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';

import styles from './emt-queue.scss';
import paginatedStyles from '../shared/ui/paginated/paginated.scss';
import EmptyState from '../billing/dashboard/v3/shared/empty-state.component';
import TableToolbar from '../billing/dashboard/v3/shared/table-toolbar.component';
import TableSkeleton from '../billing/dashboard/v2/shared/table-skeleton.component';
import { humanize } from '../billing/dashboard/v2/shared/table-format';
import PageHeader from '../shared/ui/page-header/page-header.component';
import OverviewCard from '../shared/ui/overview-card/overview-card.component';
import SummaryPanel, { type SummaryItem } from '../shared/ui/summary-panel/summary-panel.component';
import { EMT_HANDOVER_WORKSPACE } from './handover-modal/handover-modal.component';
import { usePendingReferrals, EMT_PENDING_KEY } from './emt.resource';
import { fetchClientByCrId, clientDisplayName } from './cr-lookup.resource';
import { EmtApiError, type EmtReferralRow } from './types/emt.types';
import { searchPatientByCrNumber } from '../resources/patient-search.resource';
import { IdentifierTypesUuids } from '../resources/identifier-types';

const COLUMN_COUNT = 9;

/** "just now", "12m ago", "2h 5m ago" */
const relativeTime = (iso?: string) => {
  if (!iso) return '—';
  const mins = dayjs().diff(dayjs(iso), 'minute');
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs >= 48) return `${Math.floor(hrs / 24)}d ago`;
  const rem = mins % 60;
  return rem ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
};

const EmtQueue: React.FC = () => {
  const { t } = useTranslation();
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid ?? '';
  const [searchString, setSearchString] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [pageIndex, setPageIndex] = useState(0); // 0-based page for server offset
  const [rows, setRows] = useState<EmtReferralRow[]>([]);
  const [globalError, setGlobalError] = useState<string>('');

  const limit = pageSize;
  const offset = pageIndex * pageSize;

  const { referrals, count, isLoading, error, mutate } = usePendingReferrals(limit, offset, locationUuid);

  // Surface upstream errors visibly (network / auth / 5xx) with a retry path.
  useEffect(() => {
    if (!error) {
      setGlobalError('');
      return;
    }
    if (error instanceof EmtApiError) {
      const { status } = error;
      if (status === 401 || status === 403) {
        setGlobalError('Your session may have expired. Please re-authenticate and retry.');
      } else if (status >= 500 || status === 0) {
        setGlobalError('The EMT service is temporarily unavailable. Please retry.');
      } else if (status === 404) {
        setGlobalError('No pending referrals found for this facility.');
      } else {
        setGlobalError(error.message || 'Failed to load referrals.');
      }
    } else {
      setGlobalError('Unable to reach the EMT service. Please check your connection and retry.');
    }
  }, [error]);

  // Map the fetched page into display rows.
  useEffect(() => {
    const mapped: EmtReferralRow[] = (referrals ?? []).map((r) => ({
      ...r,
      patientName: r.cr_id, // placeholder until CR resolves
      crLoading: true,
    }));
    setRows(mapped);

    // Lazy CR enrichment: fetch each row's CR record in parallel. A failed
    // lookup degrades the row (keeps cr_id, marks "details unavailable")
    // rather than failing the whole queue.
    let cancelled = false;
    mapped.forEach(async (row, idx) => {
      try {
        const client = await fetchClientByCrId(row.cr_id, locationUuid);
        if (cancelled) return;
        setRows((prev) => {
          const next = [...prev];
          if (!next[idx]) return prev;
          next[idx] = {
            ...next[idx],
            client: client ?? undefined,
            patientName: clientDisplayName(client, row.cr_id),
            crLoading: false,
            crError: client ? undefined : 'Patient details unavailable',
          };
          return next;
        });
      } catch {
        if (cancelled) return;
        setRows((prev) => {
          const next = [...prev];
          if (!next[idx]) return prev;
          next[idx] = {
            ...next[idx],
            crLoading: false,
            crError: 'Patient details unavailable',
          };
          return next;
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [referrals, locationUuid]);

  // Newest first, then the client-side search filter.
  const visibleRows = useMemo(() => {
    const sorted = [...rows].sort((a, b) => dayjs(b.requested_at).valueOf() - dayjs(a.requested_at).valueOf());
    const q = searchString.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (r) =>
        r.patientName?.toLowerCase().includes(q) ||
        r.cr_id?.toLowerCase().includes(q) ||
        r.case_number?.toLowerCase().includes(q) ||
        r.ambulance_fr_code?.toLowerCase().includes(q),
    );
  }, [rows, searchString]);

  const showSkeleton = isLoading && rows.length === 0;

  // Overview tiles. The total comes from the server; the time-based ones from the referrals loaded.
  const waits = rows.map((r) => dayjs().diff(dayjs(r.requested_at), 'minute')).filter((m) => !Number.isNaN(m));
  const newLastHour = waits.filter((m) => m < 60).length;
  const waitingLong = waits.filter((m) => m >= 60).length;
  const oldest = rows.reduce<EmtReferralRow | undefined>(
    (acc, r) => (!acc || dayjs(r.requested_at).isBefore(dayjs(acc.requested_at)) ? r : acc),
    undefined,
  );
  const partial = count > rows.length;
  const scopeNote = partial ? `In the ${rows.length} shown` : undefined;
  const overview: SummaryItem[] = [
    { label: 'Awaiting handover', value: count ?? 0, note: 'Pending referrals' },
    { label: 'New in the last hour', value: newLastHour, note: scopeNote ?? 'Requested < 1h ago' },
    { label: 'Waiting over 1 hour', value: waitingLong, note: scopeNote ?? 'Requested ≥ 1h ago', attention: true },
    {
      label: 'Longest wait',
      value: oldest ? relativeTime(oldest.requested_at).replace(' ago', '') : '—',
      note: oldest ? `Since ${dayjs(oldest.requested_at).format('DD MMM, HH:mm')}` : '\u00a0',
    },
  ].map((item) => ({ ...item, attention: Boolean(item.attention) && Number(item.value) > 0 }));

  const handleRefresh = async () => {
    try {
      await mutate();
    } catch {
      showSnackbar({ kind: 'error', title: 'Refresh failed', subtitle: '' });
    }
  };

  const handleHandoverComplete = async (referral: EmtReferralRow) => {
    // Refresh from the source of truth — don't just splice locally.
    mutate();
    showSnackbar({
      kind: 'success',
      title: 'Handover complete',
      subtitle: `Starting visit for ${referral.patientName} (${referral.case_number}).`,
    });
    // EmtQueue is mounted as a bare extension (no React Router ancestor), so
    // cross-app navigation has to go through the shell's navigate() rather
    // than react-router's useNavigate — and there's no router `state` channel
    // either, so the CR id travels via a query param and the target screen
    // re-resolves the CR record itself.
    //
    // Confirm the CR record is actually fetchable before searching OpenMRS —
    // a referral with a cr_id that's since become unreachable in the Client
    // Registry is a distinct, actionable problem from "not yet in AMRS".
    const client = await fetchClientByCrId(referral.cr_id, locationUuid);
    if (!client) {
      showSnackbar({
        kind: 'warning',
        title: 'Could not load patient details from the Client Registry',
        subtitle: `CR ${referral.cr_id} could not be reached — search manually to continue.`,
      });
      navigate({ to: `\${openmrsSpaBase}/home/registry?emtCrId=${encodeURIComponent(referral.cr_id)}` });
      return;
    }

    // If the patient already exists in AMRS (registered on an earlier visit),
    // skip straight to their chart. Otherwise fall back to the registry
    // screen so staff complete registration manually — it re-resolves the
    // same CR record and loads it there, ready to register.
    let amrsPatientUuid: string | undefined;
    try {
      const resp = await searchPatientByCrNumber(referral.cr_id);
      amrsPatientUuid = (resp.results ?? []).find((p) =>
        p.identifiers?.some(
          (id) =>
            id.identifier === referral.cr_id &&
            id.identifierType?.uuid === IdentifierTypesUuids.CLIENT_REGISTRY_NO_UUID,
        ),
      )?.uuid;
    } catch {
      // Registration-status check failed — fall back to the manual registry path below.
    }

    navigate({
      to: amrsPatientUuid
        ? `\${openmrsSpaBase}/patient/${amrsPatientUuid}/chart`
        : `\${openmrsSpaBase}/home/registry?emtCrId=${encodeURIComponent(referral.cr_id)}`,
    });
  };

  // The backend returned 404 during initiate/verify — another facility/user
  // already handled this referral, or it no longer exists.
  const handleReferralUnavailable = (referral: EmtReferralRow, reason: string) => {
    mutate();
    showSnackbar({
      kind: 'warning',
      title: 'Referral no longer available',
      subtitle:
        reason ||
        `${referral.patientName || referral.cr_id} (${referral.case_number}) could not be found — it may have already been handled.`,
    });
  };

  const openHandover = (target: EmtReferralRow) => {
    if (!locationUuid) {
      showSnackbar({ kind: 'error', title: 'No default location selected', subtitle: '' });
      return;
    }
    launchWorkspace2(EMT_HANDOVER_WORKSPACE, {
      workspaceTitle: 'EMT Handover',
      referral: target,
      locationUuid,
      onHandoverComplete: handleHandoverComplete,
      onReferralUnavailable: handleReferralUnavailable,
    });
  };

  const refreshButton = (
    <Button kind="tertiary" size="sm" renderIcon={Renew} onClick={handleRefresh} disabled={isLoading}>
      {isLoading ? 'Refreshing…' : 'Refresh'}
    </Button>
  );

  return (
    <div className={styles.container}>
      <PageHeader title="EMT / Referral" />

      <OverviewCard
        title="Referral overview"
        icon={<HealthCross size={20} />}
        actions={refreshButton}
        className={styles.overviewCard}
      >
        <p className={styles.subtitle}>Incoming ambulance and EMT referrals awaiting handover.</p>
        <SummaryPanel items={overview} loading={showSkeleton} ariaLabel="Referral overview" columns={4} inline />
      </OverviewCard>

      <div className={styles.tabsSection}>
        <Tabs>
          <TabList contained aria-label="EMT referrals" scrollDebounceWait={200}>
            <Tab>
              Pending referrals
              {!showSkeleton && <span className={styles.tabCount}>{count ?? 0}</span>}
            </Tab>
          </TabList>
          <TabPanels>
            <TabPanel>
              <div className={styles.panel}>
                {globalError && (
                  <ActionableNotification
                    kind="error"
                    inline
                    lowContrast
                    hideCloseButton
                    title="Could not load referrals"
                    subtitle={globalError}
                    actionButtonLabel="Retry"
                    onActionButtonClick={handleRefresh}
                    className={styles.errorBanner}
                  />
                )}

                {showSkeleton ? (
                  <div role="progressbar" aria-label="Loading referrals">
                    <TableSkeleton columns={COLUMN_COUNT} rows={5} />
                  </div>
                ) : rows.length === 0 && !globalError ? (
                  <EmptyState
                    message="No pending EMT referrals for your facility."
                    hint="New ambulance referrals appear here. Use Refresh to check again."
                  />
                ) : rows.length === 0 ? null : (
                  <>
                    <TableToolbar
                      id="emt-queue"
                      search={searchString}
                      onSearch={setSearchString}
                      searchPlaceholder={t('searchThisList', 'Search this list')}
                    />
                    {visibleRows.length === 0 ? (
                      <EmptyState
                        message="No referrals match your search."
                        hint="Try a name, CR ID, case number or ambulance."
                      />
                    ) : (
                      <div className={styles.tableCard}>
                        <Table size="sm" useZebraStyles aria-label="EMT referrals">
                          <TableHead>
                            <TableRow>
                              <TableHeader className={styles.numCol}>#</TableHeader>
                              <TableHeader>Patient</TableHeader>
                              <TableHeader>Case number</TableHeader>
                              <TableHeader>Ambulance</TableHeader>
                              <TableHeader>Requested</TableHeader>
                              <TableHeader>Interventions</TableHeader>
                              <TableHeader>Referral notes</TableHeader>
                              <TableHeader>Status</TableHeader>
                              <TableHeader className={styles.rowAction}>
                                <span className={styles.srOnly}>Actions</span>
                              </TableHeader>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {visibleRows.map((r, index) => (
                              <TableRow key={r.submission_id}>
                                <TableCell className={styles.numCol}>{offset + index + 1}</TableCell>
                                <TableCell>
                                  <div className={styles.patientCell}>
                                    <span className={styles.patientName}>
                                      {r.patientName}
                                      {r.crLoading && <InlineLoading className={styles.crLoading} description="" />}
                                    </span>
                                    {r.patientName !== r.cr_id && <span className={styles.secondary}>{r.cr_id}</span>}
                                    {r.crError && <span className={styles.secondary}>({r.crError})</span>}
                                  </div>
                                </TableCell>
                                <TableCell className={styles.nowrap}>{r.case_number}</TableCell>
                                <TableCell className={styles.nowrap}>{r.ambulance_fr_code || '—'}</TableCell>
                                <TableCell>
                                  <div className={styles.timeCell}>
                                    <span>{relativeTime(r.requested_at)}</span>
                                    <span className={styles.secondary}>
                                      {r.requested_at ? dayjs(r.requested_at).format('DD MMM, HH:mm') : ''}
                                    </span>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  {(r.interventions ?? []).length ? (
                                    <div className={styles.tags}>
                                      {r.interventions.map((iv) => (
                                        <Tag key={iv} size="sm" type="gray">
                                          {iv}
                                        </Tag>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className={styles.none}>—</span>
                                  )}
                                </TableCell>
                                <TableCell className={styles.notesCell}>
                                  {r.referral_notes || <span className={styles.none}>—</span>}
                                </TableCell>
                                <TableCell>
                                  <Tag size="sm" type="warm-gray" title={r.status}>
                                    {humanize(r.status ?? 'pending')}
                                  </Tag>
                                </TableCell>
                                <TableCell className={styles.rowAction}>
                                  <Button
                                    kind="tertiary"
                                    size="sm"
                                    renderIcon={ArrowRight}
                                    onClick={() => openHandover(r)}
                                  >
                                    Handover
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {visibleRows.length > 0 && (
                      <Pagination
                        className={paginatedStyles.pagination}
                        size="md"
                        forwardText={t('nextPage', 'Next page')}
                        backwardText={t('previousPage', 'Previous page')}
                        itemsPerPageText="Referrals per page:"
                        page={pageIndex + 1}
                        pageSize={pageSize}
                        pageSizes={[10, 20, 50]}
                        totalItems={count}
                        onChange={({ pageSize: ps, page }) => {
                          if (ps !== pageSize) {
                            setPageSize(ps);
                            setPageIndex(0);
                          } else {
                            setPageIndex(page - 1);
                          }
                        }}
                      />
                    )}
                  </>
                )}
              </div>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </div>
    </div>
  );
};

export default EmtQueue;
export { EMT_PENDING_KEY };
