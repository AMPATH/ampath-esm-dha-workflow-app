import dayjs from 'dayjs';
import { customRange, defaultDischargeRange, describeRange, lastDays } from './discharge-range';

const today = dayjs('2026-12-17T10:00:00');

describe('discharge ranges', () => {
  it('counts today as the first of the last N days', () => {
    expect(lastDays(7, 'days', today)).toEqual({ preset: 'days', from: '2026-12-11', to: '2026-12-17' });
    expect(lastDays(1, 'today', today)).toEqual({ preset: 'today', from: '2026-12-17', to: '2026-12-17' });
  });

  it('opens on the configured number of days, falling back to at least one day', () => {
    expect(defaultDischargeRange(7, today).from).toBe('2026-12-11');
    expect(defaultDischargeRange(1, today).preset).toBe('today');
    expect(defaultDischargeRange(0, today).from).toBe('2026-12-17');
  });

  it('orders a custom range picked backwards', () => {
    expect(customRange(new Date(2026, 11, 10), new Date(2026, 10, 1))).toEqual({
      preset: 'custom',
      from: '2026-11-01',
      to: '2026-12-10',
    });
  });

  it('describes a single day without a dash', () => {
    expect(describeRange({ preset: 'today', from: '2026-12-17', to: '2026-12-17' })).toBe('17 Dec 2026');
    expect(describeRange({ preset: 'days', from: '2026-12-11', to: '2026-12-17' })).toBe('11 Dec 2026 – 17 Dec 2026');
  });
});
