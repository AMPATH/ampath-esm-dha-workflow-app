import { DentistryPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './dental-queues.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import DentalTriage from './queues/triage/dental-triage';
import DentalConsultation from './queues/consultation/dental-consultation';

/** Same layout as MCH: header, then Triage · Consultation service tabs with a Triage-style queue in each. */
const DentalQueues: React.FC = () => {
  return (
    <div className={styles.dentalLayout}>
      <FacilityAndWorkerSlot title="Dental" illustration={<DentistryPictogram />} />
      <ServiceTabs
        ariaLabel="Dental services"
        tabs={[
          { label: 'Triage', render: () => <DentalTriage /> },
          { label: 'Consultation', render: () => <DentalConsultation /> },
        ]}
      />
    </div>
  );
};
export default DentalQueues;
