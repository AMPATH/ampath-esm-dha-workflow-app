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
import styles from './daily-bookings-patient-list.scss';

interface DailiyBookingsPatientListProps {
  patientListData: DailyBookingsResult[];
}

type Row = DailyBookingsResult;

const PAGE_SIZES = [25, 50, 100];

const text = (v: unknown) => (v === null || v === undefined || String(v).trim() === '' ? '' : String(v).trim());

/** Everything that isn't in the main columns, shown when a row is expanded (empty values are left out). */
const DETAILS: { label: string; value: (r: Row) => unknown }[] = [
  { label: 'Sex', value: (r) => r.gender },
  { label: 'Age', value: (r) => r.age },
  { label: 'Date of birth', value: (r) => r.birthdate },
  { label: 'Identifiers', value: (r) => r.identifiers },
  { label: 'Last appointment', value: (r) => r.last_appointment },
  { label: 'Latest RTC date', value: (r) => r.latest_rtc_date },
  { label: 'Med pickup date', value: (r) => r.med_pick_up_date },
  { label: 'Current meds', value: (r) => r.cur_meds },
  { label: 'ARV start date', value: (r) => r.arv_first_regimen_start_date },
  { label: 'VL category', value: (r) => r.vl_category },
  { label: 'Latest VL date', value: (r) => r.latest_vl_date },
  { label: 'CD4 results', value: (r) => r.cd4_results },
  { label: 'CD4 date', value: (r) => r.cd4_date },
  { label: 'WHO stage', value: (r) => r.stage },
  { label: 'Height', value: (r) => r.height },
  { label: 'Weight', value: (r) => r.weight },
  { label: 'HIV disclosure', value: (r) => r.hiv_disclosure_status },
  { label: 'Patient categorization', value: (r) => r.patient_categorization },
  { label: 'Patient category', value: (r) => r.patient_category },
  { label: 'Service delivery model', value: (r) => r.service_delivery_model },
  { label: 'DSD model', value: (r) => r.dsd_model },
  { label: 'TB screening date', value: (r) => r.tb_screening_date },
  { label: 'TB screening result', value: (r) => r.tb_screening_result },
  { label: 'COVID-19 vaccination', value: (r) => r.covid_19_vaccination_status },
];

const Dash = () => <span className={styles.muted}>—</span>;

/**
 * Bookings list: the columns staff act on (who, how to reach them, when they're due) up front;
 * every other detail one click away in the expanded row.
 */
const DailiyBookingsPatientList: React.FC<DailiyBookingsPatientListProps> = ({ patientListData }) => {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const rows = useMemo(() => patientListData ?? [], [patientListData]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows.map((row, index) => ({ row, index }));
    return rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) =>
        [row.person_name, row.ccc_number, row.upi_number, row.phone_number, row.identifiers].some((v) =>
          text(v).toLowerCase().includes(q),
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
              <strong>{filtered.length}</strong> of {rows.length} match
            </>
          ) : (
            <>
              <strong>{rows.length}</strong> {rows.length === 1 ? 'patient' : 'patients'}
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
              <TableHeader>Name</TableHeader>
              <TableHeader className={styles.wideOnly}>CCC / UPI</TableHeader>
              <TableHeader className={styles.wideOnly}>Phone</TableHeader>
              <TableHeader className={styles.wideOnly}>Program</TableHeader>
              <TableHeader>RTC date</TableHeader>
              <TableHeader className={styles.wideOnly}>Visit type</TableHeader>
              <TableHeader className={styles.wideOnly}>Latest VL</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {pageRows.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className={styles.emptyCell}>
                  No patients match your search. Try a different name, number or phone.
                </TableCell>
              </TableRow>
            )}
            {pageRows.map(({ row, index }, i) => {
              const isOpen = expanded.has(index);
              const details = DETAILS.map((d) => ({ label: d.label, value: text(d.value(row)) })).filter(
                (d) => d.value,
              );
              return (
                <React.Fragment key={row.patient_uuid ?? index}>
                  <TableExpandRow
                    isExpanded={isOpen}
                    onExpand={() => toggle(index)}
                    aria-label={isOpen ? 'Hide details' : 'Show details'}
                  >
                    <TableCell className={styles.indexCol}>{offset + i + 1}</TableCell>
                    <TableCell className={styles.name}>
                      {text(row.person_name) || <Dash />}
                      <span className={styles.phoneMeta}>
                        {[text(row.ccc_number), text(row.phone_number), text(row.program)].filter(Boolean).join(' · ')}
                      </span>
                    </TableCell>
                    <TableCell className={styles.wideOnly}>
                      <div className={styles.ids}>
                        {text(row.ccc_number) && <span>{text(row.ccc_number)}</span>}
                        {text(row.upi_number) && <span className={styles.muted}>{text(row.upi_number)}</span>}
                        {!text(row.ccc_number) && !text(row.upi_number) && <Dash />}
                      </div>
                    </TableCell>
                    <TableCell className={styles.wideOnly}>{text(row.phone_number) || <Dash />}</TableCell>
                    <TableCell className={styles.wideOnly}>{text(row.program) || <Dash />}</TableCell>
                    <TableCell className={styles.nowrap}>{text(row.rtc_date) || <Dash />}</TableCell>
                    <TableCell className={styles.wideOnly}>{text(row.visit_type) || <Dash />}</TableCell>
                    <TableCell className={styles.wideOnly}>{text(row.latest_vl) || <Dash />}</TableCell>
                  </TableExpandRow>
                  {isOpen && (
                    <TableExpandedRow colSpan={9}>
                      {details.length ? (
                        <dl className={styles.details}>
                          {details.map((d) => (
                            <div key={d.label} className={styles.detail}>
                              <dt>{d.label}</dt>
                              <dd>{d.value}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className={styles.muted}>No further details recorded.</p>
                      )}
                    </TableExpandedRow>
                  )}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {filtered.length > PAGE_SIZES[0] && (
        <Pagination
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
          }}
        />
      )}
    </div>
  );
};
export default DailiyBookingsPatientList;
