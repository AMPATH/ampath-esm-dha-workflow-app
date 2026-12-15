import React, { useEffect } from 'react';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import ClaimDetailsContent from '../../../v3/patient-bill-details/modals/claim-details/claim-details-content.component';
import { WorkspaceFrame } from '../../../../../shared/ui/workspace-footer/workspace-footer.component';
import { useMaximizedWorkspace } from '../../../../../shared/utils/workspace-window';
import styles from './claim-details.workspace.scss';

export const CLAIM_DETAILS_WORKSPACE = 'claim-details-workspace';

export interface ClaimDetailsWorkspaceProps {
  consentToken: string;
  locationUuid: string;
  /** e.g. the patient's CR number */
  title?: string;
}

/** O3 side drawer, opened maximised: one SHA claim's details, from the SHA claims tab's View. */
const ClaimDetailsWorkspace: React.FC<Workspace2DefinitionProps<ClaimDetailsWorkspaceProps>> = ({
  workspaceProps,
  windowName,
  closeWorkspace,
}) => {
  // Opens maximised: the claim's invoice and intervention tables need the full width
  useMaximizedWorkspace(windowName);
  const { consentToken, locationUuid, title } = workspaceProps ?? ({} as ClaimDetailsWorkspaceProps);

  // Esc closes the drawer, like the header's ✕ (same as the other drawers).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && void closeWorkspace({ closeWindow: true });
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeWorkspace]);

  return (
    <Workspace2 title={title ? `Claim · ${title}` : 'Claim details'}>
      <WorkspaceFrame onClose={() => void closeWorkspace({ closeWindow: true })}>
        <div className={styles.body}>
          <ClaimDetailsContent consentToken={consentToken} locationUuid={locationUuid} />
        </div>
      </WorkspaceFrame>
    </Workspace2>
  );
};

export default ClaimDetailsWorkspace;
