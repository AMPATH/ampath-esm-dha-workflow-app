import dayjs from 'dayjs';

export type DischargeRangePreset = 'today' | 'days' | '30days' | 'custom';

/** Whole days, both inclusive, as YYYY-MM-DD. */
export interface DischargeRange {
  preset: DischargeRangePreset;
  from: string;
  to: string;
}

const DAY = 'YYYY-MM-DD';

/** The last `days` days, today included. */
export function lastDays(days: number, preset: DischargeRangePreset, today = dayjs()): DischargeRange {
  const span = Math.max(1, Math.floor(days || 1));
  return {
    preset,
    from: today.subtract(span - 1, 'day').format(DAY),
    to: today.format(DAY),
  };
}

/** The range the Discharged tab opens with: the configured number of days. */
export function defaultDischargeRange(defaultDays: number, today = dayjs()): DischargeRange {
  return lastDays(defaultDays, defaultDays === 1 ? 'today' : 'days', today);
}

export function customRange(from: Date, to: Date): DischargeRange {
  const [start, end] = dayjs(from).isAfter(dayjs(to)) ? [to, from] : [from, to];
  return { preset: 'custom', from: dayjs(start).format(DAY), to: dayjs(end).format(DAY) };
}

export function describeRange(range: DischargeRange): string {
  const fmt = (d: string) => dayjs(d).format('DD MMM YYYY');
  return range.from === range.to ? fmt(range.from) : `${fmt(range.from)} – ${fmt(range.to)}`;
}
