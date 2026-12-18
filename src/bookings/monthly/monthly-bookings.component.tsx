import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Dropdown, InlineLoading, SkeletonPlaceholder, type OnChangeData } from '@carbon/react';
import { Calendar, ChevronLeft, ChevronRight, Filter, Search, WarningAltFilled } from '@carbon/react/icons';
import { useSession } from '@openmrs/esm-framework';
import OverviewCard from '../../shared/ui/overview-card/overview-card.component';
import LiveStatus from '../../shared/ui/live-status/live-status.component';
import SummaryPanel from '../../shared/ui/summary-panel/summary-panel.component';
import { DEPARTMENTS, DEPARTMENT_LABELS, type Department } from '../daily/filters/daily-bookings-filter.component';
import filterStyles from '../daily/filters/daily-bookings-filter.component.scss';
import dailyStyles from '../daily/daily-bookings.component.scss';
import { DailyBookingType, type DailyBookingsStart, type MonthlyScheduleResponse } from '../types';
import { getMonthlySchedule, ymd } from './monthly-bookings.resource';
import { type BookingsCache, monthlyKey } from '../bookings-cache';
import styles from './monthly-bookings.scss';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The three counts, coloured as in the old POC: Appointments blue · Visits green · Not returned yellow. */
const KINDS = [
  {
    key: 'scheduled',
    total: 'scheduled',
    label: 'Appointments',
    noun: 'appointments',
    list: DailyBookingType.Appointments,
    tone: 'blue',
  },
  { key: 'attended', total: 'attended', label: 'Visits', noun: 'visits', list: DailyBookingType.Visits, tone: 'green' },
  {
    key: 'has_not_returned',
    total: 'hasNotReturned',
    label: 'Not returned',
    noun: 'not returned',
    list: DailyBookingType.HasNotReturned,
    tone: 'yellow',
  },
] as const;

const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const monthLabel = (d: Date) => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const dayLabel = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** Whole weeks (Sunday first) covering the month, like the Appointments calendar. */
const monthGrid = (month: Date) => {
  const first = startOfMonth(month);
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const weeks = Math.ceil((first.getDay() + last.getDate()) / 7);
  return Array.from(
    { length: weeks * 7 },
    (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
  );
};

interface MonthlyBookingsProps {
  /** A count was clicked: open the Daily view for that day, department and list. */
  onOpenDay: (start: DailyBookingsStart) => void;
  /** Department chosen earlier on this page (kept until the user navigates away). */
  department?: string | null;
  onDepartmentChange?: (department: string | null) => void;
  /** Page-level store of generated months (cleared when the user leaves the page). */
  cache: BookingsCache;
}

const MonthlyBookings: React.FC<MonthlyBookingsProps> = ({
  onOpenDay,
  department: pageDepartment,
  onDepartmentChange,
  cache,
}) => {
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid;

  const [month, setMonth] = useState(() => cache.monthly.view?.month ?? startOfMonth(new Date()));
  const [department, setDepartment] = useState<Department | null>(
    () => DEPARTMENTS.find((d) => d.text === pageDepartment) ?? null,
  );
  const [submitted, setSubmitted] = useState(false);
  // What the calendar currently shows (month + department it was generated for).
  // Restored from the page cache when coming back from Daily.
  const [shown, setShown] = useState<{ month: Date; department: string } | null>(
    () => cache.monthly.view?.shown ?? null,
  );
  const cachedFor = (s: { month: Date; department: string } | null) =>
    s && locationUuid ? cache.monthly.months.get(monthlyKey(s.month, s.department, locationUuid)) : undefined;
  const [data, setData] = useState<MonthlyScheduleResponse | null>(() => cachedFor(shown)?.data ?? null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const lastUpdated = cachedFor(shown)?.fetchedAt ?? null;

  useEffect(() => {
    cache.monthly.view = { month, shown };
  }, [cache, month, shown]);

  const load = useCallback(
    async (forMonth: Date, dept: string, force = false) => {
      if (!locationUuid) return;
      setShown({ month: forMonth, department: dept });
      const key = monthlyKey(forMonth, dept, locationUuid);
      const cached = cache.monthly.months.get(key);
      if (cached && !force) {
        // Already generated while the page has been open: no new request.
        setData(cached.data);
        setFailed(false);
        return;
      }
      setLoading(true);
      setData(null);
      try {
        const result = await getMonthlySchedule(forMonth, dept, locationUuid);
        cache.monthly.months.set(key, { data: result, fetchedAt: new Date() });
        setData(result);
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [cache, locationUuid],
  );

  // Arriving with a different department chosen in Daily: follow it (from the cache when there).
  useEffect(() => {
    if (shown && pageDepartment && shown.department !== pageDepartment) void load(shown.month, pageDepartment);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generate = (forMonth: Date) => {
    setSubmitted(true);
    if (!department || !locationUuid) {
      if (!department) document.getElementById('monthly-bookings-department')?.focus();
      return;
    }
    void load(forMonth, department.text);
  };

  /** ‹ › and This month: once a department is chosen the calendar follows straight away. */
  const goTo = (next: Date) => {
    setMonth(next);
    if (department) generate(next);
  };

  const thisMonth = startOfMonth(new Date());
  const isThisMonth = month.getTime() === thisMonth.getTime();
  const departmentError = submitted && !department ? 'Choose a department.' : undefined;

  const counts = useMemo(() => {
    const byDay = new Map<string, MonthlyScheduleResponse['results'][number]['count']>();
    data?.results?.forEach((d) => {
      const key = String(d.date).slice(0, 10);
      byDay.set(key, { ...byDay.get(key), ...d.count });
    });
    return byDay;
  }, [data]);

  // Totals: from the server when sent, otherwise summed from the days.
  const totals = useMemo(() => {
    const sum = (key: (typeof KINDS)[number]['key']) =>
      Array.from(counts.values()).reduce((n, c) => n + (Number(c?.[key]) || 0), 0);
    return KINDS.map((k) => ({ ...k, value: Number(data?.totals?.[k.total] ?? sum(k.key)) || 0 }));
  }, [counts, data]);

  const days = useMemo(() => monthGrid(shown?.month ?? month), [shown, month]);
  const todayKey = ymd(new Date());

  const message = (icon: React.ReactNode, title: string, text: string, error = false) => (
    <div className={`${dailyStyles.message} ${styles.message} ${error ? dailyStyles.messageError : ''}`} role="status">
      <span className={dailyStyles.messageIcon} aria-hidden>
        {icon}
      </span>
      <p className={dailyStyles.messageTitle}>{title}</p>
      <p className={dailyStyles.messageText}>{text}</p>
    </div>
  );

  const calendar = () => {
    if (!shown) {
      return message(
        <Filter size={20} />,
        'Choose a month and department',
        'Then select Generate to see the bookings for each day.',
      );
    }
    if (failed && !loading) {
      return message(
        <WarningAltFilled size={20} />,
        "Couldn't load the monthly bookings",
        'Check your connection, then use Refresh above to try again.',
        true,
      );
    }
    const inMonth = (d: Date) => d.getMonth() === shown.month.getMonth();
    return (
      <div className={styles.calendar} aria-busy={loading}>
        <div className={styles.calendarHead}>
          <h3 className={styles.calendarTitle}>
            {monthLabel(shown.month)} · {DEPARTMENT_LABELS[shown.department] ?? shown.department}
          </h3>
          <ul className={styles.legend} aria-label="Totals for the month">
            {totals.map((t) => (
              <li key={t.key} className={styles.legendItem}>
                <span className={`${styles.dot} ${styles[t.tone]}`} aria-hidden />
                {t.label}
                {loading ? (
                  <SkeletonPlaceholder className={styles.legendSkeleton} />
                ) : (
                  <strong>{t.value.toLocaleString()}</strong>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* On phones the grid keeps a readable width and scrolls sideways */}
        <div className={styles.gridScroll}>
          <div className={styles.grid} role="grid" aria-label={`Bookings for ${monthLabel(shown.month)}`}>
            <div className={styles.weekdays} role="row">
              {WEEKDAYS.map((w) => (
                <div key={w} className={styles.weekday} role="columnheader">
                  {w}
                </div>
              ))}
            </div>
            <div className={styles.days}>
              {days.map((d) => {
                const key = ymd(d);
                const outside = !inMonth(d);
                const count = counts.get(key);
                const classes = [
                  styles.day,
                  outside && styles.outside,
                  key === todayKey && styles.today,
                  (d.getDay() === 0 || d.getDay() === 6) && styles.weekend,
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <div key={key} className={classes} role="gridcell" aria-label={dayLabel(d)}>
                    <span className={styles.dayNumber}>{d.getDate()}</span>
                    {!outside &&
                      (loading ? (
                        <div className={styles.counts} aria-hidden>
                          {/* Pill-shaped placeholders, 2–3 per day so the grid doesn't look uniform */}
                          {Array.from({ length: d.getDate() % 3 === 0 ? 3 : 2 }, (_, i) => (
                            <SkeletonPlaceholder
                              key={i}
                              className={`${styles.pillSkeleton} ${i === 2 ? styles.pillSkeletonShort : ''}`}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className={styles.counts}>
                          {KINDS.map((k) => {
                            const n = Number(count?.[k.key]) || 0;
                            if (!n) return null;
                            return (
                              <button
                                key={k.key}
                                type="button"
                                className={`${styles.count} ${styles[k.tone]}`}
                                title={`${n} ${k.noun} on ${dayLabel(d)}: open the list`}
                                aria-label={`${n} ${k.noun} on ${dayLabel(d)}, open the list`}
                                onClick={() =>
                                  onOpenDay({ startDate: key, department: shown.department, list: k.list })
                                }
                              >
                                <span className={styles.countLabel}>{k.label}</span>
                                <span className={styles.countValue}>{n}</span>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <p className={styles.hint}>Select a count to open that day&apos;s list.</p>
      </div>
    );
  };

  return (
    <div className={styles.monthlyLayout}>
      <OverviewCard
        title="Monthly bookings"
        icon={<Calendar size={20} />}
        actions={
          shown && (
            <LiveStatus
              lastUpdated={lastUpdated}
              failed={failed}
              refreshing={loading}
              onRefresh={() => void load(shown.month, shown.department, true)}
              refreshLabel="Refresh monthly bookings"
              live={false}
            />
          )
        }
      >
        <form
          className={`${filterStyles.filterLayout} ${filterStyles.compact}`}
          noValidate
          aria-label="Monthly bookings filters"
          onSubmit={(e) => {
            e.preventDefault();
            generate(month);
          }}
        >
          <div className={filterStyles.filterRow}>
            <div className={`${filterStyles.filterFormGroup} ${filterStyles.dateGroup}`}>
              <span className={`cds--label ${filterStyles.groupLabel}`} id="monthly-bookings-month-label">
                Month
              </span>
              <div className={filterStyles.dateControls}>
                <Button
                  kind="tertiary"
                  size="sm"
                  hasIconOnly
                  renderIcon={ChevronLeft}
                  iconDescription="Previous month"
                  tooltipPosition="bottom"
                  className={filterStyles.dayButton}
                  onClick={() => goTo(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                  disabled={loading}
                />
                <output
                  className={`${styles.monthBox} ${styles.compactMonth}`}
                  aria-labelledby="monthly-bookings-month-label"
                  aria-live="polite"
                >
                  {monthLabel(month)}
                </output>
                <Button
                  kind="tertiary"
                  size="sm"
                  hasIconOnly
                  renderIcon={ChevronRight}
                  iconDescription="Next month"
                  tooltipPosition="bottom"
                  className={filterStyles.dayButton}
                  onClick={() => goTo(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                  disabled={loading}
                />
                <Button
                  kind="tertiary"
                  size="sm"
                  className={`${filterStyles.todayButton} ${isThisMonth ? filterStyles.todayActive : ''}`}
                  onClick={() => goTo(thisMonth)}
                  disabled={loading}
                  aria-pressed={isThisMonth}
                >
                  This month
                </Button>
              </div>
            </div>

            <div className={filterStyles.filterFormGroup}>
              <Dropdown
                id="monthly-bookings-department"
                titleText="Department"
                label="Choose a department"
                items={DEPARTMENTS}
                selectedItem={department}
                itemToString={(item: Department | null) => (item ? (DEPARTMENT_LABELS[item.text] ?? item.text) : '')}
                onChange={({ selectedItem }: OnChangeData<Department>) => {
                  setDepartment(selectedItem ?? null);
                  onDepartmentChange?.(selectedItem?.text ?? null);
                }}
                invalid={Boolean(departmentError)}
                invalidText={departmentError}
                type="default"
                size="sm"
              />
            </div>

            <div className={filterStyles.filterAction}>
              {loading ? (
                <InlineLoading className={filterStyles.generating} description="Loading bookings…" />
              ) : (
                <Button
                  type="submit"
                  kind="primary"
                  size="sm"
                  renderIcon={Search}
                  className={filterStyles.generateButton}
                >
                  Generate
                </Button>
              )}
            </div>
          </div>
          {submitted && !locationUuid && (
            <p className={filterStyles.formError} role="alert">
              Your session has no location, so bookings can&apos;t be loaded. Choose a location from the top menu, then
              try again.
            </p>
          )}
        </form>
        {/* Month totals, as tiles like the other pages (the calendar below keeps its colour key) */}
        <SummaryPanel
          columns={3}
          inline
          loading={loading}
          ariaLabel="Monthly bookings summary"
          items={totals.map((t) => ({
            label: t.label,
            value: shown && !failed ? t.value.toLocaleString() : '—',
            note: shown
              ? `${monthLabel(shown.month)} · ${DEPARTMENT_LABELS[shown.department] ?? shown.department}`
              : 'Generate to see',
          }))}
        />
      </OverviewCard>

      {calendar()}
    </div>
  );
};

export default MonthlyBookings;
