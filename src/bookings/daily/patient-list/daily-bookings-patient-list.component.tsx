import React, { useEffect, useMemo, useState } from 'react';
import {
  Pagination,
  Search,
  Table,
  TableBody,
  TableCell,
  TableExpandedRow,
  TableExpandHeader,
  TableExpandRow,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { type DailyBookingsResult } from '../../types';
import { clean, formatDate, formatSex, splitDated, splitList, tidyCase } from './daily-bookings-patient-list.utils';
import styles from './daily-bookings-patient-list.scss';

interface DailiyBookingsPatientListProps {
  patientListData: DailyBookingsResult[];
}

type Row = DailyBookingsResult;

const PAGE_SIZES = [10, 25, 50, 100];
const COLUMNS = 9; // expand + 8

const Dash = () => <span className={styles.muted}>—</span>;

/** A value with a smaller muted line under it (a date, a unit, a category). */
const Stacked: React.FC<{ main: React.ReactNode; sub?: string }> = ({ main, sub }) => (
  <span className={styles.stacked}>
    <span>{main}</span>
    {sub ? <span className={styles.sub}>{sub}</span> : null}
  </span>
);

type Item = { label: string; value: (r: Row) => string; phoneOnly?: boolean };

/**
 * Expanded row: the original report's columns, under their original names, grouped so they're easy
 * to scan. Every column is always listed ("—" when empty). Columns already in the table row are
 * not repeated, except on phones where the table hides them (phoneOnly).
 */
const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: 'Patient',
    items: [
      { label: 'Gender', value: (r) => formatSex(r.gender) },
      { label: 'Age', value: (r) => clean(r.age) },
      { label: 'UPI Number', value: (r) => clean(r.upi_number), phoneOnly: true },
      { label: 'Program', value: (r) => tidyCase(r.program), phoneOnly: true },
      {
        label: 'Visit Type',
        value: (r) => {
          const { label, date } = splitDated(r.visit_type);
          return [date, label].filter(Boolean).join(' · ');
        },
        phoneOnly: true,
      },
    ],
  },
  {
    title: 'Appointments',
    items: [
      { label: 'Latest RTC Date', value: (r) => formatDate(r.latest_rtc_date) },
      {
        label: 'Last Appointment',
        value: (r) => {
          const { label, date } = splitDated(r.last_appointment);
          return [date, label].filter(Boolean).join(' · ');
        },
      },
      { label: 'Med Pickup Date', value: (r) => formatDate(r.med_pick_up_date) },
      { label: 'Service Delivery Model', value: (r) => tidyCase(r.service_delivery_model) },
      { label: 'DSD Model', value: (r) => tidyCase(r.dsd_model) },
      { label: 'Patient Categorization', value: (r) => tidyCase(r.patient_categorization) },
      { label: 'Patient Category', value: (r) => tidyCase(r.patient_category) },
    ],
  },
  {
    title: 'Treatment',
    items: [
      { label: 'Current Meds', value: (r) => splitList(r.cur_meds).map(tidyCase).join(', ') },
      { label: 'ARV Start Date', value: (r) => formatDate(r.arv_first_regimen_start_date) },
      { label: 'Latest VL', value: (r) => clean(r.latest_vl), phoneOnly: true },
      { label: 'VL Category', value: (r) => tidyCase(r.vl_category) },
      { label: 'Latest VL Date', value: (r) => formatDate(r.latest_vl_date) },
      { label: 'CD4 Results', value: (r) => clean(r.cd4_results) },
      { label: 'CD4 Date', value: (r) => formatDate(r.cd4_date) },
      { label: 'Stage', value: (r) => clean(r.stage) },
      { label: 'HIV Disclosure Status', value: (r) => clean(r.hiv_disclosure_status) },
    ],
  },
  {
    title: 'Vitals & screening',
    items: [
      { label: 'Height', value: (r) => clean(r.height) },
      { label: 'Weight', value: (r) => clean(r.weight) },
      { label: 'TB Screening Date', value: (r) => formatDate(r.tb_screening_date) },
      { label: 'TB Screening Result', value: (r) => tidyCase(r.tb_screening_result) },
      { label: 'Covid-19 Vaccination', value: (r) => clean(r.covid_19_vaccination_status) },
    ],
  },
];

/** Three columns: the two short groups share the first, the long ones get a column each. */
const COLUMN_LAYOUT = [['Patient', 'Vitals & screening'], ['Appointments'], ['Treatment']];

const Section: React.FC<{ row: Row; title: string; items: Item[] }> = ({ row, title, items }) => (
  <section className={styles.card} aria-label={title}>
    <h4 className={styles.cardTitle}>{title}</h4>
    <dl className={styles.cardGrid}>
      {items.map((item) => {
        const text = item.value(row);
        const classes = [styles.field, item.phoneOnly && styles.phoneOnly].filter(Boolean).join(' ');
        return (
          <div key={item.label} className={classes}>
            <dt>{item.label}</dt>
            <dd>{text || <Dash />}</dd>
          </div>
        );
      })}
    </dl>
  </section>
);

const Details: React.FC<{ row: Row }> = ({ row }) => (
  <div className={styles.details}>
    <div className={styles.cards}>
      {COLUMN_LAYOUT.map((titles) => (
        <div key={titles.join()} className={styles.column}>
          {titles.map((title) => {
            const section = SECTIONS.find((s) => s.title === title);
            return section ? <Section key={title} row={row} title={title} items={section.items} /> : null;
          })}
        </div>
      ))}
    </div>
  </div>
);

/**
 * Bookings list: who, how to reach them and when they're due up front; everything else grouped
 * in the expanded row.
 */
const DailiyBookingsPatientList: React.FC<DailiyBookingsPatientListProps> = ({ patientListData }) => {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const rows = useMemo(() => (patientListData ?? []).map((row, index) => ({ row, index })), [patientListData]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(({ row }) =>
      [row.person_name, row.ccc_number, row.upi_number, row.phone_number, row.identifiers].some((v) =>
        clean(v).toLowerCase().includes(q),
      ),
    );
  }, [rows, query]);

  useEffect(() => {
    setPage(1);
    setExpanded(new Set());
  }, [rows, query]);

  const offset = (page - 1) * pageSize;
  const pageRows = filtered.slice(offset, offset + pageSize);

  const toggle = (index: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  return (
    <div className={styles.list}>
      <div className={styles.toolbar}>
        <p className={styles.count} aria-live="polite">
          {query ? (
            <>
              <strong>{filtered.length}</strong> of {rows.length} {rows.length === 1 ? 'patient' : 'patients'} match
            </>
          ) : (
            <>
              <strong>{rows.length}</strong> {rows.length === 1 ? 'patient' : 'patients'} · open a row for full details
            </>
          )}
        </p>
        <Search
          size="md"
          labelText="Search bookings"
          placeholder="Search name, CCC, UPI or phone"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={styles.search}
        />
      </div>

      <div className={styles.tableWrap}>
        <Table size="md" useZebraStyles={false} className={styles.table}>
          <TableHead>
            <TableRow>
              <TableExpandHeader aria-label="Show details" />
              <TableHeader className={styles.indexCol}>No.</TableHeader>
              <TableHeader>Patient Name</TableHeader>
              <TableHeader className={styles.wideOnly}>CCC / UPI Number</TableHeader>
              <TableHeader className={styles.wideOnly}>Phone Number</TableHeader>
              <TableHeader className={styles.wideOnly}>Program</TableHeader>
              <TableHeader>RTC Date</TableHeader>
              <TableHeader className={styles.wideOnly}>Visit Type</TableHeader>
              <TableHeader className={styles.wideOnly}>Latest VL</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {pageRows.length === 0 && (
              <TableRow>
                <TableCell colSpan={COLUMNS} className={styles.emptyCell}>
                  No patients match your search. Try a different name, number or phone.
                </TableCell>
              </TableRow>
            )}
            {pageRows.map(({ row, index }, i) => {
              const isOpen = expanded.has(index);
              const name = tidyCase(row.person_name);
              const sexAge = [formatSex(row.gender), clean(row.age) && `${clean(row.age)} yrs`]
                .filter(Boolean)
                .join(' · ');
              const ccc = clean(row.ccc_number);
              const upi = clean(row.upi_number);
              const phone = clean(row.phone_number);
              const program = tidyCase(row.program);
              const visit = splitDated(row.visit_type);
              return (
                <React.Fragment key={row.patient_uuid ?? index}>
                  <TableExpandRow
                    isExpanded={isOpen}
                    onExpand={() => toggle(index)}
                    aria-label={isOpen ? 'Hide details' : 'Show details'}
                    className={isOpen ? styles.openRow : undefined}
                  >
                    <TableCell className={styles.indexCol}>{offset + i + 1}</TableCell>
                    <TableCell className={styles.nameCell}>
                      <span className={styles.name}>{name || <Dash />}</span>
                      {sexAge && <span className={styles.sub}>{sexAge}</span>}
                      <span className={styles.phoneMeta}>
                        {ccc && <span>{ccc}</span>}
                        {phone && <span>{phone}</span>}
                      </span>
                    </TableCell>
                    <TableCell className={styles.wideOnly}>
                      {ccc || upi ? (
                        <span className={styles.ids}>
                          {ccc && <span>{ccc}</span>}
                          {upi && <span className={styles.sub}>{upi}</span>}
                        </span>
                      ) : (
                        <Dash />
                      )}
                    </TableCell>
                    <TableCell className={`${styles.wideOnly} ${styles.nowrap}`}>{phone || <Dash />}</TableCell>
                    <TableCell className={styles.wideOnly}>
                      {program ? <span className={styles.program}>{program}</span> : <Dash />}
                    </TableCell>
                    <TableCell className={styles.nowrap}>{formatDate(row.rtc_date) || <Dash />}</TableCell>
                    <TableCell className={`${styles.wideOnly} ${styles.visitCell}`}>
                      {visit.label ? <Stacked main={visit.label} sub={visit.date} /> : <Dash />}
                    </TableCell>
                    <TableCell className={`${styles.wideOnly} ${styles.nowrap}`}>
                      {clean(row.latest_vl) || <Dash />}
                    </TableCell>
                  </TableExpandRow>
                  {isOpen && (
                    <TableExpandedRow colSpan={COLUMNS} className={styles.expanded}>
                      <Details row={row} />
                    </TableExpandedRow>
                  )}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {filtered.length > 0 && (
        <Pagination
          className={styles.pagination}
          size="md"
          page={page}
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
            setExpanded(new Set());
          }}
        />
      )}
    </div>
  );
};
export default DailiyBookingsPatientList;
