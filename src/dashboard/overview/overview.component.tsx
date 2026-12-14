import React from 'react';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { WarningAltFilled } from '@carbon/react/icons';

import styles from './overview.component.scss';
import Chart from '../charts/chart.component';
import AgregateStatCard from '../../shared/ui/aggregate-stat-card/aggregate-stat-card';
import SummaryPanel, { type SummaryItem } from '../../shared/ui/summary-panel/summary-panel.component';

interface OverviewProps {
  dashboardSummary?: Record<string, number> | null;
  emtCount?: number;
  isLoading?: boolean;
  /** Nothing could be loaded at all (a failed refresh with older numbers is not an error). */
  error?: boolean;
}

const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

/**
 * Main tile (OPD visits, with completed / not completed on the right) + key summaries panel,
 * then the trend charts in their own card — the same layout as the Registration overview.
 */
const Overview: React.FC<OverviewProps> = ({ dashboardSummary, emtCount, isLoading = false, error = false }) => {
  const n = (key: string) => Number(dashboardSummary?.[key] ?? 0);
  const total = n('total_opd_visits');
  const completed = n('completed_visits');
  const uncompleted = n('uncompleted_visits');
  const waiting = n('average_waiting_minutes');

  const summaries: SummaryItem[] = [
    { label: 'Avg. waiting time', value: `${waiting} min`, note: 'Today' },
    { label: 'Emergencies', value: n('emergencies'), note: 'Patients today' },
    {
      label: 'EMT referrals',
      value: emtCount ?? 0,
      note: 'Pending',
      attention: (emtCount ?? 0) > 0,
    },
    { label: 'Lab orders', value: n('labs'), note: 'Today' },
    { label: 'Pharmacy orders', value: n('pharmacy'), note: 'Today' },
    {
      label: 'Visits completed',
      value: `${pct(completed, total)}%`,
      note: `${completed} of ${total} visits`,
    },
  ];

  return (
    <div className={styles.tiles} aria-live="polite">
      <AgregateStatCard
        className={styles.mainTile}
        title="OPD visits"
        label="Today"
        loading={isLoading}
        totalCount={error ? '—' : total}
        stats={
          error
            ? []
            : [
                { title: 'Completed', count: completed },
                { title: 'Not yet completed', count: uncompleted },
              ]
        }
      />
      {error ? (
        <div className={styles.messageTile} role="alert">
          <WarningAltFilled size={20} className={styles.errorIcon} />
          <div>
            <p className={styles.messageTitle}>Couldn&apos;t load today&apos;s summary</p>
            <p className={styles.messageText}>Check the connection and use Refresh to try again.</p>
          </div>
        </div>
      ) : (
        <SummaryPanel items={summaries} loading={isLoading} />
      )}
    </div>
  );
};

/**
 * Daily / Weekly / Monthly charts, laid out like the Triage room tabs: no card, a white band
 * whose contained tabs touch the page's left edge (full bleed).
 */
export const DashboardTrends: React.FC = () => (
  <div className={`${styles.tabbedSection} ${styles.fullBleed}`}>
    <Tabs>
      <TabList contained aria-label="Trend period">
        <Tab>Daily</Tab>
        <Tab>Weekly</Tab>
        <Tab>Monthly</Tab>
      </TabList>
      <TabPanels>
        <TabPanel>
          <Chart dashboardId="1bdad7e2-e9a7-4cb5-886c-185f63b2eae0" />
        </TabPanel>
        <TabPanel>
          <Chart dashboardId="0c59e7cd-2eba-4426-9d52-1db0866e0377" />
        </TabPanel>
        <TabPanel>
          <Chart dashboardId="fe8606e8-2160-4914-860a-f5abc386d9c1" />
        </TabPanel>
      </TabPanels>
    </Tabs>
  </div>
);

export default Overview;
