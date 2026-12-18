import { ServiceQueuesPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './renal-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import RenalTriage from './queues/triage/renal-triage';
import RenalConsultation from './queues/consultation/dialysis-consultation';

/** Same layout as MCH: header, then Triage · Consultation service tabs with a Triage-style queue in each. */
const RenalQueues: React.FC = () => {
  return (
    <div className={styles.renalLayout}>
      <FacilityAndWorkerSlot title="Renal" illustration={<ServiceQueuesPictogram />} />
      <ServiceTabs
        ariaLabel="Renal services"
        tabs={[
          { label: 'Triage', render: () => <RenalTriage /> },
          { label: 'Consultation', render: () => <RenalConsultation /> },
        ]}
      />
    </div>
  );
};
export default RenalQueues;
