import { openmrsFetch } from '@openmrs/esm-framework';
import { getEtlBaseUrl } from '../../shared/utils/get-base-url';
import { type MonthlyScheduleResponse } from '../types';

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Per-day counts for a month: the same ETL call the old POC's monthly schedule made
 * (GET get-monthly-schedule; results[].date + count.scheduled / attended / has_not_returned).
 */
export async function getMonthlySchedule(
  month: Date,
  department: string,
  locationUuids: string,
): Promise<MonthlyScheduleResponse> {
  const etlBaseUrl = await getEtlBaseUrl();
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const params = new URLSearchParams({
    startDate: ymd(first),
    endDate: ymd(last),
    locationUuids,
    department,
    limit: '10000',
    groupBy: 'groupByPerson,groupByAttendedDate,groupByRtcDate',
  });
  const resp = await openmrsFetch(`${etlBaseUrl}/get-monthly-schedule?${params.toString()}`);
  const data = await resp.json();
  return { results: data?.results ?? [], totals: data?.totals };
}

export { ymd };
