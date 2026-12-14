import { EmergencyDepartmentPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './nicu-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import NICUConsultation from './queues/consultation/nicu-consultation';

/** Same layout as the Triage page: header, then the queue (one service, so no service tabs). */
const NICUQueues: React.FC = () => {
  return (
    <div className={styles.nicuLayout}>
      <FacilityAndWorkerSlot title="NICU/NBU" illustration={<EmergencyDepartmentPictogram />} />
      <NICUConsultation />
    </div>
  );
};
export default NICUQueues;
