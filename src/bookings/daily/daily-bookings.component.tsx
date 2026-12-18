import React, { useEffect, useRef, useState } from 'react';
import { DataTableSkeleton, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { CalendarHeatMap, Filter, WarningAltFilled } from '@carbon/react/icons';
import { showSnackbar, useSession } from '@openmrs/esm-framework';
import styles from './daily-bookings.component.scss';
import DailyBookingsFilter from './filters/daily-bookings-filter.component';
import { type DailyBookingsResult, type BookingFilter, type DailyBookingsStart, DailyBookingType } from '../types';
import DailiyBookingsPatientList from './patient-list/daily-bookings-patient-list.component';
import { getDailyBookings } from './daily-bookings.resource';
import OverviewCard from '../../shared/ui/overview-card/overview-card.component';
import LiveStatus from '../../shared/ui/live-status/live-status.component';
import SummaryPanel, { type SummaryItem } from '../../shared/ui/summary-panel/summary-panel.component';
import { type BookingsCache, createBookingsCache, dailyKey } from '../bookings-cache';

const LISTS: { type: DailyBookingType; label: string; noun: string }[] = [
  { type: DailyBookingType.Appointments, label: 'Appointments', noun: 'appointments' },
  { type: DailyBookingType.Visits, label: 'Visits', noun: 'visits' },
  { type: DailyBookingType.HasNotReturned, label: 'Has Not Returned', noun: 'patients who have not returned' },
];

type Results = Partial<Record<DailyBookingType, DailyBookingsResult[]>>;

/** "2026-12-15" → local Date (not UTC midnight, which can be the day before). */
const parseDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

interface DailyBookingsProps {
  /** Opened from a Monthly calendar count: load that day, department and list straight away. */
  start?: DailyBookingsStart | null;
  /** Department chosen earlier on this page (kept until the user navigates away). */
  department?: string | null;
  onDepartmentChange?: (department: string | null) => void;
  /** Page-level store of generated lists (cleared when the user leaves the page). */
  cache?: BookingsCache;
}

/** Lists already generated for these filters, from the page cache. */
const cachedResults = (cache: BookingsCache, f?: BookingFilter): Results =>
  f
    ? Object.fromEntries(
        LISTS.map((l) => [l.type, cache.daily.lists.get(dailyKey(f, l.type))?.rows]).filter(([, rows]) => rows),
      )
    : {};

const DailyBookings: React.FC<DailyBookingsProps> = ({ start, department, onDepartmentChange, cache: pageCache }) => {
  // The standalone /bookings/daily route has no page: it keeps its own store for as long as it's open.
  const ownCache = useRef<BookingsCache>(null);
  if (!pageCache && !ownCache.current) ownCache.current = createBookingsCache();
  const cache = pageCache ?? ownCache.current;
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid;
  const [filters, setFilters] = useState<BookingFilter>(() => {
    if (start) return { startDate: start.startDate, department: start.department, locationUuids: locationUuid };
    const saved = cache.daily.view?.filters;
    // Coming back to Daily: show what was generated last, for the department chosen on the page.
    if (saved && department && saved.department !== department) return { ...saved, department };
    return saved;
  });
  const [results, setResults] = useState<Results>(() => cachedResults(cache, filters));
  const [selected, setSelected] = useState(() =>
    start
      ? Math.max(
          0,
          LISTS.findIndex((l) => l.type === start.list),
        )
      : (cache.daily.view?.selected ?? 0),
  );
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  // "Updated …" reflects when the list on screen was fetched, cached or not.
  const lastUpdated = filters
    ? (cache.daily.lists.get(dailyKey(filters, LISTS[selected].type))?.fetchedAt ?? null)
    : null;

  // Remember the view so it's restored when coming back from Monthly.
  useEffect(() => {
    if (filters) cache.daily.view = { filters, selected };
  }, [cache, filters, selected]);

  const isValidFilterset = (f: BookingFilter) => {
    if (!f) return false;
    const missing = !f.startDate
      ? 'Start Date not set'
      : !f.locationUuids
        ? 'User location not set'
        : !f.department
          ? 'Department not set'
          : null;
    if (missing) {
      showSnackbar({ kind: 'error', title: missing, subtitle: '' });
      return false;
    }
    return true;
  };

  /** Loads one list and stores it under its own type (not whichever tab is open when it returns). */
  const load = async (f: BookingFilter, type: DailyBookingType, force = false) => {
    if (!isValidFilterset(f)) return;
    const key = dailyKey(f, type);
    const cached = cache.daily.lists.get(key);
    if (cached && !force) {
      // Already generated while the page has been open: no new request.
      setResults((prev) => ({ ...prev, [type]: cached.rows }));
      setFailed(false);
      return;
    }
    setLoading(true);
    try {
      const resp = (await getDailyBookings(f, type)) ?? [];
      cache.daily.lists.set(key, { rows: resp, fetchedAt: new Date() });
      setResults((prev) => ({ ...prev, [type]: resp }));
      setFailed(false);
    } catch (e) {
      setFailed(true);
      showSnackbar({ kind: 'error', title: e?.message ?? 'An error ocurred while fetching data', subtitle: '' });
    } finally {
      setLoading(false);
    }
  };

  // New filters: start over and load the list that's open.
  useEffect(() => {
    if (filters) {
      setResults(cachedResults(cache, filters));
      void load(filters, LISTS[selected].type);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  // Each list loads the first time its tab is opened for the current filters.
  const handleTabChange = (index: number) => {
    setSelected(index);
    const type = LISTS[index].type;
    if (filters && results[type] === undefined) void load(filters, type);
  };

  const handleRefresh = () => {
    if (filters) void load(filters, LISTS[selected].type, true);
  };

  // Tiles under the filters, as on the other pages: one count per list. A list that hasn't been
  // loaded yet shows a dash; selecting its number opens (and loads) that list.
  const summary: SummaryItem[] = LISTS.map((list, index) => {
    const rows = results[list.type];
    const pending = loading && index === selected && rows === undefined;
    return {
      label: list.label,
      value: pending ? '…' : rows ? rows.length : '—',
      note: !filters
        ? 'Generate to see'
        : rows
          ? index === selected
            ? 'Showing below'
            : 'Select to view'
          : pending
            ? 'Loading…'
            : 'Select to load',
      attention: list.type === DailyBookingType.HasNotReturned && Boolean(rows?.length),
      onClick: filters && index !== selected ? () => handleTabChange(index) : undefined,
      actionLabel: `Show ${list.noun}`,
    };
  });

  const message = (icon: React.ReactNode, title: string, text: string, error = false) => (
    <div className={`${styles.message} ${error ? styles.messageError : ''}`} role="status">
      <span className={styles.messageIcon} aria-hidden>
        {icon}
      </span>
      <p className={styles.messageTitle}>{title}</p>
      <p className={styles.messageText}>{text}</p>
    </div>
  );

  const panel = (list: (typeof LISTS)[number]) => {
    const rows = results[list.type];
    if (!filters) {
      return message(
        <Filter size={20} />,
        'Choose a date and department',
        'Then select Generate to see the bookings for that day.',
      );
    }
    if (rows === undefined && loading) {
      return (
        <div className={styles.tablePanel} aria-busy="true" aria-label={`Loading ${list.noun}`}>
          <DataTableSkeleton columnCount={8} rowCount={5} showHeader={false} showToolbar={false} />
        </div>
      );
    }
    if (rows === undefined && failed) {
      return message(
        <WarningAltFilled size={20} />,
        `Couldn't load ${list.noun}`,
        'Check your connection, then use Refresh above to try again.',
        true,
      );
    }
    if (!rows || rows.length === 0) {
      return message(<CalendarHeatMap size={20} />, `No ${list.noun} for this date`, 'Try another date or department.');
    }
    return (
      <div className={styles.tablePanel}>
        <DailiyBookingsPatientList patientListData={rows} />
      </div>
    );
  };

  return (
    <div className={styles.dailyLayout}>
      {/* ---------- Filters (same card as Registration's search) ---------- */}
      <OverviewCard
        title="Daily bookings"
        icon={<CalendarHeatMap size={20} />}
        actions={
          // Nothing to refresh until bookings have been generated.
          filters && (
            <LiveStatus
              lastUpdated={lastUpdated}
              failed={failed}
              refreshing={loading}
              onRefresh={handleRefresh}
              refreshLabel="Refresh bookings"
              live={false}
            />
          )
        }
      >
        <DailyBookingsFilter
          filterSelected={setFilters}
          loading={loading}
          initialDate={filters?.startDate ? parseDay(filters.startDate) : undefined}
          initialDepartment={filters?.department ?? department ?? undefined}
          onDepartmentChange={onDepartmentChange}
        />
        <SummaryPanel items={summary} columns={3} inline ariaLabel="Daily bookings summary" />
      </OverviewCard>

      {/* ---------- Lists: edge-to-edge tab band, like the Triage room tabs ---------- */}
      <div className={styles.contentSection}>
        <Tabs selectedIndex={selected} onChange={({ selectedIndex }) => handleTabChange(selectedIndex)}>
          <TabList contained aria-label="Booking lists">
            {LISTS.map((list) => (
              <Tab key={list.type}>
                {list.label}{' '}
                {results[list.type] && <span className={styles.tabCount}>{results[list.type].length}</span>}
              </Tab>
            ))}
          </TabList>
          <TabPanels>
            {LISTS.map((list, i) => (
              <TabPanel key={list.type}>{i === selected ? panel(list) : null}</TabPanel>
            ))}
          </TabPanels>
        </Tabs>
      </div>
    </div>
  );
};

export default DailyBookings;
