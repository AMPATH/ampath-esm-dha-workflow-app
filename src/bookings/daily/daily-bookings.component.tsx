import React, { useEffect, useState } from 'react';
import { DataTableSkeleton, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { CalendarHeatMap, Filter, WarningAltFilled } from '@carbon/react/icons';
import { showSnackbar } from '@openmrs/esm-framework';
import styles from './daily-bookings.component.scss';
import DailyBookingsFilter from './filters/daily-bookings-filter.component';
import { type DailyBookingsResult, type BookingFilter, DailyBookingType } from '../types';
import DailiyBookingsPatientList from './patient-list/daily-bookings-patient-list.component';
import { getDailyBookings } from './daily-bookings.resource';
import OverviewCard from '../../shared/ui/overview-card/overview-card.component';
import LiveStatus from '../../shared/ui/live-status/live-status.component';

const LISTS: { type: DailyBookingType; label: string; noun: string }[] = [
  { type: DailyBookingType.Appointments, label: 'Appointments', noun: 'appointments' },
  { type: DailyBookingType.Visits, label: 'Visits', noun: 'visits' },
  { type: DailyBookingType.HasNotReturned, label: 'Has Not Returned', noun: 'patients who have not returned' },
];

type Results = Partial<Record<DailyBookingType, DailyBookingsResult[]>>;

const DailyBookings: React.FC = () => {
  const [filters, setFilters] = useState<BookingFilter>();
  const [results, setResults] = useState<Results>({});
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [failed, setFailed] = useState(false);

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
  const load = async (f: BookingFilter, type: DailyBookingType) => {
    if (!isValidFilterset(f)) return;
    setLoading(true);
    try {
      const resp = await getDailyBookings(f, type);
      setResults((prev) => ({ ...prev, [type]: resp ?? [] }));
      setLastUpdated(new Date());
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
      setResults({});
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
    if (filters) void load(filters, LISTS[selected].type);
  };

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
        <DailyBookingsFilter filterSelected={setFilters} />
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
