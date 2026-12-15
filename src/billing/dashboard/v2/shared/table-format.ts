import { type TagColor } from 'src/types/types';

/** SUBMISSION_READY → "Submission ready"; blank → "—" */
export const humanize = (value?: string | null) => {
  const text = (value ?? '').replace(/_/g, ' ').trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : '—';
};

/** "1234.5" → "KES 1,234.50" */
export const formatKes = (value?: string | number | null) => {
  const amount = Number(value);
  return value !== null && value !== undefined && value !== '' && Number.isFinite(amount)
    ? `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '—';
};

/** Payer (SHA) status tag colour */
export const payerTagType = (status: string): TagColor => {
  const s = status.toUpperCase();
  if (/APPROVED|PAID|SETTLED/.test(s)) return 'green';
  if (/REJECT|DECLIN|FAIL/.test(s)) return 'red';
  if (/CLARIF|QUER/.test(s)) return 'blue';
  return 'gray';
};

/** Provider (facility) claim status tag colour, as in the SHA claims tab */
export const providerTagType = (status: string): TagColor => {
  const s = status.toUpperCase();
  if (s === 'SUBMITTED') return 'green';
  if (s === 'FAILED_TO_SUBMIT') return 'blue';
  if (s === 'TIME_BARRED') return 'red';
  return 'gray';
};
