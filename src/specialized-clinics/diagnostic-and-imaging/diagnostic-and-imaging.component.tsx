import { XrayPictogram } from '@openmrs/esm-framework';
import React from 'react';
import styles from './diagnostic-and-imaging.component.scss';
import FacilityAndWorkerSlot from '../../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../../shared/ui/service-tabs/service-tabs.component';
import DiagnosticAndImagingTriage from './queues/triage/diagnosis-and-imaging-triage';
import DiagnosticAndImagingConsultation from './queues/consultation/diagnosis-and-imaging-consultation';

/** Same layout as MCH: header, then Triage · Consultation service tabs with a Triage-style queue in each. */
const DiagnosticAndImagingQueues: React.FC = () => {
  return (
    <div className={styles.diagnosticAndImagingLayout}>
      <FacilityAndWorkerSlot title="Diagnostic and Imaging" illustration={<XrayPictogram />} />
      <ServiceTabs
        ariaLabel="Diagnostic and Imaging services"
        tabs={[
          { label: 'Triage', render: () => <DiagnosticAndImagingTriage /> },
          { label: 'Consultation', render: () => <DiagnosticAndImagingConsultation /> },
        ]}
      />
    </div>
  );
};
export default DiagnosticAndImagingQueues;
