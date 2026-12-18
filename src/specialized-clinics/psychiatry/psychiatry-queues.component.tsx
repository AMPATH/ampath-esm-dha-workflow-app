import { ServiceQueuesPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './psychiatry-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import PsychiatryTriage from './queues/triage/psychiatry-triage';
import PsychiatryConsultation from './queues/consultation/psychiatry-consultation';

/** Same layout as MCH: header, then Triage · Consultation service tabs with a Triage-style queue in each. */
const PsychiatryQueues: React.FC = () => {
  return (
    <div className={styles.psychiatryLayout}>
      <FacilityAndWorkerSlot title="Psychiatry" illustration={<ServiceQueuesPictogram />} />
      <ServiceTabs
        ariaLabel="Psychiatry services"
        tabs={[
          { label: 'Triage', render: () => <PsychiatryTriage /> },
          { label: 'Consultation', render: () => <PsychiatryConsultation /> },
        ]}
      />
    </div>
  );
};
export default PsychiatryQueues;
