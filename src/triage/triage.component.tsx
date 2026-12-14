import { TriagePictogram } from '@openmrs/esm-framework';
import React from 'react';
import ServiceQueueComponent from '../service-queues/service-queue/service-queue.component';
import { QUEUE_SERVICE_UUIDS } from '../shared/constants/concepts';
import FacilityAndWorkerSlot from '../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import styles from './triage.component.scss';

interface TriageProps {}
const Triage: React.FC<TriageProps> = () => {
  return (
    <div className={styles.triageLayout}>
      <FacilityAndWorkerSlot title="Triage" illustration={<TriagePictogram />} />
      <ServiceQueueComponent
        serviceTypeUuid={QUEUE_SERVICE_UUIDS.TRIAGE_SERVICE_UUID}
        title="Triage"
        showTitle={false}
        fullBleed
      />
    </div>
  );
};
export default Triage;
