import { GynaecologyPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './mch-queues.component.scss';
import MchTriage from './queues/triage/mch-triage';
import MchConsultation from './queues/consultation/mch-consultation';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';

interface MchQueuesProps {}
const MchQueues: React.FC<MchQueuesProps> = () => {
  return (
    <div className={styles.mnchLayout}>
      <FacilityAndWorkerSlot title="MNCH" illustration={<GynaecologyPictogram />} />
      <ServiceTabs
        ariaLabel="MCH services"
        tabs={[
          { label: 'Triage', render: () => <MchTriage /> },
          { label: 'Consultation', render: () => <MchConsultation /> },
        ]}
      />
    </div>
  );
};
export default MchQueues;
