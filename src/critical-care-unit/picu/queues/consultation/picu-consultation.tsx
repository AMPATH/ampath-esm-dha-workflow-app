import React from 'react';
import ServiceQueueComponent from '../../../../service-queues/service-queue/service-queue.component';
import { QUEUE_SERVICE_UUIDS } from '../../../../shared/constants/concepts';

const PICUConsultation: React.FC = () => {
  return (
    <>
      <div>
        <ServiceQueueComponent
          serviceTypeUuid={QUEUE_SERVICE_UUIDS.PICU_CONSULTATION_SERVICE_UUID}
          title="PICU Consultation"
          showTitle={false}
          fullBleed
        />
      </div>
    </>
  );
};
export default PICUConsultation;
