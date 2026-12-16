import React, { useEffect, useState } from 'react';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { useSession } from '@openmrs/esm-framework';
import styles from './clearance.component.scss';

import { getClearanceCounts } from '../../../../shared/services/consultation-clearance.resource';
import { usePendingClearanceVisits } from '../active-visits/active-visits.resource';
import CashPatients from './cash.component';

const Clearance: React.FC<{
  onChange?: () => void;
  pendingTab?: React.ReactNode;
  initialTab?: string;
  navNonce?: number;
  date?: string;
}> = ({ onChange, pendingTab, initialTab, navNonce, date }) => {
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid ?? '';
  const [reloadKey] = useState(0);
  const [, setCounts] = useState<{ awaiting: number }>({ awaiting: 0 });
  const [, setLoadingCounts] = useState(true);
  const [tabIndex, setTabIndex] = useState(0);
  const [cashPatientsCount, setCashPatientsCount] = useState(0);
  const [loadingCashPatientsCount, setLoadingCashPatientsCount] = useState(true);
  // SHA visits awaiting clearance — drives the Pending clearance tab count.
  const { count: pendingCount, isLoading: pendingLoading } = usePendingClearanceVisits(date);

  // Order of the sub-tabs (the "pending" tab only exists when pendingTab is passed).
  const tabKeys = [...(pendingTab ? ['pending'] : []), 'awaiting'];

  useEffect(() => {
    let active = true;
    setLoadingCounts(true);
    getClearanceCounts(locationUuid, date)
      .then((c) => active && setCounts(c))
      .finally(() => active && setLoadingCounts(false));
    return () => {
      active = false;
    };
  }, [locationUuid, reloadKey, date]);

  // A count pill that shows a small skeleton while loading, then the count
  // (defaulting to 0 when there are none).
  const countPill = (loading: boolean, value: number) => {
    if (loading) {
      return <span className={styles.pillSkeleton} aria-label="Loading count" />;
    }
    return <span className={styles.pill}>{value ?? 0}</span>;
  };

  // Jump to the sub-tab requested from the dashboard summary tiles.
  useEffect(() => {
    const i = tabKeys.indexOf(initialTab ?? '');
    if (i >= 0) {
      setTabIndex(i);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navNonce]);

  return (
    <div className={styles.clearance}>
      {/* No heading: the tabs name what this is, and the paragraph that explained it is
          on the tab that starts the work. */}
      <Tabs selectedIndex={tabIndex} onChange={({ selectedIndex }) => setTabIndex(selectedIndex)}>
        <TabList contained aria-label="Clearance" className={styles.subTabs}>
          {/* The explanation lives on the dashboard's own "Pending clearance" tab, which
              is the one you arrive through — see PENDING_HINT there. */}
          {pendingTab ? <Tab>Start SHA Visit{countPill(pendingLoading, pendingCount)}</Tab> : null}
          <Tab>Cash &amp; Mobile-Money Payments{countPill(loadingCashPatientsCount, cashPatientsCount)}</Tab>
        </TabList>
        <TabPanels>
          {pendingTab ? <TabPanel>{pendingTab}</TabPanel> : null}
          <TabPanel>
            <CashPatients
              billingDate={date}
              onCountChange={setCashPatientsCount}
              onLoadingChange={setLoadingCashPatientsCount}
            />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default Clearance;
