import React, { forwardRef } from 'react';
import { type LabComponent } from './lab-panel';
import { type DischargeSummaryModel, type MedicationRow, PENDING_RESULT } from './discharge-summary.model';
import styles from './discharge-summary.scss';

/** Columns out of 12. */
type Span = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 12;

const Field: React.FC<{ label: string; value?: string; span?: Span; tall?: boolean; muted?: string }> = ({
  label,
  value,
  span = 12,
  tall,
  muted,
}) => (
  <div className={styles.field} style={{ gridColumn: `span ${span}` }}>
    <div className={styles.label}>{label}</div>
    <div className={`${styles.box} ${tall ? styles.tall : ''}`}>
      {value || (muted ? <span className={styles.muted}>{muted}</span> : null)}
    </div>
  </div>
);

const Section: React.FC<{ number?: number; title: string; children: React.ReactNode }> = ({
  number,
  title,
  children,
}) => (
  <section className={styles.section} data-pdf-block>
    <h2 className={styles.band}>{number ? `${number}.  ${title}` : title}</h2>
    {children}
  </section>
);

const Grid: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className={styles.grid}>{children}</div>;

/** A panel's parameters, three name/value pairs per line, read left to right. */
function LabPanel({ components }: { components: Array<LabComponent> }) {
  const perLine = 3;
  const lines = Array.from({ length: Math.ceil(components.length / perLine) }, (_, i) =>
    components.slice(i * perLine, i * perLine + perLine),
  );
  return (
    <table className={styles.labPanel} aria-label="Panel results">
      <tbody>
        {lines.map((line, i) => (
          <tr key={i}>
            {Array.from({ length: perLine }, (_, j) => {
              const c = line[j];
              return (
                <React.Fragment key={j}>
                  <th scope="row">{c?.name ?? ''}</th>
                  <td>{c?.value ?? ''}</td>
                </React.Fragment>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Table<T>({
  columns,
  rows,
  empty = 'None recorded',
  detail,
}: {
  columns: Array<{ header: string; width?: string; cell: (row: T) => React.ReactNode }>;
  rows: Array<T>;
  empty?: string;
  /** Optional full-width row under a row, e.g. a lab panel's parameters. */
  detail?: (row: T) => React.ReactNode;
}) {
  return (
    <table className={styles.table}>
      <colgroup>
        {columns.map((c) => (
          <col key={c.header} style={c.width ? { width: c.width } : undefined} />
        ))}
      </colgroup>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.header}>{c.header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length ? (
          rows.map((row, i) => {
            const extra = detail?.(row);
            return (
              <React.Fragment key={i}>
                <tr className={extra ? styles.hasDetail : undefined}>
                  {columns.map((c) => (
                    <td key={c.header}>{c.cell(row)}</td>
                  ))}
                </tr>
                {extra ? (
                  <tr className={styles.detailRow}>
                    <td colSpan={columns.length}>{extra}</td>
                  </tr>
                ) : null}
              </React.Fragment>
            );
          })
        ) : (
          <tr>
            <td colSpan={columns.length} className={styles.muted}>
              {empty}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

const MEDICATION_COLUMNS: Array<{ header: string; width?: string; key: keyof MedicationRow }> = [
  { header: 'Drug name', width: '30%', key: 'drug' },
  { header: 'Dose / strength', key: 'dose' },
  { header: 'Route', key: 'route' },
  { header: 'Frequency', key: 'frequency' },
  { header: 'Duration', key: 'duration' },
  { header: 'Quantity', key: 'quantity' },
];

const list = (items: Array<string>) => items.join('; ');
const join = (parts: Array<string>, sep: string) => parts.filter(Boolean).join(sep);
const NOT_RECORDED = 'Not recorded';

/**
 * The printable discharge summary, laid out like the facility's paper template. Each section is a
 * `data-pdf-block` so the PDF never breaks inside one; the patient strip repeats on later pages.
 */
const Letterhead: React.FC<{
  letterhead: DischargeSummaryModel['letterhead'];
  resolveUrl: (url: string) => string;
}> = ({ letterhead, resolveUrl }) => (
  <div className={styles.letterhead}>
    <div className={styles.logoSlot}>{letterhead.logoSrc && <img src={resolveUrl(letterhead.logoSrc)} alt="" />}</div>
    <div className={styles.letterheadText}>
      {letterhead.headerLines.map((line) => (
        <p key={line} className={styles.headerLine}>
          {line}
        </p>
      ))}
      <p className={styles.facilityName}>{letterhead.facilityName}</p>
      {letterhead.contactLines.map((line) => (
        <p key={line} className={styles.contactLine}>
          {line}
        </p>
      ))}
    </div>
    <div className={styles.logoSlot}>
      {letterhead.rightLogoSrc && <img src={resolveUrl(letterhead.rightLogoSrc)} alt="" />}
    </div>
  </div>
);

interface DischargeSummaryDocumentProps {
  model: DischargeSummaryModel;
  /** Turns configured logo paths into URLs (the framework's interpolateUrl). */
  resolveUrl?: (url: string) => string;
}

const DischargeSummaryDocument = forwardRef<HTMLDivElement, DischargeSummaryDocumentProps>(
  ({ model, resolveUrl = (url) => url }, ref) => {
    const { biodata, stay, diagnosis, examination, condition, followUp, authentication } = model;
    const { vitals } = examination;
    let n = 0;
    const next = () => ++n;

    return (
      <div ref={ref} className={styles.document}>
        <div className={styles.repeatStrip} data-pdf-repeat>
          <div className={styles.topBar} />
          <p className={styles.repeatTitle}>{model.title}</p>
          <Grid>
            <Field label="Patient name" value={biodata.fullName} span={8} />
            <Field label="Inpatient number" value={biodata.inpatientNumber} span={4} />
          </Grid>
        </div>

        <header className={styles.header} data-pdf-block>
          <div className={styles.topBar} />
          <Letterhead letterhead={model.letterhead} resolveUrl={resolveUrl} />
          <h1 className={styles.title}>{model.title}</h1>
          <p className={styles.subtitle}>Patient information, hospital course and discharge plan</p>
          <Grid>
            <Field label="Health facility name" value={model.facility.name} span={6} />
            <Field label="Facility ID (FID)" value={model.facility.code} span={2} />
            <Field label="Ward / department" value={model.facility.ward} span={4} />
          </Grid>
        </header>

        <Section number={next()} title="Patient Biodata">
          <Grid>
            <Field label="Full name" value={biodata.fullName} span={6} />
            <Field label="Date of birth" value={biodata.dateOfBirth} span={3} />
            <Field label="Age" value={biodata.age} span={2} />
            <Field label="Sex" value={biodata.sex} span={1} />
            <Field label="ID / birth certificate no." value={biodata.idNumber} span={4} />
            <Field label="SHA membership no." value={biodata.shaNumber} span={4} />
            <Field label="Inpatient no." value={biodata.inpatientNumber} span={4} />
            <Field label="Contact number" value={biodata.phone} span={3} />
            <Field label="Next of kin and contact" value={biodata.nextOfKin} span={5} />
            <Field label="Residence" value={biodata.residence} span={4} />
            <Field
              label="Allergies and adverse drug reactions"
              value={biodata.allergies?.length ? list(biodata.allergies) : ''}
              muted={biodata.allergies === null ? 'Could not load the allergy list' : 'None recorded'}
            />
          </Grid>
        </Section>

        <Section number={next()} title="Admission and Discharge Details">
          <Grid>
            <Field label="Date / time of admission" value={stay.admittedAt} span={5} />
            <Field label="Date / time of discharge" value={stay.dischargedAt} span={4} />
            <Field label="Length of stay (days)" value={stay.lengthOfStay} span={3} />
            <Field label="Admission type" value={stay.admissionType} span={3} />
            <Field label="Attending clinician / consultant" value={stay.attendingClinician} span={5} />
            <Field label="Preauthorization reference" value={stay.preauthReference} span={4} />
          </Grid>
        </Section>

        <Section number={next()} title="Diagnosis">
          <Grid>
            <Field label="Admission diagnosis" value={list(diagnosis.admission)} span={6} muted={NOT_RECORDED} />
            <Field label="Final primary diagnosis" value={list(diagnosis.primary)} span={6} muted={NOT_RECORDED} />
            <Field label="Secondary diagnoses / comorbidities" value={list(diagnosis.secondary)} span={8} />
            <Field label={diagnosis.codesLabel} value={list(diagnosis.codes)} span={4} />
            <Field label="Complications" value={diagnosis.complications} />
          </Grid>
        </Section>

        <Section number={next()} title="Clinical History and Presentation">
          <Field label="" value={model.history} tall />
        </Section>

        <Section number={next()} title="Physical Examination on Admission">
          <Grid>
            <Field label="BP" value={vitals.bp} span={2} />
            <Field label="Pulse" value={vitals.pulse} span={2} />
            <Field label="Resp. rate" value={vitals.respiratoryRate} span={2} />
            <Field label="Temperature" value={vitals.temperature} span={2} />
            <Field label="SpO2" value={vitals.spo2} span={2} />
            <Field label="Weight" value={vitals.weight} span={2} />
            <Field label="Examination findings" value={examination.findings} tall />
          </Grid>
        </Section>

        <Section number={next()} title="Investigations Undertaken">
          <Table
            columns={[
              { header: 'Date', width: '16%', cell: (r) => r.date },
              { header: 'Investigation', width: '38%', cell: (r) => r.test },
              {
                header: 'Results / findings',
                cell: (r) =>
                  r.result === PENDING_RESULT ? (
                    <span className={styles.muted}>{r.result}</span>
                  ) : r.components ? (
                    <span className={styles.muted}>{r.components.length} parameters below</span>
                  ) : (
                    r.result
                  ),
              },
            ]}
            rows={model.investigations}
            detail={(r) => (r.components ? <LabPanel components={r.components} /> : null)}
            empty="No investigations ordered in this visit"
          />
          {model.investigationsSummary && (
            <Grid>
              <Field label="Summary of results received" value={model.investigationsSummary} />
            </Grid>
          )}
        </Section>

        <Section number={next()} title="Course of Management During Hospitalization">
          <Field label="" value={model.courseOfManagement} tall />
        </Section>

        <Section number={next()} title="Procedures and Surgical Interventions">
          <Table
            columns={[
              { header: 'Date', width: '14%', cell: (r) => r.date },
              { header: 'Procedure', width: '28%', cell: (r) => r.procedure },
              { header: 'Indication', width: '26%', cell: (r) => r.indication },
              { header: 'Findings / outcome', cell: (r) => r.outcome },
            ]}
            rows={model.procedures}
          />
        </Section>

        <Section number={next()} title="Medications Administered During Admission">
          <Table
            columns={MEDICATION_COLUMNS.filter((c) => c.key !== 'quantity').map((c) => ({
              header: c.header === 'Dose / strength' ? 'Dose' : c.header,
              width: c.width,
              cell: (r: MedicationRow) => r[c.key],
            }))}
            rows={model.medicationsAdministered}
          />
        </Section>

        <Section number={next()} title="Clinical Condition at Discharge">
          <Grid>
            <Field label="" value={condition.text} />
            <Field label="Discharge outcome" value={condition.outcome} span={5} />
            <Field label="Pending results / follow-up" value={condition.pending} span={7} muted="None pending" />
          </Grid>
        </Section>

        <Section number={next()} title="Discharge Medications">
          <Table
            columns={MEDICATION_COLUMNS.map((c) => ({
              header: c.header,
              width: c.width,
              cell: (r: MedicationRow) => r[c.key],
            }))}
            rows={model.dischargeMedications}
            empty="No discharge medications prescribed"
          />
        </Section>

        <Section number={next()} title="Discharge Instructions and Patient Education">
          <Field label="" value={model.instructions} tall />
        </Section>

        <Section number={next()} title="Follow-up Plan">
          <Grid>
            <Field label="TCA date" value={followUp.tcaDate} span={3} />
            <Field label="Clinic / reviewing clinician" value={followUp.clinic} span={4} />
            <Field label="Purpose of follow-up" value={followUp.purpose} span={5} />
          </Grid>
        </Section>

        {model.otherAnswers.length > 0 && (
          <Section title="Other Recorded Details">
            <Table
              columns={[
                { header: 'Item', width: '35%', cell: (r) => r.label },
                { header: 'Value', cell: (r) => r.value },
              ]}
              rows={model.otherAnswers}
            />
          </Section>
        )}

        <Section number={next()} title="Clinician Authentication">
          <Grid>
            <Field
              label="Discharging clinician / designation"
              value={join([authentication.clinician, authentication.designation], ' / ')}
              span={6}
            />
            <Field label="Registration number" value={authentication.registrationNumber} span={3} />
            <Field label="Date / time" value={authentication.dateTime} span={3} />
            <div className={styles.field} style={{ gridColumn: 'span 6' }}>
              <div className={styles.label}>Signature</div>
              <div className={`${styles.box} ${styles.sign}`} />
            </div>
            <div className={styles.field} style={{ gridColumn: 'span 6' }}>
              <div className={styles.label}>Official facility stamp</div>
              <div className={`${styles.box} ${styles.sign}`} />
            </div>
          </Grid>
        </Section>

        <footer className={styles.footer}>{model.footerText}</footer>
      </div>
    );
  },
);

export default DischargeSummaryDocument;
