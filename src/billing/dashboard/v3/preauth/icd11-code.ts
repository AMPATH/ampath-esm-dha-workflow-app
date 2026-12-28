/**
 * ICD-11 codes found inside diagnosis names, for diagnoses whose concept has no ICD-11 mapping
 * but carries the code in its name: "NC12.1 - fracture of scapula", "Fracture of scapula (NC12.1)",
 * "ICD-11: 6A70", "[ME84.2Z] Low back pain", "NC72.2&XK9K …".
 *
 * An ICD-11 stem code is 4 characters (chapter 1-9 / A-X, a letter, a digit, a letter or digit),
 * optionally followed by "." and 1-2 more, and by "&" or "/" cluster parts. Letters I and O are
 * never used, which keeps ICD-10 codes such as "S42.1" (letter, digit, digit) from matching.
 */
const CHAR = '[0-9A-HJ-NP-Z]';
const STEM = `[1-9A-HJ-NP-X][A-HJ-NP-Z][0-9]${CHAR}(?:\\.${CHAR}{1,2})?`;
const CODE = new RegExp(`(?<![0-9A-Z.])(${STEM}(?:[&/]${STEM})*)(?![0-9A-Z])`, 'i');

/** The ICD-11 code in a diagnosis name, upper-cased, or '' when there is none. */
export function extractIcd11Code(text: string | null | undefined): string {
  if (!text) return '';
  const match = CODE.exec(text);
  return match ? match[1].toUpperCase() : '';
}

/** The first non-empty code: a mapped code first, then one read from each name in turn. */
export function icd11CodeFrom(mapped: string | null | undefined, ...names: Array<string | null | undefined>): string {
  const code = (mapped ?? '').trim();
  if (code) return code;
  for (const name of names) {
    const found = extractIcd11Code(name);
    if (found) return found;
  }
  return '';
}

/** A diagnosis name without a leading or trailing code, so it is not shown twice beside the code. */
export function stripIcd11Code(name: string, code: string): string {
  if (!code) return name.trim();
  const esc = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return name
    .replace(new RegExp(`^\\s*[\\[(]?${esc}[\\])]?\\s*[-–:·]?\\s*`, 'i'), '')
    .replace(new RegExp(`\\s*[-–:·]?\\s*[\\[(]?${esc}[\\])]?\\s*$`, 'i'), '')
    .trim();
}
