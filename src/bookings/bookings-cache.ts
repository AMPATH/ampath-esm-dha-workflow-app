import {
  type BookingFilter,
  type DailyBookingsResult,
  type DailyBookingType,
  type MonthlyScheduleResponse,
} from './types';

/**
 * What's been generated on the Bookings page. It lives in the page component, so it survives
 * switching Daily ↔ Monthly and moving between dates, and is dropped when the user navigates away.
 * Refresh always fetches again and replaces the stored copy.
 */
export interface BookingsCache {
  daily: {
    /** Last filters and list tab shown in Daily, to restore them when coming back. */
    view?: { filters: BookingFilter; selected: number };
    lists: Map<string, { rows: DailyBookingsResult[]; fetchedAt: Date }>;
  };
  monthly: {
    view?: { month: Date; shown: { month: Date; department: string } | null };
    months: Map<string, { data: MonthlyScheduleResponse; fetchedAt: Date }>;
  };
}

export const createBookingsCache = (): BookingsCache => ({
  daily: { lists: new Map() },
  monthly: { months: new Map() },
});

export const dailyKey = (f: BookingFilter, type: DailyBookingType) =>
  [f.startDate, f.department, f.locationUuids, type].join('|');

export const monthlyKey = (month: Date, department: string, locationUuid: string) =>
  [month.getFullYear(), month.getMonth() + 1, department, locationUuid].join('|');
