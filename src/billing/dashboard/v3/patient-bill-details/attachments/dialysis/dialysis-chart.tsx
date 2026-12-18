import React, { forwardRef, useEffect, useMemo, useState } from 'react';
import { showSnackbar, useSession } from '@openmrs/esm-framework';
import styles from './dialysis-chart.scss';
import { type VisitSummaryResponse } from '../type';
import { fetchCaseSummary } from '../../../../../billing-claims.resource';
import { buildDialysisChart, formatDayTime } from './dialysis-helper';

/*
 * Haemodialysis monitoring chart, laid out like the renal unit's paper chart.
 * Every value comes from the patient's case summary; anything not recorded stays blank.
 */

const Field: React.FC<{ label: string; value?: React.ReactNode; wide?: boolean }> = ({ label, value, wide }) => (
  <div className={`${styles.field} ${wide ? styles.fieldWide : ''}`}>
    <div className={styles.label}>{label}</div>
    <div className={styles.value}>{value || ' '}</div>
  </div>
);

const Card: React.FC<{ title: string; aside?: React.ReactNode; children: React.ReactNode }> = ({
  title,
  aside,
  children,
}) => (
  <section className={styles.card} data-pdf-block>
    <header className={styles.cardHeader}>
      <h2 className={styles.cardTitle}>{title}</h2>
      {aside ? <span className={styles.cardAside}>{aside}</span> : null}
    </header>
    <div className={styles.cardBody}>{children}</div>
  </section>
);

interface DialysisChartProps {
  patientUuid: string;
}

const DialysisChart = forwardRef<HTMLDivElement, DialysisChartProps>(({ patientUuid }, ref) => {
  const [summary, setSummary] = useState<VisitSummaryResponse | null>(null);
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid;
  const facilityName = session?.sessionLocation?.display ?? '';

  useEffect(() => {
    if (!locationUuid || !patientUuid) return;
    let cancelled = false;
    fetchCaseSummary(locationUuid, patientUuid)
      .then((res) => !cancelled && setSummary(res ?? null))
      .catch(() =>
        showSnackbar({
          kind: 'error',
          title: 'Could not load the dialysis chart',
          subtitle: 'The case summary could not be fetched. Please try again.',
        }),
      );
    return () => {
      cancelled = true;
    };
  }, [locationUuid, patientUuid]);

  const chart = useMemo(() => buildDialysisChart(summary), [summary]);
  const demographics = summary?.demographics;
  const generatedAt = formatDayTime(new Date().toISOString());

  return (
    <div className={styles.root} ref={ref}>
      <header className={styles.header}>
        <div className={styles.facility}>
          <h1 className={styles.facilityName}>{facilityName}</h1>
        </div>
        <div className={styles.docMeta}>
          <div className={styles.docTitle}>Haemodialysis monitoring chart</div>
          <div className={styles.docRef}>&nbsp;</div>
          <div className={styles.docDate}>{chart.recordedAt}</div>
          <div className={styles.tags}>
            <span className={styles.tagDept}>Renal and nephrology</span>
          </div>
        </div>
      </header>

      <div className={styles.patientBand} data-pdf-block>
        <Field label="Patient" value={demographics?.name} />
        <Field label="Patient number" value={demographics?.patientId || demographics?.crNumber} />
        <Field
          label="Age"
          value={/^\d+$/.test(demographics?.age ?? '') ? `${demographics.age} years` : demographics?.age}
        />
        <Field
          label="Sex"
          value={
            ({ M: 'Male', F: 'Female' } as Record<string, string>)[demographics?.gender ?? ''] ?? demographics?.gender
          }
        />
        <Field label="Filed" value={chart.recordedAt} />
      </div>

      <Card title="Treatment">
        <div className={styles.grid}>
          <Field label="Date of treatment" value={chart.treatment.date} />
          <Field label="Treatment number" value={chart.treatment.number} />
          <Field label="Attending physician" value={chart.treatment.physician} wide />
          <Field label="Diagnosis" value={chart.treatment.diagnosis} wide />
          <Field label="Schedule shift" value={chart.treatment.shift} />
          <Field label="Machine or bay" value={chart.treatment.machineOrBay} />
          <Field label="Time started" value={chart.treatment.timeStarted} />
          <Field label="Duration" value={chart.treatment.duration} />
          <Field label="Frequency of dialysis" value={chart.treatment.frequency} wide />
        </div>
      </Card>

      <Card title="Last treatment">
        <p className={styles.muted}>Carried forward from the previous session.</p>
        <p className={styles.text}>{chart.lastTreatment || ' '}</p>
      </Card>

      <Card title="Patient check">
        <table className={styles.checkTable}>
          <thead>
            <tr>
              <th />
              <th>Pre-dialysis</th>
              <th>Post-dialysis</th>
            </tr>
          </thead>
          <tbody>
            {chart.check.map((row) => (
              <tr key={row.label}>
                <td className={styles.checkLabel}>{row.label}</td>
                <td>{row.pre}</td>
                <td>{row.post}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title="Prescription">
        <div className={styles.grid}>
          <Field label="Dry weight" value={chart.prescription.dryWeight} />
          <Field label="Weight gain" value={chart.prescription.weightGain} />
          <Field label="Blood flow rate (Qb)" value={chart.prescription.bloodFlowRate} />
          <Field label="UF goal" value={chart.prescription.ufGoal} />
          <Field label="UF achieved" value={chart.prescription.ufAchieved} />
          <Field label="Na profile" value={chart.prescription.naProfile} />
          <Field label="UF profile" value={chart.prescription.ufProfile} />
        </div>
      </Card>

      <Card title="Anticoagulation and anaesthesia">
        <div className={styles.grid}>
          <Field label="Agent" value={chart.anticoagulation.agent} />
          <Field label="Bolus" value={chart.anticoagulation.bolus} />
          <Field label="Hourly" value={chart.anticoagulation.hourly} />
          <Field label="Flushing" value={chart.anticoagulation.flushing} />
          <Field label="Anaesthesia" value={chart.anticoagulation.anaesthesia} />
        </div>
      </Card>

      <Card title="Machine, dialyser and dialysate">
        <div className={styles.grid}>
          <Field label="Machine number" value={chart.machine.machineNumber} />
          <Field label="Dialyser" value={chart.machine.dialyser} />
          <Field label="Reuse number" value={chart.machine.reuseNumber} />
          <Field label="Lot number" value={chart.machine.lotNumber} />
          <Field label="Sterilant" value={chart.machine.sterilant} />
          <Field label="Residual test" value={chart.machine.residualTest} />
          <Field label="Dialysate flow rate" value={chart.machine.dialysateFlowRate} />
          <Field label="Dialysate bath" value={chart.machine.dialysateBath} />
          <Field label="Dialyser type" value={chart.machine.dialyserType} />
          <Field label="Dialyser size" value={chart.machine.dialyserSize} />
          <Field label="Conductivity" value={chart.machine.conductivity} />
          <Field label="Dialysate temperature" value={chart.machine.dialysateTemperature} />
        </div>
      </Card>

      <Card title="Vascular access">
        <div className={styles.grid}>
          <Field label="Side" value={chart.access.side} />
          <Field label="Access type" value={chart.access.type} />
          <Field label="Thrill or bruit" value={chart.access.thrillOrBruit} />
          <Field label="Needle gauge" value={chart.access.needleGauge} />
          <Field label="Arterial inflow" value={chart.access.arterialInflow} />
          <Field label="Arterial discharge at site" value={chart.access.arterialDischarge} />
          <Field label="Venous outflow" value={chart.access.venousOutflow} />
          <Field label="Venous discharge at site" value={chart.access.venousDischarge} />
        </div>
      </Card>

      <Card title="Latest haemoglobin">
        <div className={styles.grid}>
          <Field label="Latest Hb" value={chart.haemoglobin.value} />
          <Field label="Date taken" value={chart.haemoglobin.date} />
          <Field label="From" value={chart.haemoglobin.from} wide />
        </div>
      </Card>

      <Card
        title="Intra-dialytic monitoring"
        aside={chart.monitoring.length ? `${chart.monitoring.length} rounds` : undefined}
      >
        <p className={styles.muted}>One row per observation round, normally every 30 to 60 minutes through the run.</p>
        <table className={styles.roundsTable}>
          <thead>
            <tr>
              <th>Time</th>
              <th>BP</th>
              <th className={styles.num}>HR</th>
              <th className={styles.num}>
                AP<span>mmHg</span>
              </th>
              <th className={styles.num}>
                VP<span>mmHg</span>
              </th>
              <th className={styles.num}>
                UF removed<span>mL</span>
              </th>
              <th className={styles.num}>
                UF rate<span>mL/h</span>
              </th>
              <th className={styles.num}>
                TMP<span>mmHg</span>
              </th>
              <th className={styles.num}>
                BFR<span>mL/min</span>
              </th>
              <th className={styles.num}>
                Heparin<span>IU</span>
              </th>
              <th className={styles.num}>
                Temp<span>°C</span>
              </th>
              <th>Nurse’s notes</th>
            </tr>
          </thead>
          <tbody>
            {chart.monitoring.length ? (
              chart.monitoring.map((r, i) => (
                <tr key={i}>
                  <td>{r.time}</td>
                  <td>{r.bp}</td>
                  <td className={styles.num}>{r.hr}</td>
                  <td className={styles.num}>{r.ap}</td>
                  <td className={styles.num}>{r.vp}</td>
                  <td className={styles.num}>{r.ufRemoved}</td>
                  <td className={styles.num}>{r.ufRate}</td>
                  <td className={styles.num}>{r.tmp}</td>
                  <td className={styles.num}>{r.bfr}</td>
                  <td className={styles.num}>{r.heparin}</td>
                  <td className={styles.num}>{r.temp}</td>
                  <td className={styles.notesCell}>
                    {r.notes}
                    {r.nurse ? <span className={styles.byline}>{r.nurse}</span> : null}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={12}>&nbsp;</td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <section className={`${styles.card} ${styles.inlineCard}`} data-pdf-block>
        <span className={styles.label}>Complications during the run</span>
        <span className={styles.inlineValue}>{chart.complications}</span>
      </section>

      <Card
        title="Medications given"
        aside={chart.medications.length ? `${chart.medications.length} entries` : undefined}
      >
        <table className={styles.listTable}>
          <thead>
            <tr>
              <th>Time</th>
              <th>Medication</th>
              <th>Dose</th>
              <th>Route</th>
              <th>Given by</th>
            </tr>
          </thead>
          <tbody>
            {chart.medications.length ? (
              chart.medications.map((m, i) => (
                <tr key={i}>
                  <td>{m.time}</td>
                  <td>{m.medication}</td>
                  <td>{m.dose}</td>
                  <td>{m.route}</td>
                  <td>{m.givenBy}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5}>&nbsp;</td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <Card title="Endorsements and patient education">
        <div className={styles.twoCol}>
          <Field label="Endorsements" value={chart.endorsements} />
          <Field label="Patient education" value={chart.patientEducation} />
        </div>
      </Card>

      <Card title="Notes">
        <p className={styles.text}>{chart.notes || ' '}</p>
      </Card>

      <Card title="Signatures">
        <p className={styles.muted}>The nurse responsible for each step. A chart is a signed record.</p>
        <div className={styles.signatures}>
          {chart.signatures.map((s) => (
            <div key={s.step} className={styles.signature}>
              <div className={styles.label}>{s.step} · RN</div>
              <div className={styles.signName}>{s.name || ' '}</div>
              <div className={styles.signAt}>{s.at ? `at ${s.at}` : ' '}</div>
              <div className={styles.signLine}>Signature</div>
            </div>
          ))}
        </div>
      </Card>

      <footer className={styles.footer} data-pdf-block>
        Generated {generatedAt}
      </footer>
    </div>
  );
});

DialysisChart.displayName = 'DialysisChart';

export default DialysisChart;
