import { EmergencyDepartmentPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './nicu-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import NICUConsultation from './queues/consultation/nicu-consultation';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import NicuTriage from './queues/triage/nicu-triage';

/** Same layout as the Triage page: header, then the queue (one service, so no service tabs). */
const NICUQueues: React.FC = () => {
  return (
    <div className={styles.nicuLayout}>
      <FacilityAndWorkerSlot title="NICU/NBU" illustration={<EmergencyDepartmentPictogram />} />
      
      <ServiceTabs
        ariaLabel="NICU services"
        tabs={[
          { label: 'Triage', render: () => <NicuTriage /> },
          { label: 'Consultation', render: () => <NICUConsultation /> },
        ]}
      />
    </div>
  );
};
export default NICUQueues;
