import React from 'react';
import { PaymentsDeskPictogram } from '@openmrs/esm-framework';
import PageHeader from '../../shared/ui/page-header/page-header.component';
import ClaimsReportDashboard from './claims/claims-report-dashboard';
import styles from './billing-and-claims-reports-dashboard.scss';

/** Reports: claim statistics for a date range on top, the report's tabs below (as on Accounting). */
const BillingClaimsReportsDashboard: React.FC = () => (
  <div className={styles.billClaimLayout}>
    <PageHeader title="Reports" illustration={<PaymentsDeskPictogram />} />
    <ClaimsReportDashboard />
  </div>
);

export default BillingClaimsReportsDashboard;
