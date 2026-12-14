import { ObstetricsPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './maternity-queues.component.scss';
import MaternityTriage from './queues/triage/maternity-triage';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';

interface MaternityQueuesProps {}
const MaternityQueues: React.FC<MaternityQueuesProps> = () => {
  return (
    <div className={styles.mnchLayout}>
      <FacilityAndWorkerSlot title="Maternity" illustration={<ObstetricsPictogram />} />
      <ServiceTabs ariaLabel="Maternity services" tabs={[{ label: 'Triage', render: () => <MaternityTriage /> }]} />
    </div>
  );
};
export default MaternityQueues;
