/**
 * Lab panels (CBC and the like) as parameter/value rows, so the summary can lay them out as a
 * table instead of one long "NAME: value; NAME: value" line.
 */
export interface LabComponent {
  name: string;
  value: string;
}

/** Short clinical names for full blood count parameters, keyed by the concept display in upper case. */
const KNOWN: Array<[string, string]> = [
  ['SERUM WHITE BLOOD CELLS COUNT', 'WBC'],
  ['WHITE BLOOD CELLS', 'WBC'],
  ['NEUTROPHILS PERCENTAGE, AUTOMATED', 'Neutrophils %'],
  ['LYMPHOCYTES PERCENTAGE, AUTOMATED', 'Lymphocytes %'],
  ['MONOCYTES PERCENTAGE, AUTOMATED', 'Monocytes %'],
  ['EOSINOPHILS', 'Eosinophils %'],
  ['BASOPHILS PERCENTAGE, AUTOMATED', 'Basophils %'],
  ['GRANULOCYTE PERCENT', 'Granulocytes %'],
  ['ABSOLUTE NEUTROPHIL COUNT, AUTOMATED', 'Neutrophils #'],
  ['ABSOLUTE LYMPHOCYTE COUNT, AUTOMATED', 'Lymphocytes #'],
  ['ABSOLUTE MONOCYTE COUNT, AUTOMATED', 'Monocytes #'],
  ['ABSOLUTE EOSINOPHIL COUNT, AUTOMATED', 'Eosinophils #'],
  ['ABSOLUTE BASOPHIL COUNT, AUTOMATED', 'Basophils #'],
  ['GRANULOCYTE COUNT', 'Granulocytes #'],
  ['RED BLOOD CELLS COUNT', 'RBC'],
  ['HEMOGLOBIN', 'Hb'],
  ['HEMATOCRIT', 'HCT'],
  ['MEAN CORPUSCULAR VOLUME', 'MCV'],
  ['MEAN CORPUSCULAR HEMOGLOBIN', 'MCH'],
  ['MEAN CELL HEMOGLOBIN CONCENTRATION', 'MCHC'],
  ['RED CELL DISTRIBUTION WIDTH', 'RDW'],
  ['RETICULOCYTES PERCENTAGE, MICROSCOPIC EXAM', 'Reticulocytes %'],
  ['PLATELETS', 'Platelets'],
  ['MEAN PLATELET VOLUME', 'MPV'],
  ['PLATELET DISTRIBUTION WIDTH', 'PDW'],
  ['PLATELETCRIT', 'PCT'],
];
const LABEL = new Map(KNOWN.map(([display, label]) => [display, label]));
/** Clinical reading order: white cells, differential, absolute counts, red cells, platelets. */
const ORDER = new Map(KNOWN.map(([display], i) => [display, i]));

const key = (display: string) => display.trim().toUpperCase().replace(/\s+/g, ' ');

/** "SERUM CREATININE, AUTOMATED" → "Serum creatinine" for parameters without a short name. */
function tidy(display: string): string {
  const text = display.replace(/,\s*AUTOMATED$/i, '').trim();
  return text === text.toUpperCase() ? text.charAt(0) + text.slice(1).toLowerCase() : text;
}

export function labLabel(display: string): string {
  return LABEL.get(key(display)) ?? tidy(display);
}

/** Known parameters in clinical order first, the rest after them as recorded. */
export function orderLabComponents(components: Array<{ display: string; value: string }>): Array<LabComponent> {
  return components
    .map((c, i) => ({ ...c, rank: ORDER.get(key(c.display)) ?? KNOWN.length + i }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ display, value }) => ({ name: labLabel(display), value }));
}
