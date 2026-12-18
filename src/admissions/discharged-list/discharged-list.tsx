import {
  Button,
  ContentSwitcher,
  DatePicker,
  DatePickerInput,
  InlineLoading,
  InlineNotification,
  Link,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import React, { useState } from 'react';
import dayjs from 'dayjs';
import { type DischargedRow } from './discharged-rows';
import { formatDate } from '@openmrs/esm-framework';
import EmptyState from '../../shared/ui/empty-state/empty-state.component';
import { Hospital } from '@carbon/react/icons';
import Paginated from '../../shared/ui/paginated/paginated.component';
import { openDischargeSummary } from '../ward-discharge/open-discharge-summary';
import {
  type DischargeRange,
  type DischargeRangePreset,
  customRange,
  describeRange,
  lastDays,
} from './discharge-range';
import styles from './discharged-list.scss';

interface DischargedListProps {
  dischargedRows: DischargedRow[];
  /** The dates shown; discharges outside it are not loaded. */
  range: DischargeRange;
  onRangeChange: (range: DischargeRange) => void;
  /** Days in the "days" preset (the configured default window). */
  defaultDays: number;
  loading?: boolean;
  /** More discharges matched than were loaded. */
  truncated?: boolean;
  refresh: () => void;
}

const PRESETS: Array<DischargeRangePreset> = ['today', 'days', '30days', 'custom'];

const DischargedList: React.FC<DischargedListProps> = ({
  dischargedRows,
  range,
  onRangeChange,
  defaultDays,
  loading,
  truncated,
}) => {
  const [showCustom, setShowCustom] = useState(range.preset === 'custom');
  const presetLabel: Record<DischargeRangePreset, string> = {
    today: 'Today',
    days: `Last ${defaultDays} days`,
    '30days': 'Last 30 days',
    custom: 'Custom range',
  };
  // Hide "Last N days" when it would duplicate Today or Last 30 days
  const presets = PRESETS.filter((p) => p !== 'days' || (defaultDays > 1 && defaultDays !== 30));
  const selectedPreset: DischargeRangePreset = showCustom
    ? 'custom'
    : range.preset === 'days' && defaultDays === 1
      ? 'today'
      : range.preset === 'days' && defaultDays === 30
        ? '30days'
        : range.preset;

  const choosePreset = (preset: DischargeRangePreset) => {
    if (preset === 'custom') {
      setShowCustom(true);
      return;
    }
    setShowCustom(false);
    if (preset === 'today') onRangeChange(lastDays(1, 'today'));
    if (preset === 'days') onRangeChange(lastDays(defaultDays, 'days'));
    if (preset === '30days') onRangeChange(lastDays(30, '30days'));
  };

  const toolbar = (
    <div className={styles.toolbar}>
      <ContentSwitcher
        size="sm"
        className={styles.presets}
        selectedIndex={Math.max(0, presets.indexOf(selectedPreset))}
        onChange={({ name }) => choosePreset(name as DischargeRangePreset)}
      >
        {presets.map((p) => (
          <Switch key={p} name={p} text={presetLabel[p]} />
        ))}
      </ContentSwitcher>
      {showCustom ? (
        <DatePicker
          datePickerType="range"
          dateFormat="d/m/Y"
          maxDate={dayjs().format('DD/MM/YYYY')}
          value={[dayjs(range.from).toDate(), dayjs(range.to).toDate()]}
          onChange={(dates: Array<Date>) => {
            if (dates?.length === 2 && dates[0] && dates[1]) onRangeChange(customRange(dates[0], dates[1]));
          }}
        >
          <DatePickerInput id="discharged-from" labelText="From" placeholder="dd/mm/yyyy" size="sm" />
          <DatePickerInput id="discharged-to" labelText="To" placeholder="dd/mm/yyyy" size="sm" />
        </DatePicker>
      ) : null}
      <span className={styles.rangeText} aria-live="polite">
        {loading ? (
          <InlineLoading description="Loading discharges…" />
        ) : (
          `${dischargedRows?.length ?? 0} discharge${dischargedRows?.length === 1 ? '' : 's'} · ${describeRange(range)}`
        )}
      </span>
    </div>
  );

  const truncatedNotice = truncated ? (
    <InlineNotification
      kind="warning"
      lowContrast
      hideCloseButton
      title="Not every discharge in this range is shown"
      subtitle="Too many discharges matched. Pick a shorter date range to see them all."
    />
  ) : null;

  if (!loading && (!dischargedRows || dischargedRows.length === 0)) {
    return (
      <>
        {toolbar}
        <EmptyState
          icon={<Hospital size={20} />}
          title="No discharged patients"
          text={`No discharges on ${describeRange(range)}. Pick a wider date range to see older discharges.`}
        />
      </>
    );
  }
  const getPatientName = (display: string): string => {
    const splitString = display.split('(');
    let names = '';
    if (splitString.length > 0) {
      names = splitString[0];
    }
    return names;
  };
  const getPatientIdentifier = (display: string): string => {
    const splitString = display.split('(');
    let identifier = '';
    if (splitString.length > 1) {
      // "Name (ID: 123)" → "ID: 123", without the closing bracket
      identifier = splitString[1].replace(/\)\s*$/, '');
    }
    return identifier;
  };
  return (
    <>
      {toolbar}
      {truncatedNotice}
      <Paginated items={dischargedRows}>
        {(pageRows, offset) => (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>No</TableHeader>
                <TableHeader>Discharge Date</TableHeader>
                <TableHeader>Name</TableHeader>
                <TableHeader>Identifier</TableHeader>
                <TableHeader>Status</TableHeader>
                <TableHeader>Action</TableHeader>
              </TableRow>
            </TableHead>

            <TableBody>
              {pageRows.map((row, index) => (
                <TableRow key={row.key}>
                  <TableCell>{offset + index + 1}</TableCell>
                  <TableCell>{formatDate(new Date(row.date))}</TableCell>
                  <TableCell>
                    <Link href={`${window.spaBase}/patient/${row.patientUuid}/chart/`}>
                      {getPatientName(row.patientDisplay)}
                    </Link>
                  </TableCell>
                  <TableCell>{getPatientIdentifier(row.patientDisplay)}</TableCell>
                  <TableCell>
                    {row.status === 'discharged' ? (
                      <Tag type="green" size="sm">
                        Discharged
                      </Tag>
                    ) : (
                      <Tag
                        type="warm-gray"
                        size="sm"
                        title="Discharge form filled; the final discharge is still pending"
                      >
                        Bed not yet released
                      </Tag>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      kind="ghost"
                      size="sm"
                      onClick={() => openDischargeSummary({ patientUuid: row.patientUuid, before: row.date })}
                    >
                      View summary
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paginated>
    </>
  );
};
export default DischargedList;
