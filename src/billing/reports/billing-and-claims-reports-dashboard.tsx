import React from 'react';
import styles from './billing-and-claims-reports-dashboard.scss';
import { PaymentsDeskPictogram } from '@openmrs/esm-framework';
import PageHeader from '../../shared/ui/page-header/page-header.component';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import ClaimsReportDashboard from './claims/claims-report-dashboard';
const BillingClaimsReportsDashboard: React.FC = () => {
  return (
    <>
      <div className={styles.billClaimLayout}>
        <PageHeader title="Reports" illustration={<PaymentsDeskPictogram />} />
        <div className={styles.bcBody}>
          <Tabs>
            <TabList contained aria-label="Reports" scrollDebounceWait={200}>
              <Tab>Claims</Tab>
            </TabList>
            <TabPanels>
              <TabPanel>
                <ClaimsReportDashboard />
              </TabPanel>
            </TabPanels>
          </Tabs>
        </div>
      </div>
    </>
  );
};
export default BillingClaimsReportsDashboard;
