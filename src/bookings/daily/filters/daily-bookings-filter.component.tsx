import React, { useState } from 'react';
import { Button, DatePicker, DatePickerInput, Dropdown, InlineLoading, type OnChangeData } from '@carbon/react';
import { ChevronLeft, ChevronRight, Search } from '@carbon/react/icons';
import styles from './daily-bookings-filter.component.scss';
import { type BookingFilter } from '../../types';
import { useSession } from '@openmrs/esm-framework';

export type Department = { text: string };

/** Values sent to the server stay as they were; only what staff read is tidied. */
export const DEPARTMENTS: Department[] = [{ text: 'HIV' }, { text: 'CDM' }, { text: 'ONCOLOGY' }];
export const DEPARTMENT_LABELS: Record<string, string> = { HIV: 'HIV', CDM: 'CDM', ONCOLOGY: 'Oncology' };

/** "Monday, 15 December 2026": confirms what a dd/mm date means before searching. */
const longDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

interface Errors {
  date?: string;
  department?: string;
}

const validate = (date: Date | null, department: Department | null): Errors => ({
  date: date ? undefined : 'Enter a date as dd/mm/yyyy.',
  department: department ? undefined : 'Choose a department.',
});

interface DailyBookingsFilterProps {
  filterSelected: (filters: BookingFilter) => void;
  /** Bookings are being fetched: Generate shows progress and can't be pressed twice. */
  loading?: boolean;
  /** Start on this date / department (opened from the Monthly calendar). */
  initialDate?: Date;
  initialDepartment?: string;
  /** Lets the page keep the department until the user navigates away (Daily ↔ Monthly). */
  onDepartmentChange?: (department: string | null) => void;
}

const DailyBookingsFilter: React.FC<DailyBookingsFilterProps> = ({
  filterSelected,
  loading = false,
  initialDate,
  initialDepartment,
  onDepartmentChange,
}) => {
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid;

  // Today by default, so staff usually only need to pick a department.
  const [date, setDate] = useState<Date | null>(() => initialDate ?? new Date());
  const [department, setDepartment] = useState<Department | null>(
    () => DEPARTMENTS.find((d) => d.text === initialDepartment) ?? null,
  );
  // Errors show only after a Generate attempt, then update live as fields are fixed.
  const [submitted, setSubmitted] = useState(false);

  const errors = submitted ? validate(date, department) : {};
  const noLocation = submitted && !locationUuid;

  const handleDateChange = (dates: Date[]) => {
    const picked = dates?.[0];
    setDate(picked && !isNaN(new Date(picked).getTime()) ? new Date(picked) : null);
  };

  const handleDepartmentChange = ({ selectedItem }: OnChangeData<Department>) => {
    setDepartment(selectedItem ?? null);
    onDepartmentChange?.(selectedItem?.text ?? null);
  };

  const generate = (forDate: Date | null) => {
    setSubmitted(true);
    const check = validate(forDate, department);
    if (check.date || check.department || !locationUuid) {
      // Take the user to the first field that needs attention.
      const firstInvalid = check.date ? 'daily-bookings-date' : check.department ? 'daily-bookings-department' : null;
      if (firstInvalid) document.getElementById(firstInvalid)?.focus();
      return;
    }
    filterSelected({
      startDate: forDate.toLocaleDateString('en-CA'),
      department: department.text,
      locationUuids: locationUuid,
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    generate(date);
  };

  /**
   * Previous / next day. Once a department is chosen the list follows straight away, so staff can
   * step through days without pressing Generate each time; before that it only moves the date.
   */
  const shiftDay = (days: number) => {
    const base = date ?? new Date();
    const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
    setDate(next);
    if (department) generate(next);
  };

  const goToday = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    setDate(today);
    if (department) generate(today);
  };

  const isToday = date ? date.toDateString() === new Date().toDateString() : false;

  return (
    <form
      className={`${styles.filterLayout} ${styles.compact}`}
      onSubmit={handleSubmit}
      noValidate
      aria-label="Daily bookings filters"
    >
      <div className={styles.filterRow}>
        <div className={`${styles.filterFormGroup} ${styles.dateGroup}`}>
          {/* One label over the whole ‹ [date] › group; the input keeps its own for screen readers */}
          <span className={`cds--label ${styles.groupLabel}`} aria-hidden>
            Date
          </span>
          <div className={styles.dateControls}>
            <Button
              kind="tertiary"
              size="sm"
              hasIconOnly
              renderIcon={ChevronLeft}
              iconDescription="Previous day"
              tooltipPosition="bottom"
              className={styles.dayButton}
              onClick={() => shiftDay(-1)}
              disabled={loading}
            />
            <DatePicker
              datePickerType="single"
              locale="en"
              dateFormat="d/m/Y"
              allowInput
              value={date ?? undefined}
              onChange={handleDateChange}
            >
              <DatePickerInput
                id="daily-bookings-date"
                labelText="Date"
                hideLabel
                placeholder="dd/mm/yyyy"
                size="sm"
                helperText={date ? longDate(date) : 'Day / month / year'}
                invalid={Boolean(errors.date)}
                invalidText={errors.date}
                onBlur={(e) => {
                  // Typing a date and tabbing away: a cleared or unreadable entry counts as no date.
                  if (!e.target.value.trim()) setDate(null);
                }}
              />
            </DatePicker>
            <Button
              kind="tertiary"
              size="sm"
              hasIconOnly
              renderIcon={ChevronRight}
              iconDescription="Next day"
              tooltipPosition="bottom"
              className={styles.dayButton}
              onClick={() => shiftDay(1)}
              disabled={loading}
            />
            {/* Always shown; marked as current when the date is already today */}
            <Button
              kind="tertiary"
              size="sm"
              className={`${styles.todayButton} ${isToday ? styles.todayActive : ''}`}
              onClick={goToday}
              disabled={loading}
              aria-pressed={isToday}
            >
              Today
            </Button>
          </div>
        </div>

        <div className={styles.filterFormGroup}>
          <Dropdown
            id="daily-bookings-department"
            titleText="Department"
            label="Choose a department"
            items={DEPARTMENTS}
            selectedItem={department}
            itemToString={(item: Department | null) => (item ? (DEPARTMENT_LABELS[item.text] ?? item.text) : '')}
            onChange={handleDepartmentChange}
            invalid={Boolean(errors.department)}
            invalidText={errors.department}
            type="default"
            size="sm"
          />
        </div>

        <div className={styles.filterAction}>
          {loading ? (
            <InlineLoading className={styles.generating} description="Loading bookings…" />
          ) : (
            <Button type="submit" kind="primary" size="sm" renderIcon={Search} className={styles.generateButton}>
              Generate
            </Button>
          )}
        </div>
      </div>

      {noLocation && (
        <p className={styles.formError} role="alert">
          Your session has no location, so bookings can't be loaded. Choose a location from the top menu, then try
          again.
        </p>
      )}
    </form>
  );
};

export default DailyBookingsFilter;
