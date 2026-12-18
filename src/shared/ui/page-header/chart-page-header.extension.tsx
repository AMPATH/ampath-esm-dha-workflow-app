import React from 'react';
import PageHeader from './page-header.component';
import styles from './chart-page-header.scss';

/**
 * The patient chart's top strip (patient-header-slot), in the same form as the refined pages'
 * header: facility, license status, and the health worker with "View profile". The HIE module's
 * plain banner in this slot is hidden while this renders (chart-page-header.scss).
 */
const ChartPageHeader: React.FC = () => (
  <div className={styles.chartHeader} data-ampath-chart-header>
    <PageHeader className={styles.inChart} />
  </div>
);

export default ChartPageHeader;
