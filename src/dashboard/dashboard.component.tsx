import React, { useCallback, useEffect, useState } from 'react';
import { Analytics } from '@carbon/react/icons';
import { FacilityPictogram, useSession } from '@openmrs/esm-framework';

import styles from './dashboard.component.scss';
import Overview, { DashboardTrends } from './overview/overview.component';
import { getDashBoardSummary } from '../resources/dashboard.resource';
import PageHeader from '../shared/ui/page-header/page-header.component';
import OverviewCard from '../shared/ui/overview-card/overview-card.component';
import LiveStatus, { useAutoRefresh } from '../shared/ui/live-status/live-status.component';
import { usePendingReferrals } from '../emt/emt.resource';

/**
 * Same structure as Registration and Triage:
 *   page header (pictogram · Clinic / Dashboard · facility · health worker)
 *   "Today at your facility" card — main tile + key summaries, live status + Refresh
 *   "Trends" card — Daily / Weekly / Monthly charts
 */
const Dashboard: React.FC = () => {
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid;
  const { count: emtCount } = usePendingReferrals(1, 0);

  const [dashboardSummary, setDashboardSummary] = useState<Record<string, number> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadSummary = useCallback(async () => {
    if (!locationUuid) return;
    setRefreshing(true);
    try {
      const res = await getDashBoardSummary(locationUuid);
      setDashboardSummary(res?.[0] ?? null);
      setLastUpdated(new Date());
      setRefreshFailed(false);
    } catch {
      // Keep the last good numbers on screen; the status line shows the failure.
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
      setIsLoading(false);
    }
  }, [locationUuid]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const autoRefresh = useAutoRefresh(() => void loadSummary(), lastUpdated, true, refreshFailed);

  return (
    <div className={styles.container}>
      <PageHeader title="Dashboard" illustration={<FacilityPictogram />} />

      <OverviewCard
        title="Today at your facility"
        icon={<Analytics size={20} />}
        actions={
          <LiveStatus
            lastUpdated={lastUpdated}
            failed={refreshFailed}
            refreshing={refreshing}
            onRefresh={() => void loadSummary()}
            refreshLabel="Refresh dashboard"
            autoRefresh={autoRefresh}
          />
        }
      >
        <Overview
          dashboardSummary={dashboardSummary}
          emtCount={emtCount}
          isLoading={isLoading}
          error={refreshFailed && !dashboardSummary}
        />
      </OverviewCard>

      <DashboardTrends />
    </div>
  );
};

export default Dashboard;
