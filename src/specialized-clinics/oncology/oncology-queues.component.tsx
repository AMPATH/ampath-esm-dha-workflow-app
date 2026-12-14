import { ServiceQueuesPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './oncology-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import OncologyTriage from './queues/triage/oncology-triage';
import OncologyConsultation from './queues/consultation/oncology-consultation';

/** Same layout as MCH: header, then Triage · Consultation service tabs with a Triage-style queue in each. */
const OncologyQueues: React.FC = () => {
  return (
    <div className={styles.OncologyLayout}>
      <FacilityAndWorkerSlot title="Oncology" illustration={<ServiceQueuesPictogram />} />
      <ServiceTabs
        ariaLabel="Oncology services"
        tabs={[
          { label: 'Triage', render: () => <OncologyTriage /> },
          { label: 'Consultation', render: () => <OncologyConsultation /> },
        ]}
      />
    </div>
  );
};
export default OncologyQueues;
