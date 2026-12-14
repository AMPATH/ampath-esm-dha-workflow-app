import React, { useMemo } from 'react';
import styles from './stat-details.component.scss';
import { type QueueEntryResult } from '../../../../registry/types';
import StatCard from '../../../../shared/ui/stat-card/stat-card.component';
import { type ServiceQueueDailyReport } from '../../../../shared/types';
import AgregateStatCard from '../../../../shared/ui/aggregate-stat-card/aggregate-stat-card';

interface StatDetailsProps {
  queueEntries: QueueEntryResult[];
  report: ServiceQueueDailyReport[];
  onStatDetailsRequest: () => void;
  /** First load: skeleton numbers instead of zeros. */
  loading?: boolean;
}

const StatDetails: React.FC<StatDetailsProps> = ({ queueEntries, report, onStatDetailsRequest, loading = false }) => {
  const patientsInWaiting = useMemo(() => getCategoryTotal(['WAITING']), [queueEntries]);
  const patientsAttendedTo = useMemo(() => getCategoryTotal(['IN SERVICE', 'COMPLETED']), [queueEntries]);
  const patientsCheckedIn = useMemo(() => getTotalCheckedIn(), [report]);
  const aggregateStats = useMemo(() => getAggregateStats(), [report]);
  if (!queueEntries) {
    return 'No queue entry records';
  }
  function getCategoryTotal(categories: string[]) {
    let total = 0;
    queueEntries.forEach((q) => {
      if (categories.includes(q.status)) {
        total += 1;
      }
    });
    return total;
  }
  function getTotalCheckedIn() {
    let total = 0;
    report.forEach((r) => {
      total += r.patients;
    });
    return total;
  }
  function getAggregateStats() {
    return report.map((r) => {
      return {
        title: r.queue_room_name,
        count: r.patients,
      };
    });
  }

  return (
    <div className={styles.statsSection}>
      <div className={styles.aggregate}>
        <AgregateStatCard
          title="Total checked in"
          label="Today"
          totalCount={patientsCheckedIn ?? 0}
          stats={aggregateStats}
          onStatDetailsRequest={onStatDetailsRequest}
          loading={loading}
        />
      </div>
      <StatCard title="Patients in waiting" label="Now" count={patientsInWaiting ?? 0} loading={loading} />
      <StatCard title="Patients attended to" label="Today" count={patientsAttendedTo ?? 0} loading={loading} />
    </div>
  );
};

export default StatDetails;
