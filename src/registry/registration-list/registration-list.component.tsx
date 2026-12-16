import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DatePicker,
  DatePickerInput,
  Pagination,
  Search,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { ArrowDown, ArrowUp, ChartColumn, UserMultiple, WarningAltFilled } from '@carbon/react/icons';
import useSWR from 'swr';
import { useSession } from '@openmrs/esm-framework';
import { type RegistrationQueueList } from '../types';
import { getRegistrationQueueList } from '../../service-queues/service-queues.resource';
import LiveStatus, { useAutoRefresh } from '../../shared/ui/live-status/live-status.component';
import OverviewCard from '../../shared/ui/overview-card/overview-card.component';
import SummaryPanel, { type SummaryItem } from '../../shared/ui/summary-panel/summary-panel.component';
import AgregateStatCard from '../../shared/ui/aggregate-stat-card/aggregate-stat-card';
import styles from './registration-list.component.scss';
import { launchMaximizedWorkspace } from '../../shared/utils/workspace-window';

const PAGE_SIZES = [10, 20, 50];

/** O3 side drawer that shows the registered patients list (registered-patients.workspace.tsx). */
export const REGISTERED_PATIENTS_WORKSPACE = 'registered-patients-workspace';

/** yyyy-mm-dd in local time, which is what the ETL endpoint expects. */
const toApiDate = (d: Date) => d.toLocaleDateString('en-CA');

/** Parses "yyyy-mm-dd" or "yyyy-mm-dd HH:mm:ss" as local time (Safari rejects the space form). */
const parseRegDate = (value?: string) => {
  if (!value) return null;
  const d = new Date(value.trim().replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
};

/** "14 Dec 2026, 08:30" — or just the date if the server sent no time. */
const formatRegDateTime = (value?: string) => {
  const d = parseRegDate(value);
  if (!d) return value || '—';
  const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const hasTime = /\d{1,2}:\d{2}/.test(value ?? '');
  return hasTime ? `${date}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : date;
};

const formatDisplayDate = (value?: string) => {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(d.getTime())
    ? value
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** "0" years means under one year old. */
const formatAge = (age?: number | null) => {
  if (age === null || age === undefined || (age as unknown) === '') return '—';
  return Number(age) < 1 ? '< 1' : String(age);
};

/** The ETL returns identifiers as one comma-separated string. */
const splitIdentifiers = (value?: string) =>
  (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

const DAY_MS = 24 * 60 * 60 * 1000;

/** The period of the same length just before [start, end] — e.g. yesterday for today. */
function previousPeriod(start: Date, end: Date): [Date, Date] {
  const days = Math.round((new Date(toApiDate(end)).getTime() - new Date(toApiDate(start)).getTime()) / DAY_MS) + 1;
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (days - 1));
  return [prevStart, prevEnd];
}

interface TrendBucket {
  key: string;
  label: string; // tooltip / axis text
  count: number;
}

/**
 * Registrations per hour (single day, when times are available) or per day (ranges).
 * Returns null when there is nothing meaningful to chart.
 */
function buildTrend(
  rows: RegistrationQueueList[],
  start: Date,
  end: Date,
): { mode: 'hour' | 'day'; buckets: TrendBucket[] } | null {
  if (rows.length === 0) return null;
  const startKey = toApiDate(start);
  const endKey = toApiDate(end);

  if (startKey === endKey) {
    const hours = rows
      .filter((r) => /\d{1,2}:\d{2}/.test(r.reg_date ?? ''))
      .map((r) => parseRegDate(r.reg_date)?.getHours())
      .filter((h): h is number => h !== undefined);
    if (hours.length === 0) return null; // server sent dates only — no hourly picture to draw
    // Show a normal working day, stretched if registrations fall outside it.
    const from = Math.min(7, ...hours);
    const to = Math.max(17, ...hours);
    const buckets: TrendBucket[] = [];
    for (let h = from; h <= to; h++) {
      const hh = String(h).padStart(2, '0');
      buckets.push({ key: hh, label: `${hh}:00`, count: hours.filter((x) => x === h).length });
    }
    return { mode: 'hour', buckets };
  }

  const days = Math.round((new Date(endKey).getTime() - new Date(startKey).getTime()) / DAY_MS) + 1;
  if (days > 62) return null; // bars would be too thin to read
  const counts = new Map<string, number>();
  rows.forEach((r) => {
    const d = parseRegDate(r.reg_date);
    if (d) counts.set(toApiDate(d), (counts.get(toApiDate(d)) ?? 0) + 1);
  });
  const buckets: TrendBucket[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const key = toApiDate(d);
    buckets.push({
      key,
      label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
      count: counts.get(key) ?? 0,
    });
  }
  return { mode: 'day', buckets };
}

/** A compact, dependency-free bar strip with the peak called out. */
function RegistrationTrend({ trend }: { trend: NonNullable<ReturnType<typeof buildTrend>> }) {
  const max = Math.max(...trend.buckets.map((b) => b.count), 1);
  const peak = trend.buckets.reduce((a, b) => (b.count > a.count ? b : a), trend.buckets[0]);
  const peakText =
    trend.mode === 'hour' ? `${peak.label}–${String(Number(peak.key) + 1).padStart(2, '0')}:00` : peak.label;
  const first = trend.buckets[0];
  const last = trend.buckets[trend.buckets.length - 1];

  return (
    <figure
      className={styles.trend}
      aria-label={`Registrations by ${trend.mode}. Busiest: ${peakText} with ${peak.count}.`}
    >
      <figcaption className={styles.trendCaption}>
        <span>By {trend.mode}</span>
        <span>
          Busiest <strong>{peakText}</strong> · {peak.count}
        </span>
      </figcaption>
      <div className={styles.trendBars} aria-hidden>
        {trend.buckets.map((b) => (
          <span
            key={b.key}
            className={`${styles.trendBar} ${b === peak && b.count > 0 ? styles.trendPeak : ''}`}
            style={{ height: `${b.count === 0 ? 0 : Math.max(8, (b.count / max) * 100)}%` }}
            title={`${b.label}: ${b.count}`}
          />
        ))}
      </div>
      <div className={styles.trendAxis} aria-hidden>
        <span>{first.label}</span>
        <span>{last.label}</span>
      </div>
    </figure>
  );
}

/* ---------------- Analytics (counts and percentages only) ---------------- */

const AGE_GROUPS = [
  { key: 'infant', label: '< 1', test: (a: number) => a < 1 },
  { key: 'u5', label: '1–4', test: (a: number) => a >= 1 && a < 5 },
  { key: 'child', label: '5–17', test: (a: number) => a >= 5 && a < 18 },
  { key: 'adult', label: '18–59', test: (a: number) => a >= 18 && a < 60 },
  { key: 'elder', label: '60+', test: (a: number) => a >= 60 },
] as const;

const isCrNumber = (id: string) => /^CR\d/i.test(id);
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function buildInsights(rows: RegistrationQueueList[]) {
  const total = rows.length;
  const ageCounts = AGE_GROUPS.map((g) => ({
    ...g,
    count: rows.filter((r) => r.age !== null && r.age !== undefined && g.test(Number(r.age))).length,
  }));
  let withCr = 0;
  let withNationalId = 0;
  let withNoId = 0;
  let withPhone = 0;
  let incomplete = 0;
  rows.forEach((r) => {
    const ids = splitIdentifiers(r.identifiers);
    if (ids.some(isCrNumber)) withCr++;
    if (ids.some((id) => !isCrNumber(id))) withNationalId++;
    if (ids.length === 0) withNoId++;
    const hasPhone = !!(r.phone_number ?? '').trim();
    if (hasPhone) withPhone++;
    if (ids.length === 0 || !hasPhone) incomplete++;
  });
  return { total, ageCounts, withCr, withNationalId, withNoId, withPhone, incomplete };
}

/* ---------------- Data ---------------- */

export type DateRange = [Date, Date];

export interface RegistrationsData {
  rows: RegistrationQueueList[];
  previousCount: number | null;
  isLoading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refreshing: boolean;
  refreshFailed: boolean;
  /** Re-fetch the current period; the numbers on screen stay until the new ones arrive. */
  refresh: () => Promise<void>;
}

const sortNewestFirst = (list: RegistrationQueueList[] | undefined) =>
  // Newest registration first (the server orders too; this covers older ETL builds).
  [...(list ?? [])].sort(
    (a, b) => (parseRegDate(b.reg_date)?.getTime() ?? 0) - (parseRegDate(a.reg_date)?.getTime() ?? 0),
  );

/**
 * Registrations for a date range, plus the previous period's count for the comparison pill.
 * Cached by SWR under the location + dates, so the page and its side drawer share one request.
 * Nothing refreshes on its own here (no polling, no refetch on focus): callers use useAutoRefresh,
 * which applies the configured interval, idle pause and backoff.
 */
export function useRegistrations(range: DateRange): RegistrationsData {
  const session = useSession();
  const locationUuid = session.sessionLocation?.uuid ?? '';
  const startDate = toApiDate(range[0]);
  const endDate = toApiDate(range[1]);
  const quiet = { revalidateOnFocus: false, revalidateOnReconnect: false, dedupingInterval: 30_000 };

  const current = useSWR(
    locationUuid ? ['registrations', locationUuid, startDate, endDate] : null,
    () => getRegistrationQueueList(locationUuid, startDate, endDate).then(sortNewestFirst),
    { ...quiet, keepPreviousData: false },
  );

  // The previous period (e.g. yesterday) doesn't change: load it once per range, never refresh it.
  const [prevStart, prevEnd] = previousPeriod(range[0], range[1]);
  const prevKey = locationUuid ? ['registrations', locationUuid, toApiDate(prevStart), toApiDate(prevEnd)] : null;
  const previous = useSWR(
    prevKey,
    // The comparison is a nice-to-have: never let it fail the main count.
    () => getRegistrationQueueList(locationUuid, toApiDate(prevStart), toApiDate(prevEnd)).catch(() => null),
    { ...quiet, revalidateIfStale: false },
  );

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  useEffect(() => {
    if (current.data && !current.isValidating) setLastUpdated(new Date());
  }, [current.data, current.isValidating]);

  const { mutate } = current;
  const refresh = useCallback(async () => {
    await mutate();
  }, [mutate]);

  const hasData = current.data !== undefined;
  const errorMessage = current.error
    ? current.error instanceof Error
      ? current.error.message
      : 'Could not load registered patients.'
    : null;

  return {
    rows: current.data ?? [],
    previousCount: previous.data ? previous.data.length : null,
    isLoading: current.isLoading,
    // Only a hard error when there's nothing to show; otherwise keep the last good numbers.
    error: hasData ? null : errorMessage,
    lastUpdated,
    refreshing: current.isValidating && !current.isLoading,
    refreshFailed: !!current.error,
    refresh,
  };
}

/** Does the range include today (so new registrations can still arrive)? */
export const rangeIncludesToday = (range: DateRange) => toApiDate(range[1]) >= toApiDate(new Date());

/* ---------------- Date range (From / To) ---------------- */

export const RegistrationDateRange: React.FC<{ range: DateRange; onChange: (range: DateRange) => void }> = ({
  range,
  onChange,
}) => {
  const today = useMemo(() => new Date(), []);
  return (
    <DatePicker
      datePickerType="range"
      dateFormat="d/m/Y"
      maxDate={today.getTime()}
      value={range}
      onChange={(dates: Date[]) => {
        // A range picker fires once with only the start date; wait for both ends.
        if (dates?.length === 2 && dates[0] && dates[1]) onChange([dates[0], dates[1]]);
      }}
      className={styles.datePicker}
    >
      <DatePickerInput id="reg-list-start" labelText="From" placeholder="dd/mm/yyyy" size="md" />
      <DatePickerInput id="reg-list-end" labelText="To" placeholder="dd/mm/yyyy" size="md" />
    </DatePicker>
  );
};

/* ---------------- Stat tiles ---------------- */

function describeRange(range: DateRange) {
  const start = toApiDate(range[0]);
  const end = toApiDate(range[1]);
  const isToday = start === end && start === toApiDate(new Date());
  if (start === end) {
    return {
      tileLabel: isToday ? 'Today' : formatDisplayDate(start),
      periodName: isToday ? 'yesterday' : 'the day before',
    };
  }
  return { tileLabel: `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`, periodName: 'the previous period' };
}

/**
 * Registered tile (count · change vs previous period · View list), then the key summaries in a
 * grey panel — the same "tile + inner panel" structure as the Search client card above.
 */
export const RegistrationTiles: React.FC<{
  data: RegistrationsData;
  range: DateRange;
  /** Shows "View list →" in the Registered tile, like Triage's "View patients →". */
  onToggleList?: () => void;
}> = ({ data, range, onToggleList }) => {
  const { rows, previousCount, isLoading, error } = data;
  const { tileLabel, periodName } = describeRange(range);
  const delta = previousCount === null ? null : rows.length - previousCount;
  const trend = useMemo(
    () => (isLoading || error ? null : buildTrend(rows, range[0], range[1])),
    [rows, range, isLoading, error],
  );
  const ins = useMemo(() => buildInsights(rows), [rows]);
  const hasRows = !isLoading && !error && rows.length > 0;

  const deltaPill =
    !isLoading && !error && delta !== null ? (
      <span
        className={`${styles.delta} ${delta > 0 ? styles.deltaUp : delta < 0 ? styles.deltaDown : ''}`}
        title={`${previousCount} registered ${periodName}`}
      >
        {delta > 0 && <ArrowUp size={12} />}
        {delta < 0 && <ArrowDown size={12} />}
        {delta === 0
          ? `Same as ${periodName}`
          : `${Math.abs(delta)} ${delta > 0 ? 'more' : 'fewer'} than ${periodName}`}
      </span>
    ) : null;

  const value = (v: number | string) => (isLoading ? '…' : error ? '—' : v);
  const ofTotal = (n: number) => `${pct(n, ins.total)}% of registrations`;
  const age = (key: string) => ins.ageCounts.find((g) => g.key === key)?.count ?? 0;
  const underFive = age('infant') + age('u5');
  const largestAge = ins.ageCounts.reduce((a, b) => (b.count > a.count ? b : a), ins.ageCounts[0]);

  const summaries: SummaryItem[] = [
    { label: 'Children under 5', value: underFive, note: ofTotal(underFive) },
    { label: 'Older adults (60+)', value: age('elder'), note: ofTotal(age('elder')) },
    {
      label: 'Incomplete records',
      value: ins.incomplete,
      note: 'Missing an ID or phone number',
      attention: ins.incomplete > 0,
    },
    { label: 'With a CR number', value: `${pct(ins.withCr, ins.total)}%`, note: `${ins.withNoId} with no ID` },
    {
      label: 'Reachable by phone',
      value: `${pct(ins.withPhone, ins.total)}%`,
      note: `${ins.total - ins.withPhone} without a number`,
    },
    { label: 'Largest age group', value: `${largestAge.label} yrs`, note: ofTotal(largestAge.count) },
  ];

  return (
    <div className={styles.tiles} aria-live="polite">
      <AgregateStatCard
        className={styles.registeredTile}
        title="Registered"
        label={tileLabel}
        totalCount={value(rows.length)}
        loading={isLoading}
        footnote={deltaPill}
        aside={trend ? <RegistrationTrend trend={trend} /> : undefined}
        detailsLabel="View list"
        onStatDetailsRequest={hasRows ? onToggleList : undefined}
      />

      {error ? (
        <div className={styles.messageTile} role="alert">
          <WarningAltFilled size={20} className={styles.errorIcon} />
          <div>
            <p className={styles.messageTitle}>Couldn&apos;t load registered patients</p>
            <p className={styles.messageText}>{error}</p>
          </div>
        </div>
      ) : !isLoading && rows.length === 0 ? (
        <div className={styles.messageTile}>
          <UserMultiple size={20} className={styles.emptyIcon} />
          <div>
            <p className={styles.messageTitle}>No registrations in this period</p>
            <p className={styles.messageText}>Summaries appear once patients are registered.</p>
          </div>
        </div>
      ) : (
        <SummaryPanel items={summaries} loading={isLoading} />
      )}
    </div>
  );
};

/* ---------------- Registered patients table ---------------- */

export const RegisteredPatientsTable: React.FC<{ data: RegistrationsData }> = ({ data }) => {
  const { rows, isLoading, error } = data;
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);

  // Back to the first page when the result set or the search changes.
  useEffect(() => setPage(1), [rows, query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.phone_number, r.identifiers].some((v) => (v ?? '').toString().toLowerCase().includes(q)),
    );
  }, [rows, query]);

  const offset = (page - 1) * pageSize;
  const pageRows = filtered.slice(offset, offset + pageSize);

  return (
    <section className={styles.listSection} aria-label="Registered patients list">
      <div className={styles.listToolbar}>
        <p className={styles.listCount}>
          {query ? (
            <>
              <strong>{filtered.length}</strong> of {rows.length} match
            </>
          ) : (
            <>
              <strong>{rows.length}</strong> registrations, newest first
            </>
          )}
        </p>
        <Search
          size="md"
          labelText="Search registered patients"
          placeholder="Search phone or ID"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={styles.search}
        />
      </div>

      <TableContainer className={styles.tableContainer}>
        <Table size="md" useZebraStyles={false}>
          <TableHead>
            <TableRow>
              {/* Names are intentionally not shown here (privacy); rows are numbered instead. */}
              <TableHeader className={styles.indexCol}>No.</TableHeader>
              <TableHeader className={styles.numCol}>Age (Years)</TableHeader>
              <TableHeader>Phone No</TableHeader>
              <TableHeader>Reg Date &amp; Time</TableHeader>
              <TableHeader>Identifiers</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading &&
              [0, 1, 2, 3, 4].map((row) => (
                <TableRow key={`skeleton-${row}`} aria-hidden>
                  {[0, 1, 2, 3, 4].map((cell) => (
                    <TableCell key={cell}>
                      <SkeletonText className={styles.cellSkeleton} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {!isLoading && (error || filtered.length === 0) && (
              <TableRow>
                <TableCell colSpan={5} className={styles.emptyCell}>
                  {error
                    ? "Couldn't load registered patients."
                    : query
                      ? 'No patients match your search. Try a different phone number or ID.'
                      : 'No patients registered in this period.'}
                </TableCell>
              </TableRow>
            )}
            {!isLoading &&
              !error &&
              pageRows.map((r, i) => (
                <TableRow key={r.visit_uuid}>
                  <TableCell className={styles.indexCol}>{offset + i + 1}</TableCell>
                  <TableCell className={styles.numCol}>{formatAge(r.age)}</TableCell>
                  <TableCell className={styles.muted}>{r.phone_number || '—'}</TableCell>
                  <TableCell className={styles.muted}>{formatRegDateTime(r.reg_date)}</TableCell>
                  <TableCell>
                    <div className={styles.identifiers}>
                      {splitIdentifiers(r.identifiers).length
                        ? splitIdentifiers(r.identifiers).map((id) => (
                            <span key={id} className={styles.identifier}>
                              {id}
                            </span>
                          ))
                        : '—'}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </TableContainer>
      {!isLoading && !error && filtered.length > 0 && (
        <Pagination
          className={styles.pagination}
          page={page}
          pageSize={pageSize}
          pageSizes={PAGE_SIZES}
          totalItems={filtered.length}
          itemsPerPageText="Patients per page:"
          size="md"
          onChange={({ page: p, pageSize: ps }) => {
            if (ps !== pageSize) {
              setPageSize(ps);
              setPage(1);
            } else {
              setPage(p);
            }
          }}
        />
      )}
    </section>
  );
};

/* ---------------- Section: same structure as the Triage queue ---------------- */

/**
 * Registered patients, laid out like the Triage page:
 *   title · From/To · live status + Refresh
 *   stat tiles
 *   white tabbed section with the table
 */
const RegisteredPatientsOverview: React.FC = () => {
  const today = useMemo(() => new Date(), []);
  const [range, setRange] = useState<DateRange>([today, today]);
  const data = useRegistrations(range);
  const live = rangeIncludesToday(range);
  const { tileLabel } = describeRange(range);

  // Opens the O3 side drawer (workspace) with the list, like Triage's "View patients".
  const openList = () =>
    void launchMaximizedWorkspace(REGISTERED_PATIENTS_WORKSPACE, {
      startDate: toApiDate(range[0]),
      endDate: toApiDate(range[1]),
      rangeLabel: tileLabel,
    });

  // Past ranges can't change, so only today's numbers refresh themselves.
  const autoRefresh = useAutoRefresh(() => void data.refresh(), data.lastUpdated, live, data.refreshFailed);

  return (
    <OverviewCard
      className={styles.overview}
      title="Registration overview"
      icon={<ChartColumn size={20} />}
      actions={
        <>
          <LiveStatus
            lastUpdated={data.lastUpdated}
            failed={data.refreshFailed}
            refreshing={data.isLoading || data.refreshing}
            onRefresh={() => void data.refresh()}
            refreshLabel="Refresh registered patients"
            live={live}
            autoRefresh={autoRefresh}
          />
          <RegistrationDateRange range={range} onChange={setRange} />
        </>
      }
    >
      <RegistrationTiles data={data} range={range} onToggleList={openList} />
    </OverviewCard>
  );
};

export default RegisteredPatientsOverview;
