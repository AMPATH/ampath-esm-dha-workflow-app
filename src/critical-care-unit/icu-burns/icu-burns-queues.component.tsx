import { EmergencyDepartmentPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './icu-burns-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ICUBurnsConsultation from './queues/consultation/icu-burns-consultation';

/** Same layout as the Triage page: header, then the queue (one service, so no service tabs). */
const ICUBurnsQueues: React.FC = () => {
  return (
    <div className={styles.icuLayout}>
      <FacilityAndWorkerSlot title="ICU Burns" illustration={<EmergencyDepartmentPictogram />} />
      <ICUBurnsConsultation />
    </div>
  );
};
export default ICUBurnsQueues;
