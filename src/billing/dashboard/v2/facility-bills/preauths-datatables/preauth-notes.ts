/**
 * The payer's reasons as short readable sentences. SHA sends them joined by ";" and newlines,
 * often the same reason twice (once plain, once behind a code such as "SYS:001 - ").
 */
export function preauthReasons(value: unknown): string[] {
  const seen = new Set<string>();
  const reasons: string[] = [];
  String(value ?? '')
    .split(/\r?\n|;/)
    .map((part) =>
      part
        .replace(/^\s*[A-Z]{2,}[:-]?\d+\s*[-:]\s*/, '') // "SYS:001 - " and similar codes
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,])/g, '$1')
        .trim(),
    )
    .filter(Boolean)
    .forEach((reason) => {
      const sentence = /[.!?]$/.test(reason) ? reason : `${reason}.`;
      const key = sentence.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        reasons.push(sentence.charAt(0).toUpperCase() + sentence.slice(1));
      }
    });
  return reasons;
}
