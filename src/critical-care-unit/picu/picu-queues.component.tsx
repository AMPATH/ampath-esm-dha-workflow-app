import { EmergencyDepartmentPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './picu-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import PICUConsultation from './queues/consultation/picu-consultation';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import PicuTriage from './queues/triage/picu-triage';

/** Same layout as the Triage page: header, then the queue (one service, so no service tabs). */
const PICUQueues: React.FC = () => {
  return (
    <div className={styles.picuLayout}>
      <FacilityAndWorkerSlot title="PICU" illustration={<EmergencyDepartmentPictogram />} />
      
       <ServiceTabs
        ariaLabel="PICU services"
        tabs={[
          { label: 'Triage', render: () => <PicuTriage /> },
          { label: 'Consultation', render: () => <PICUConsultation /> },
        ]}
      />
    </div>
  );
};
export default PICUQueues;
