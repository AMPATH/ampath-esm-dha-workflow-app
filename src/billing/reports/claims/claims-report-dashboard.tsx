import React, { useEffect, useState } from 'react';
import { Button, DatePicker, DatePickerInput, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { DocumentExport, Reset } from '@carbon/react/icons';
import { showSnackbar, useSession } from '@openmrs/esm-framework';
import { type ClaimSummary, type ClaimsReportSummaryDto } from '../../../billing/types';
import { fethClaimSummaryReport } from '../../../billing/billing-claims.resource';
import EmptyState from '../../dashboard/v2/shared/empty-state.component';
import TableSkeleton from '../../dashboard/v2/shared/table-skeleton.component';
import ClaimSummaryData from './summary-data/summary-data';
import ReportStatistics from './report-statistics/report-statistics.component';
import styles from './claims-report-dashboard.scss';

const toIsoDate = (dates?: Date[]) => (dates?.[0] ? dates[0].toLocaleDateString('en-CA') : '');
const todayIso = () => new Date().toLocaleDateString('en-CA');
/** First day of this month: the page opens on month to date. */
const monthStartIso = () => todayIso().slice(0, 8) + '01';

type Field = 'start' | 'end';
type FieldErrors = Partial<Record<Field, string>>;

/** yyyy-mm-dd that is a real calendar date (2026-02-30 is not). */
const isRealDate = (text: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00`);
  return !Number.isNaN(date.getTime()) && date.toLocaleDateString('en-CA') === text;
};

/** Strict yyyy-mm-dd parsing for the calendar, so 2026-13-40 isn't rolled over into 2027-02-09. */
const parseStrict = (text: string): Date | false =>
  isRealDate(text.trim()) ? new Date(`${text.trim()}T00:00:00`) : false;

/** The date a field holds: what was typed if it is a real date, else the calendar's value. */
const effective = (value: string, typed: string) => (isRealDate(typed.trim()) ? typed.trim() : value);

/** What is wrong with the range, per field. `raw` is what is typed in each box. */
function validateRange(startDate: string, endDate: string, raw: Record<Field, string>): FieldErrors {
  const errors: FieldErrors = {};
  const today = todayIso();
  const start = effective(startDate, raw.start);
  const end = effective(endDate, raw.end);
  const check = (field: Field, value: string, label: string) => {
    const typed = raw[field].trim();
    if (typed && !isRealDate(typed)) errors[field] = 'Enter a valid date as yyyy-mm-dd';
    else if (!value) errors[field] = `${label} is required`;
    else if (value > today) errors[field] = `${label} cannot be in the future`;
  };
  check('start', start, 'Start date');
  check('end', end, 'End date');
  if (!errors.start && !errors.end && end < start) {
    errors.end = "Can't be before the start date";
  }
  return errors;
}

/** Claims report: pick a date range, generate, then drill from the summary into the claims. */
const ClaimsReportDashboard: React.FC = () => {
  const [startDate, setStartDate] = useState<string>(monthStartIso);
  const [endDate, setEndDate] = useState<string>(todayIso);
  /** Text as typed in each box, so a half-typed or wrong date can be flagged. */
  const [raw, setRaw] = useState<Record<Field, string>>(() => ({ start: monthStartIso(), end: todayIso() }));
  /** What the pickers start with; changes only together with pickerKey (Reset), which remounts them. */
  const [pickerDefaults, setPickerDefaults] = useState(() => ({ start: monthStartIso(), end: todayIso() }));
  /** Fields whose errors are shown: after leaving them, or after pressing Generate. */
  const [touched, setTouched] = useState<Record<Field, boolean>>({ start: false, end: false });
  /** Bumped by Reset to remount the pickers empty: they own their text, we don't push it back in. */
  const [pickerKey, setPickerKey] = useState(0);
  const [claimSummary, setClaimSummary] = useState<ClaimSummary[]>();
  const [generating, setGenerating] = useState(false);
  /** The range the shown report was generated for (the pickers may have moved on since). */
  const [reportRange, setReportRange] = useState<{ startDate: string; endDate: string }>();
  // Fixed limits only: changing a calendar's limits makes it wipe typed text. Order is checked in validateRange.
  const today = todayIso();
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid ?? '';

  const errors = validateRange(startDate, endDate, raw);
  const shown: FieldErrors = {
    start: touched.start ? errors.start : undefined,
    // An order error is about the pair, so show it once the end date has been touched.
    end: touched.end ? errors.end : undefined,
  };

  const setDate = (field: Field, value: string) => {
    (field === 'start' ? setStartDate : setEndDate)(value);
    setRaw((current) => ({ ...current, [field]: value }));
  };

  /** Leaving a box. The calendar has already accepted the text (onChange) or cleared it; if it
      cleared something the user typed, put the text back so the error sits next to it. */
  const handleBlur = (field: Field, input: HTMLInputElement) => {
    const typed = raw[field].trim();
    if (!typed) (field === 'start' ? setStartDate : setEndDate)('');
    else if (!input.value && typed) {
      setTimeout(() => {
        input.value = typed;
      }, 0);
    }
    setTouched((current) => ({ ...current, [field]: true }));
  };

  // Load month to date on opening, like Accounting loads today.
  useEffect(() => {
    if (locationUuid) void handleGenerateReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationUuid]);

  async function handleGenerateReport() {
    setTouched({ start: true, end: true });
    if (Object.keys(errors).length > 0) {
      // Put the cursor in the first field to fix.
      document.getElementById(errors.start ? 'start-date' : 'end-date')?.focus();
      return;
    }
    if (!locationUuid) {
      showSnackbar({
        title: 'Missing location',
        subtitle: 'Please ensure you have selected a location',
        kind: 'error',
      });
      return;
    }
    const range = { startDate: effective(startDate, raw.start), endDate: effective(endDate, raw.end) };
    const dto: ClaimsReportSummaryDto = { ...range, locationUuid };
    setGenerating(true);
    try {
      const resp = await fethClaimSummaryReport(dto);
      setClaimSummary(resp ?? []);
      setReportRange(range);
    } catch (error) {
      showSnackbar({
        title: 'Error generating summary report',
        subtitle: 'An error occurred while generating the report. Kindly retry or contact support',
        kind: 'error',
      });
    } finally {
      setGenerating(false);
    }
  }

  function handleResetFilters() {
    setStartDate('');
    setEndDate('');
    setRaw({ start: '', end: '' });
    setTouched({ start: false, end: false });
    setPickerDefaults({ start: '', end: '' });
    setPickerKey((key) => key + 1);
    setClaimSummary(undefined);
    setReportRange(undefined);
  }

  // Skeletons from the first render: the month-to-date report starts once the session's location is known.
  const loading = generating || (!reportRange && !locationUuid);

  const filters = (
    <div className={styles.filterRow}>
      <div className={styles.filter}>
        <DatePicker
          key={`start-${pickerKey}`}
          datePickerType="single"
          dateFormat="Y-m-d"
          parseDate={parseStrict}
          onClose={() => setTouched((current) => ({ ...current, start: true }))}
          maxDate={today}
          value={pickerDefaults.start}
          onChange={(dates) => {
            // A calendar pick. An empty change comes from the calendar rejecting typed text;
            // leaving the box (onBlur) decides what that text means.
            const picked = toIsoDate(dates as Date[]);
            if (!picked) return;
            setDate('start', picked);
            setTouched((current) => ({ ...current, start: true }));
          }}
        >
          <DatePickerInput
            id="start-date"
            labelText="Start date"
            placeholder="yyyy-mm-dd"
            size="sm"
            onBlur={(e) => handleBlur('start', e.target)}
            onInput={(e) => {
              const text = (e.target as HTMLInputElement).value;
              setRaw((current) => ({ ...current, start: text }));
            }}
            invalid={Boolean(shown.start)}
            invalidText={shown.start}
          />
        </DatePicker>
      </div>
      <div className={styles.filter}>
        <DatePicker
          key={`end-${pickerKey}`}
          datePickerType="single"
          dateFormat="Y-m-d"
          parseDate={parseStrict}
          onClose={() => setTouched((current) => ({ ...current, end: true }))}
          maxDate={today}
          value={pickerDefaults.end}
          onChange={(dates) => {
            // A calendar pick. An empty change comes from the calendar rejecting typed text;
            // leaving the box (onBlur) decides what that text means.
            const picked = toIsoDate(dates as Date[]);
            if (!picked) return;
            setDate('end', picked);
            setTouched((current) => ({ ...current, end: true }));
          }}
        >
          <DatePickerInput
            id="end-date"
            labelText="End date"
            placeholder="yyyy-mm-dd"
            size="sm"
            onBlur={(e) => handleBlur('end', e.target)}
            onInput={(e) => {
              const text = (e.target as HTMLInputElement).value;
              setRaw((current) => ({ ...current, end: text }));
            }}
            invalid={Boolean(shown.end)}
            invalidText={shown.end}
          />
        </DatePicker>
      </div>
      <div className={styles.actionCol}>
        <Button
          kind="ghost"
          size="sm"
          renderIcon={Reset}
          disabled={generating || (!startDate && !endDate && !raw.start && !raw.end && !claimSummary)}
          onClick={handleResetFilters}
        >
          Reset
        </Button>
        <Button
          kind="primary"
          size="sm"
          renderIcon={DocumentExport}
          disabled={generating}
          onClick={handleGenerateReport}
        >
          {generating ? 'Generating…' : 'Generate report'}
        </Button>
      </div>
    </div>
  );

  return (
    <div className={styles.claimReportLayout}>
      <ReportStatistics
        claimSummary={claimSummary}
        startDate={reportRange?.startDate ?? ''}
        endDate={reportRange?.endDate ?? ''}
        locationUuid={locationUuid}
        loading={loading}
        actions={filters}
      />

      <div className={styles.tabsSection}>
        <Tabs>
          <TabList contained aria-label="Reports" scrollDebounceWait={200}>
            <Tab>Claims</Tab>
          </TabList>
          <TabPanels>
            <TabPanel>
              {loading ? (
                <TableSkeleton columns={5} rows={6} />
              ) : claimSummary && reportRange ? (
                <ClaimSummaryData
                  claimSummary={claimSummary}
                  locationUuid={locationUuid}
                  startDate={reportRange.startDate}
                  endDate={reportRange.endDate}
                />
              ) : (
                <EmptyState
                  message="No report generated yet"
                  hint="Pick a start and end date, then select Generate report."
                />
              )}
            </TabPanel>
          </TabPanels>
        </Tabs>
      </div>
    </div>
  );
};

export default ClaimsReportDashboard;
