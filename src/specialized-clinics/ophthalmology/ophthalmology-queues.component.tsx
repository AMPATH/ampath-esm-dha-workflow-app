import { ServiceQueuesPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './ophthalmology-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import OphthalmologyTriage from './queues/triage/ophthalmology-triage';
import OphthalmologyConsultation from './queues/consultation/ophthalmology-consultation';

/** Same layout as MCH: header, then Triage · Consultation service tabs with a Triage-style queue in each. */
const OphthalmologyQueues: React.FC = () => {
  return (
    <div className={styles.ophthalmologyLayout}>
      <FacilityAndWorkerSlot title="Ophthalmology" illustration={<ServiceQueuesPictogram />} />
      <ServiceTabs
        ariaLabel="Ophthalmology services"
        tabs={[
          { label: 'Triage', render: () => <OphthalmologyTriage /> },
          { label: 'Consultation', render: () => <OphthalmologyConsultation /> },
        ]}
      />
    </div>
  );
};
export default OphthalmologyQueues;
