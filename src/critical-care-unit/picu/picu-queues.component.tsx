import { EmergencyDepartmentPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './picu-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import PICUConsultation from './queues/consultation/picu-consultation';

/** Same layout as the Triage page: header, then the queue (one service, so no service tabs). */
const PICUQueues: React.FC = () => {
  return (
    <div className={styles.picuLayout}>
      <FacilityAndWorkerSlot title="PICU" illustration={<EmergencyDepartmentPictogram />} />
      <PICUConsultation />
    </div>
  );
};
export default PICUQueues;
