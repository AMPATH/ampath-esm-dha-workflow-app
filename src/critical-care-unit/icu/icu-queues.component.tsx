import { EmergencyDepartmentPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './icu-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ICUConsultation from './queues/consultation/icu-consultation';

/** Same layout as the Triage page: header, then the queue (one service, so no service tabs). */
interface ICUQueuesProps {}
const ICUQueues: React.FC<ICUQueuesProps> = () => {
  return (
    <div className={styles.icuLayout}>
      <FacilityAndWorkerSlot title="ICU" illustration={<EmergencyDepartmentPictogram />} />
      <ICUConsultation />
    </div>
  );
};
export default ICUQueues;
