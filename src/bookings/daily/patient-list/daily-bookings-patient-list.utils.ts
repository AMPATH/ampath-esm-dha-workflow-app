/** Display helpers for the bookings list: the report sends raw ETL values, these make them readable. */

const EMPTY = new Set(['', 'n/a', 'na', 'null', 'undefined', 'none recorded']);

/** Trimmed text, or '' for blanks and placeholders like "N/A" / "NULL". */
export const clean = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  const s = String(value).trim();
  return EMPTY.has(s.toLowerCase()) ? '' : s;
};

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * dd/mm/yyyy, like the rest of the app.
 * "2027-02-24" is a calendar date (read as-is); "2026-12-14T21:00:00.000Z" is midnight in Kenya sent
 * as UTC, so it's read in local time (15/12/2026), not cut at the "T" (which gives the day before).
 */
export const formatDate = (value: unknown): string => {
  const s = clean(value);
  if (!s) return '';
  const plain = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (plain) return `${plain[3]}/${plain[2]}/${plain[1]}`;
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/** "2026-12-01 OPD Visit" → { label: "OPD Visit", date: "01/12/2026" }. */
export const splitDated = (value: unknown): { label: string; date: string } => {
  const s = clean(value);
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:T\S*)?\s+(.+)$/);
  return m ? { label: tidyCase(m[2]), date: formatDate(m[1]) } : { label: tidyCase(s), date: '' };
};

/** Abbreviations that stay in capitals when the rest of the text is tidied. */
const KEEP_UPPER = new Set([
  'HIV',
  'TB',
  'DSD',
  'OPD',
  'PMTCT',
  'CDM',
  'ART',
  'ARV',
  'VL',
  'MCH',
  'ANC',
  'PNC',
  'DTG',
  'CCC',
  'OVC',
  'HEI',
  'LDL',
  'PREP',
  'PEP',
  'NCD',
  'MOH',
  'SHA',
  'CD4',
  'II',
  'III',
  'IV',
]);

/** "STANDARD HIV TREATMENT" / "standard hiv treatment" → "Standard HIV Treatment". */
export const tidyCase = (value: unknown): string =>
  clean(value)
    .toLowerCase()
    .replace(/[a-z0-9']+/g, (word) => {
      const upper = word.toUpperCase();
      if (KEEP_UPPER.has(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1);
    });

export const formatSex = (value: unknown): string => {
  const s = clean(value).toUpperCase();
  return s === 'F' ? 'Female' : s === 'M' ? 'Male' : clean(value);
};

export const splitList = (value: unknown): string[] =>
  clean(value)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
