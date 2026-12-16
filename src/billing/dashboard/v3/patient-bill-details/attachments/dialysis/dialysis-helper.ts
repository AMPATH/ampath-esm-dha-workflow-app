import { type ClinicalNote, type ClinicalField, type LabOrder, type VisitSummaryResponse } from '../type';

/*
 * Builds the haemodialysis monitoring chart from the case summary.
 *
 * The chart's fields are read from the dialysis forms' clinical notes by label:
 *   DOCTORNOTES   – the physician's plan for the session
 *   HEMODIALYSIS  – the session record (prescription, machine, access, post-dialysis check)
 *   INTRADIALYTIC – one note per observation round
 * A field whose label is not recorded stays blank ('') so the chart never shows a guess.
 */

type Fields = ClinicalField[] | undefined;

const norm = (s: string) =>
  (s ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();

/** First non-empty value whose label matches one of the patterns (tried in order). */
const pick = (fields: Fields, ...patterns: RegExp[]): string => {
  if (!fields?.length) return '';
  for (const pattern of patterns) {
    const hit = fields.find((f) => pattern.test(norm(f.label)) && `${f.value ?? ''}`.trim() !== '');
    if (hit) return `${hit.value}`.trim();
  }
  return '';
};

/** Same, across several notes: the first note that has it wins. */
const pickAny = (notes: Array<ClinicalNote | undefined>, ...patterns: RegExp[]): string => {
  for (const note of notes) {
    const value = pick(note?.fields, ...patterns);
    if (value) return value;
  }
  return '';
};

const isNumber = (v: string) => /^-?\d+(\.\d+)?$/.test(v.trim());
/** Adds the unit only to a bare number, so a value already written with its unit is kept as is. */
export const withUnit = (v: string, unit: string) => (v && isNumber(v) ? `${v} ${unit}`.replace(' %', '%') : v);

const bp = (systolic: string, diastolic: string, combined = '') =>
  combined || (systolic && diastolic ? `${systolic}/${diastolic}` : '');

const latest = (notes: ClinicalNote[], type: string) =>
  notes
    .filter((n) => n.encounterType === type)
    .sort((a, b) => new Date(b.datetime).getTime() - new Date(a.datetime).getTime())[0];

const allAsc = (notes: ClinicalNote[], type: string) =>
  notes
    .filter((n) => n.encounterType === type)
    .sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());

export const formatDay = (d?: string) =>
  d && !isNaN(new Date(d).getTime())
    ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';
export const formatTime = (d?: string) =>
  d && !isNaN(new Date(d).getTime())
    ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
    : '';
export const formatDayTime = (d?: string) => (formatDay(d) ? `${formatDay(d)}, ${formatTime(d)}` : '');

export interface MonitoringRound {
  time: string;
  bp: string;
  hr: string;
  ap: string;
  vp: string;
  ufRemoved: string;
  ufRate: string;
  tmp: string;
  bfr: string;
  heparin: string;
  temp: string;
  notes: string;
  nurse: string;
}

export interface DialysisChartData {
  recordedAt: string;
  treatment: {
    date: string;
    number: string;
    physician: string;
    diagnosis: string;
    shift: string;
    machineOrBay: string;
    timeStarted: string;
    duration: string;
    frequency: string;
  };
  lastTreatment: string;
  check: Array<{ label: string; pre: string; post: string }>;
  prescription: {
    dryWeight: string;
    weightGain: string;
    bloodFlowRate: string;
    ufGoal: string;
    ufAchieved: string;
    naProfile: string;
    ufProfile: string;
  };
  anticoagulation: { agent: string; bolus: string; hourly: string; flushing: string; anaesthesia: string };
  machine: {
    machineNumber: string;
    dialyser: string;
    reuseNumber: string;
    lotNumber: string;
    sterilant: string;
    residualTest: string;
    dialysateFlowRate: string;
    dialysateBath: string;
    dialyserType: string;
    dialyserSize: string;
    conductivity: string;
    dialysateTemperature: string;
  };
  access: {
    side: string;
    type: string;
    thrillOrBruit: string;
    needleGauge: string;
    arterialInflow: string;
    arterialDischarge: string;
    venousOutflow: string;
    venousDischarge: string;
  };
  haemoglobin: { value: string; date: string; from: string };
  monitoring: MonitoringRound[];
  complications: string;
  medications: Array<{ time: string; medication: string; dose: string; route: string; givenBy: string }>;
  endorsements: string;
  patientEducation: string;
  notes: string;
  signatures: Array<{ step: string; name: string; at: string }>;
}

const HB_TEST = /\bH(A)?EMOGLOBIN\b|\bHB\b|\bHGB\b/i;

const latestHaemoglobin = (labOrders: LabOrder[] = []) => {
  const results = labOrders.flatMap((order) =>
    (order.results ?? [])
      .filter((r) => HB_TEST.test(r.test ?? '') && `${r.value ?? ''}`.trim() !== '')
      .map((r) => ({ ...r, orderNumber: order.orderNumber })),
  );
  const hb = results.sort((a, b) => new Date(b.datetime).getTime() - new Date(a.datetime).getTime())[0];
  if (!hb) return { value: '', date: '', from: '' };
  return {
    value: hb.units ? `${hb.value} ${hb.units}` : withUnit(`${hb.value}`, 'g/dL'),
    date: formatDay(hb.datetime),
    from: hb.orderNumber ? `Laboratory, ${hb.orderNumber}` : 'Laboratory',
  };
};

export function buildDialysisChart(summary?: VisitSummaryResponse | null): DialysisChartData {
  const notes = summary?.clinicalNotes ?? [];
  const hemo = latest(notes, 'HEMODIALYSIS');
  const doctor = latest(notes, 'DOCTORNOTES');
  const rounds = allAsc(notes, 'INTRADIALYTIC');
  const session = [hemo, doctor];
  const vitals = summary?.vitals;

  const P = (...patterns: RegExp[]) => pickAny(session, ...patterns);

  const preBp = bp(P(/PRE DIALYSIS SYSTOLIC/), P(/PRE DIALYSIS DIASTOLIC/), P(/PRE DIALYSIS (BLOOD PRESSURE|BP)$/));
  const postBp = bp(P(/POST DIALYSIS SYSTOLIC/), P(/POST DIALYSIS DIASTOLIC/), P(/POST DIALYSIS (BLOOD PRESSURE|BP)$/));

  const check = [
    {
      label: 'Temperature',
      pre: withUnit(P(/PRE DIALYSIS TEMP/) || vitals?.temperature || '', '°C'),
      post: withUnit(P(/POST DIALYSIS TEMP/), '°C'),
    },
    {
      label: 'Pulse rate',
      pre: withUnit(P(/PRE DIALYSIS (PULSE|HEART RATE)/) || vitals?.pulse || '', 'bpm'),
      post: withUnit(P(/POST DIALYSIS (PULSE|HEART RATE)/), 'bpm'),
    },
    {
      label: 'Respiratory rate',
      pre: withUnit(P(/PRE DIALYSIS RESP/) || vitals?.respiratoryRate || '', '/min'),
      post: withUnit(P(/POST DIALYSIS RESP/), '/min'),
    },
    { label: 'Blood pressure', pre: preBp || vitals?.bloodPressure || '', post: postBp },
    {
      label: 'O₂ saturation',
      pre: withUnit(P(/PRE DIALYSIS (O2|OXYGEN|SPO2)/) || vitals?.spo2 || '', '%'),
      post: withUnit(P(/POST DIALYSIS (O2|OXYGEN|SPO2)/), '%'),
    },
    {
      label: 'Weight',
      pre: withUnit(P(/PRE DIALYSIS WEIGHT/, /WEIGHT BEFORE/) || vitals?.weight || '', 'kg'),
      post: withUnit(P(/POST DIALYSIS WEIGHT/, /WEIGHT AFTER/), 'kg'),
    },
  ];

  // Rounds are ordered by the minute of the run they were taken at (NUMBER OF MINUTES), not by
  // when the note was saved: nurses often enter several rounds at once, out of order. A round
  // without a minute keeps its save order, after the timed ones.
  const minuteOf = (round: ClinicalNote) => {
    const m = parseFloat(pick(round.fields, /NUMBER OF MINUTES/, /MINUTES INTO/));
    return Number.isFinite(m) ? m : null;
  };
  const orderedRounds = rounds
    .map((round, i) => ({ round, i, minute: minuteOf(round) }))
    .sort((a, b) => (a.minute ?? Infinity) - (b.minute ?? Infinity) || a.i - b.i);

  const monitoring: MonitoringRound[] = orderedRounds.map(({ round, minute }) => {
    const f = round.fields;
    return {
      time: minute !== null ? `${minute} min` : formatTime(pick(f, /^TIME$/, /OBSERVATION TIME/) || round.datetime),
      bp: bp(pick(f, /SYSTOLIC/), pick(f, /DIASTOLIC/), pick(f, /^(BLOOD PRESSURE|BP)$/)),
      hr: pick(f, /PULSE/, /HEART RATE/),
      ap: pick(f, /ARTERIAL PRESSURE/),
      vp: pick(f, /VENOUS PRESSURE/),
      ufRemoved: pick(f, /UF ULTRAFILTRATION VOLUME/, /UF REMOVED/, /ULTRAFILTRATION VOLUME/),
      ufRate: pick(f, /UF ULTRAFILTRATION RATE/, /UF RATE/, /ULTRAFILTRATION RATE/),
      tmp: pick(f, /TRANSMEMBRANE/, /^TMP$/),
      bfr: pick(f, /BLOOD FLOW RATE/, /^BFR$/),
      heparin: pick(f, /HEPARIN DOSE ADMINISTERED/, /HEPARIN/),
      temp: pick(f, /^TEMPERATURE/, /TEMPERATURE C$/, /^TEMP\b/),
      notes: pick(f, /NURSE S NOTES/, /NURSING NOTES/, /THERAPEUTIC PLAN NOTES/, /REMARKS/, /NOTES/),
      nurse: '',
    };
  });

  // Only what was given on the day of the session: the visit's other prescriptions are not part of the run.
  const sessionDay = formatDay(hemo?.datetime);
  const meds = (summary?.medications ?? [])
    .filter((m) => !sessionDay || formatDay(m.date) === sessionDay)
    .map((m) => ({
      time: formatTime(m.date) || `${m.date ?? ''}`,
      medication: `${m.drug ?? ''}`,
      dose: `${m.dose ?? ''}`,
      route: `${m.route ?? ''}`,
      givenBy: '',
    }));

  const conditions = [...new Set((summary?.conditions ?? []).map((c) => c.description).filter(Boolean))];

  return {
    recordedAt: formatDayTime(hemo?.datetime ?? summary?.visit?.startDatetime),
    treatment: {
      date: formatDay(hemo?.datetime ?? summary?.visit?.startDatetime),
      number: P(/DIALYSIS SESSION NUMBER/, /TREATMENT NUMBER/),
      physician: P(/ATTENDING PHYSICIAN/, /NEPHROLOGIST/),
      diagnosis: summary?.demographics?.diagnosis || conditions.join('; '),
      shift: P(/SHIFT/),
      machineOrBay: P(/\bBAY\b/),
      timeStarted: P(/TIME STARTED/, /START TIME/),
      duration: P(/DURATION/),
      frequency: P(/FREQUENCY OF DIALYSIS/, /DIALYSIS FREQUENCY/),
    },
    lastTreatment: '',
    check,
    prescription: {
      dryWeight: withUnit(P(/DRY WEIGHT/), 'kg'),
      weightGain: withUnit(P(/WEIGHT GAIN/, /INTERDIALYTIC WEIGHT/), 'kg'),
      bloodFlowRate: withUnit(P(/BLOOD FLOW RATE/, /\bQB\b/), 'mL/min'),
      // UF volumes are recorded in mL on our forms.
      ufGoal: withUnit(P(/UF GOAL/, /ULTRAFILTRATION GOAL/), 'mL'),
      ufAchieved: withUnit(P(/UF ACHIEVED/, /TOTAL UF VOLUME/), 'mL'),
      naProfile: P(/NA PROFILE/, /SODIUM PROFILE/),
      ufProfile: P(/UF PROFILE/),
    },
    anticoagulation: {
      agent: P(/ANTICOAGULANT/, /ANTICOAGULATION AGENT/),
      bolus: withUnit(P(/BOLUS/), 'IU'),
      hourly: withUnit(P(/HOURLY/), 'IU/h'),
      flushing: P(/FLUSH/),
      anaesthesia: P(/AN(A)?ESTHE/),
    },
    machine: {
      machineNumber: P(/MACHINE NUMBER/),
      dialyser: P(/^DIALY(Z|S)ER$/, /DIALY(Z|S)ER (NEW|REUSE|STATUS)$/),
      reuseNumber: P(/REUSE NUMBER/),
      lotNumber: P(/LOT NUMBER/),
      sterilant: P(/STERILANT/),
      residualTest: P(/RESIDUAL/),
      dialysateFlowRate: withUnit(P(/DIALYSATE FLOW/), 'mL/min'),
      dialysateBath:
        P(/DIALYSATE BATH/, /DIALYSATE COMPOSITION/) ||
        [P(/POTASSIUM CONCENTRATION/) && `K ${P(/POTASSIUM CONCENTRATION/)}`, P(/DIALYSIS SOLUTION/)]
          .filter(Boolean)
          .join(', '),
      dialyserType: P(/DIALY(Z|S)ER TYPE/) || [P(/MEMBRANE TYPE/), P(/FLUX TYPE/)].filter(Boolean).join(', '),
      dialyserSize: P(/DIALY(Z|S)ER SIZE/),
      conductivity: withUnit(P(/CONDUCTIVITY/), 'mS/cm'),
      dialysateTemperature: withUnit(P(/DIALYSATE TEMP/), '°C'),
    },
    access: {
      side: P(/ACCESS SIDE/, /^SIDE$/),
      type: P(/TYPE OF DIALYSIS ACCESS/, /ACCESS TYPE/),
      thrillOrBruit: P(/THRILL/, /BRUIT/),
      needleGauge: P(/NEEDLE/),
      arterialInflow: P(/ARTERIAL INFLOW/),
      arterialDischarge: P(/ARTERIAL DISCHARGE/),
      venousOutflow: P(/VENOUS OUTFLOW/),
      venousDischarge: P(/VENOUS DISCHARGE/),
    },
    haemoglobin: latestHaemoglobin(summary?.labOrders),
    monitoring,
    complications: P(/COMPLICATION/),
    medications: meds,
    endorsements: P(/ENDORSEMENT/),
    patientEducation: P(/PATIENT EDUCATION/, /HEALTH EDUCATION/),
    notes: P(/POST DIALYSIS REMARKS/, /^REMARKS$/, /THERAPEUTIC PLAN NOTES/),
    // The form records who connected and who disconnected the patient; priming and cannulation are not recorded.
    signatures: [
      { step: 'Priming', name: P(/PRIMED BY/), at: '' },
      { step: 'Cannulation', name: P(/CANNULATED BY/), at: '' },
      { step: 'Initiation', name: P(/^CONNECTED BY/), at: '' },
      { step: 'Termination', name: P(/DISCONNECTED BY/), at: '' },
    ],
  };
}
