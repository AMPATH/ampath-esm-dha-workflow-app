import { EmergencyDepartmentPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './icu-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ICUConsultation from './queues/consultation/icu-consultation';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import IcuTriage from './queues/triage/icu-triage';

/** Same layout as the Triage page: header, then the queue (one service, so no service tabs). */
interface ICUQueuesProps {}
const ICUQueues: React.FC<ICUQueuesProps> = () => {
  return (
    <div className={styles.icuLayout}>
      <FacilityAndWorkerSlot title="ICU" illustration={<EmergencyDepartmentPictogram />} />
       <ServiceTabs
            ariaLabel="NICU services"
            tabs={[
              { label: 'Triage', render: () => <IcuTriage /> },
              { label: 'Consultation', render: () => <ICUConsultation /> },
            ]}
          />
    </div>
  );
};
export default ICUQueues;
