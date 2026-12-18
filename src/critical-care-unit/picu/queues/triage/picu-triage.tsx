import React from 'react';
import ServiceQueueComponent from '../../../../service-queues/service-queue/service-queue.component';
import { QUEUE_SERVICE_UUIDS } from '../../../../shared/constants/concepts';


interface PicuTriageProps {}
const PicuTriage: React.FC<PicuTriageProps> = () => {
  return (
    <>
      <div>
        <ServiceQueueComponent
          serviceTypeUuid={QUEUE_SERVICE_UUIDS.PICU_TRIAGE_SERVICE_UUID}
          title="Picu Triage"
          showTitle={false}
          fullBleed
        />
      </div>
    </>
  );
};
export default PicuTriage;
