import React from 'react';
import ServiceQueueComponent from '../../../../service-queues/service-queue/service-queue.component';
import { QUEUE_SERVICE_UUIDS } from '../../../../shared/constants/concepts';


interface IcuTriageProps {}
const IcuTriage: React.FC<IcuTriageProps> = () => {
  return (
    <>
      <div>
        <ServiceQueueComponent
          serviceTypeUuid={QUEUE_SERVICE_UUIDS.ICU_BURNS_UNIT_TRIAGE_SERVICE_UUID}
          title="ICU Triage"
          showTitle={false}
          fullBleed
        />
      </div>
    </>
  );
};
export default IcuTriage;
