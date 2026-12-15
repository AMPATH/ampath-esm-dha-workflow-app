import React, { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  Dropdown,
  Pagination,
  Search,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TabList,
  Tabs,
  Tag,
  SkeletonText,
} from '@carbon/react';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import LiveStatus, { useAutoRefresh } from '../../shared/ui/live-status/live-status.component';
import { useMaximizedWorkspace } from '../../shared/utils/workspace-window';
import { getServiceQueueDailyPatientListReport } from '../service-queues.resource';
import { type ServiceQueueReportPatientList } from '../../shared/types';
import styles from './checked-in-patients.workspace.scss';
import { WorkspaceFrame } from '../../shared/ui/workspace-footer/workspace-footer.component';

export const CHECKED_IN_PATIENTS_WORKSPACE = 'checked-in-patients-workspace';

export interface CheckedInPatientsWorkspaceProps {
  serviceUuid: string;
  locationUuid: string;
  /** Service name for the subtitle, e.g. "Triage". */
  serviceName?: string;
  /** List already loaded by the queue page: shown straight away while fresh data loads. */
  initialPatients?: ServiceQueueReportPatientList[];
}

type StatusFilter = 'all' | 'served' | 'pending';
const STATUS_TABS: StatusFilter[] = ['all', 'served', 'pending'];
const PAGE_SIZES = [10, 20, 50, 100];
const ALL_ROOMS = '';

const isServed = (p: ServiceQueueReportPatientList) => (p.served_status ?? '').toUpperCase() === 'SERVED';

const clean = (v?: string | number | null) => {
  const s = v === null || v === undefined ? '' : String(v).trim();
  return s && s.toUpperCase() !== 'NULL' ? s : '';
};

const splitIds = (v?: string) =>
  clean(v)
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x && x.toUpperCase() !== 'NULL');

const sentenceCase = (v: string) => (v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : v);

const formatSex = (g?: string) => {
  const v = clean(g).toUpperCase();
  return v === 'F' || v === 'M' ? v : clean(g) || '—';
};

const formatGender = (g?: string) => {
  const v = clean(g).toUpperCase();
  return v === 'F' ? 'Female' : v === 'M' ? 'Male' : clean(g) || '—';
};

/** O3 workspace (side drawer): today's checked-in patients for a service. */
const CheckedInPatientsWorkspace: React.FC<Workspace2DefinitionProps<CheckedInPatientsWorkspaceProps>> = ({
  workspaceProps,
  windowName,
  closeWorkspace,
}) => {
  useMaximizedWorkspace(windowName);

  // Esc closes the drawer, like the header's ✕.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && void closeWorkspace({ closeWindow: true });
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeWorkspace]);

  const { serviceUuid, locationUuid, serviceName, initialPatients } =
    workspaceProps ?? ({} as CheckedInPatientsWorkspaceProps);

  // Own fetch so the list stays current while the drawer is open.
  // Loaded only when the drawer opens. Refreshed by the shared auto-refresh (config interval,
  // idle pause, backoff) rather than SWR polling / refetch-on-focus, to keep server load low.
  const { data, error, isValidating, isLoading, mutate } = useSWR(
    serviceUuid && locationUuid ? ['checked-in-patients', serviceUuid, locationUuid] : null,
    () => getServiceQueueDailyPatientListReport(serviceUuid, locationUuid),
    { fallbackData: initialPatients, revalidateOnFocus: false, revalidateOnReconnect: false },
  );
  /** First load with nothing to show yet: skeletons instead of zeros. */
  const firstLoad = isLoading && !initialPatients?.length;
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  useEffect(() => {
    if (data && !isValidating && !firstLoad) setLastUpdated(new Date());
  }, [data, isValidating, firstLoad]);
  const autoRefresh = useAutoRefresh(() => void mutate(), lastUpdated, true, !!error);

  const [search, setSearch] = useState('');
  const [statusIndex, setStatusIndex] = useState(0);
  const status = STATUS_TABS[statusIndex];
  const [room, setRoom] = useState<string>(ALL_ROOMS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);

  const patients = useMemo(() => data ?? [], [data]);
  const servedCount = useMemo(() => patients.filter(isServed).length, [patients]);
  const rooms = useMemo(
    () => Array.from(new Set(patients.map((p) => clean(p.queue_room_name)).filter(Boolean))).sort(),
    [patients],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      if (status === 'served' && !isServed(p)) return false;
      if (status === 'pending' && isServed(p)) return false;
      if (room && clean(p.queue_room_name) !== room) return false;
      if (!q) return true;
      return [p.person_name, p.phone_number, p.identifiers].some((v) => clean(v).toLowerCase().includes(q));
    });
  }, [patients, search, status, room]);

  useEffect(() => setPage(1), [search, status, room]);

  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const offset = (currentPage - 1) * pageSize;
  const pageRows = filtered.slice(offset, offset + pageSize);

  const tabs = [
    { label: 'All', count: patients.length },
    { label: 'Served', count: servedCount },
    { label: 'Not yet served', count: patients.length - servedCount },
  ];

  const summary = [
    'Today',
    serviceName,
    `${patients.length} ${patients.length === 1 ? 'patient' : 'patients'} checked in`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Workspace2 title="Checked-in patients">
      <WorkspaceFrame onClose={() => void closeWorkspace({ closeWindow: true })}>
        <div className={styles.layout}>
          <div className={styles.summaryRow}>
            {firstLoad ? (
              <SkeletonText className={styles.summarySkeleton} />
            ) : (
              <p className={styles.summary}>{summary}</p>
            )}
            <div className={styles.status}>
              <LiveStatus
                lastUpdated={lastUpdated}
                failed={!!error}
                refreshing={isLoading || isValidating}
                onRefresh={() => void mutate()}
                refreshLabel="Refresh checked-in patients"
                autoRefresh={autoRefresh}
              />
            </div>
          </div>

          {/* ---------- Status tabs ---------- */}
          <Tabs selectedIndex={statusIndex} onChange={({ selectedIndex }) => setStatusIndex(selectedIndex)}>
            <TabList contained aria-label="Filter by status" className={styles.tabs}>
              {tabs.map((t) => (
                <Tab key={t.label}>
                  {t.label}{' '}
                  {firstLoad ? (
                    <span className={`${styles.tabCount} ${styles.tabCountLoading}`} aria-hidden />
                  ) : (
                    <span className={styles.tabCount}>{t.count}</span>
                  )}
                </Tab>
              ))}
            </TabList>
          </Tabs>

          <div className={styles.panel}>
            {/* ---------- Toolbar: count left, room + search right ---------- */}
            <div className={styles.toolbar}>
              <p className={styles.resultCount} aria-live="polite">
                {firstLoad
                  ? 'Loading patients…'
                  : filtered.length === patients.length
                    ? `${patients.length} ${patients.length === 1 ? 'patient' : 'patients'}`
                    : `${filtered.length} of ${patients.length} patients`}
              </p>
              <div className={styles.filterFields}>
                {rooms.length > 1 && (
                  <Dropdown
                    id="checked-in-room-filter"
                    size="md"
                    titleText="Room"
                    hideLabel
                    label="All rooms"
                    items={[ALL_ROOMS, ...rooms]}
                    itemToString={(r) => (r ? r : 'All rooms')}
                    selectedItem={room}
                    onChange={({ selectedItem }) => setRoom(selectedItem ?? ALL_ROOMS)}
                    className={styles.roomFilter}
                  />
                )}
                <Search
                  size="md"
                  labelText="Search patients"
                  placeholder="Search name, phone or ID"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={styles.search}
                />
              </div>
            </div>

            {/* ---------- Table ---------- */}
            <div className={styles.tableWrap}>
              <Table size="md" useZebraStyles={false} className={styles.table} aria-busy={firstLoad || undefined}>
                <TableHead>
                  <TableRow>
                    <TableHeader className={styles.indexCol}>No.</TableHeader>
                    <TableHeader>Name</TableHeader>
                    <TableHeader className={styles.nowrap}>Age · Sex</TableHeader>
                    <TableHeader>Phone Number</TableHeader>
                    <TableHeader>Identifiers</TableHeader>
                    <TableHeader>Checked in to</TableHeader>
                    <TableHeader>Now in</TableHeader>
                    <TableHeader>Status</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {firstLoad &&
                    [0, 1, 2, 3, 4, 5].map((row) => (
                      <TableRow key={`skeleton-${row}`} aria-hidden>
                        {[0, 1, 2, 3, 4, 5, 6, 7].map((cell) => (
                          <TableCell key={cell}>
                            <SkeletonText className={styles.cellSkeleton} />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  {!firstLoad && pageRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className={styles.emptyCell}>
                        {patients.length === 0
                          ? 'No patients checked in yet today.'
                          : 'No patients match these filters.'}
                      </TableCell>
                    </TableRow>
                  )}
                  {pageRows.map((p, i) => {
                    const ids = splitIds(p.identifiers);
                    const age = clean(p.age);
                    const currentRoom = clean(p.current_queue_room);
                    return (
                      <TableRow key={`${p.queue_entry_id}-${p.patient_uuid}`}>
                        <TableCell className={styles.indexCol}>{offset + i + 1}</TableCell>
                        <TableCell className={styles.nameCell}>{clean(p.person_name) || '—'}</TableCell>
                        <TableCell className={styles.nowrap}>
                          {age === '' ? '—' : Number(age) < 1 ? '< 1' : age}
                          <span className={styles.sex} title={formatGender(p.gender)}>
                            {' · '}
                            {formatSex(p.gender)}
                          </span>
                        </TableCell>
                        <TableCell className={styles.muted}>{clean(p.phone_number) || '—'}</TableCell>
                        <TableCell>
                          {ids.length ? (
                            <div className={styles.identifiers}>
                              {ids.map((id) => (
                                <span key={id} className={styles.identifier}>
                                  {id}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className={styles.muted}>—</span>
                          )}
                        </TableCell>
                        <TableCell className={styles.roomCell}>{clean(p.queue_room_name) || '—'}</TableCell>
                        <TableCell className={currentRoom ? styles.roomCell : styles.muted}>
                          {currentRoom || '—'}
                        </TableCell>
                        <TableCell>
                          <Tag size="sm" type={isServed(p) ? 'green' : 'gray'}>
                            {isServed(p) ? 'Served' : sentenceCase(clean(p.served_status)) || 'Not served'}
                          </Tag>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {filtered.length > 0 && (
                <Pagination
                  className={styles.pagination}
                  size="md"
                  page={currentPage}
                  pageSize={pageSize}
                  pageSizes={PAGE_SIZES}
                  totalItems={filtered.length}
                  itemsPerPageText="Patients per page:"
                  onChange={({ page: nextPage, pageSize: nextSize }) => {
                    if (nextSize !== pageSize) {
                      setPageSize(nextSize);
                      setPage(1);
                    } else {
                      setPage(nextPage);
                    }
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </WorkspaceFrame>
    </Workspace2>
  );
};

export default CheckedInPatientsWorkspace;
