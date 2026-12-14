import { EmergencyDepartmentPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './hdu-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import HDUConsultation from './queues/consultation/hdu-consultation';

/** Same layout as the Triage page: header, then the queue (one service, so no service tabs). */
const HDUQueues: React.FC = () => {
  return (
    <div className={styles.hduLayout}>
      <FacilityAndWorkerSlot title="HDU" illustration={<EmergencyDepartmentPictogram />} />
      <HDUConsultation />
    </div>
  );
};
export default HDUQueues;
