import React, { useEffect } from 'react';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import PatientVisitDetailsComponent from '../../patient-bill-details/patient-visit-details';
import { WorkspaceFrame } from '../../../../../shared/ui/workspace-footer/workspace-footer.component';
import { useMaximizedWorkspace } from '../../../../../shared/utils/workspace-window';
import styles from './patient-bill.workspace.scss';

export const PATIENT_BILL_WORKSPACE = 'patient-bill-workspace';

export interface PatientBillWorkspaceProps {
  patientUuid: string;
  locationUuid: string;
  billingDate: string;
  patientName?: string;
  /** The visit of the row that was opened: shown first when the patient has several that day. */
  visitUuid?: string;
  /** Its start time: picks the visit when the row has no visit id (the Facility bills list often doesn't). */
  visitStartDate?: string;
}

/** O3 side drawer, opened maximised: one patient's visits, bill and claim, from the Facility bills tab. */
const PatientBillWorkspace: React.FC<Workspace2DefinitionProps<PatientBillWorkspaceProps>> = ({
  workspaceProps,
  windowName,
  closeWorkspace,
}) => {
  useMaximizedWorkspace(windowName);
  const { patientUuid, locationUuid, billingDate, patientName, visitUuid, visitStartDate } =
    workspaceProps ?? ({} as PatientBillWorkspaceProps);

  // Esc closes the drawer, like the header's ✕ (same as the other drawers).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && void closeWorkspace({ closeWindow: true });
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeWorkspace]);

  return (
    <Workspace2 title={patientName ? `Bill · ${patientName}` : 'Patient bill'}>
      <WorkspaceFrame onClose={() => void closeWorkspace({ closeWindow: true })}>
        <div className={styles.body}>
          <PatientVisitDetailsComponent
            patientUuid={patientUuid}
            locationUuid={locationUuid}
            billingDate={billingDate}
            initialVisitUuid={visitUuid}
            initialVisitStart={visitStartDate}
          />
        </div>
      </WorkspaceFrame>
    </Workspace2>
  );
};

export default PatientBillWorkspace;
