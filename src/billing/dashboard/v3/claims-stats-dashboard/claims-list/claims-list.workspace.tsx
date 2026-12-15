import React, { useEffect } from 'react';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { Receipt } from '@carbon/react/icons';
import BillingAndClaimsPatientChart from '../../../v2/billing-and-claims-patient-chart.component';
import Paginated from '../../../../../shared/ui/paginated/paginated.component';
import EmptyState from '../../../../../shared/ui/empty-state/empty-state.component';
import { useMaximizedWorkspace } from '../../../../../shared/utils/workspace-window';
import { type ClaimVisit } from '../../../../types';
import styles from './claims-list.workspace.scss';
import { WorkspaceFrame } from '../../../../../shared/ui/workspace-footer/workspace-footer.component';

export const CLAIMS_LIST_WORKSPACE = 'claims-list-workspace';

export interface ClaimsListWorkspaceProps {
  /** e.g. "Draft claims" */
  title: string;
  /** e.g. "15 Dec 2026" */
  subtitle?: string;
  claimVisits: ClaimVisit[];
}

/** O3 side drawer, opened maximised: the claims behind a Claim statistics tile. */
const ClaimsListWorkspace: React.FC<Workspace2DefinitionProps<ClaimsListWorkspaceProps>> = ({
  workspaceProps,
  windowName,
  closeWorkspace,
}) => {
  useMaximizedWorkspace(windowName);

  // Esc closes the drawer, like the header's ✕ (same as the Triage drawer).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && void closeWorkspace({ closeWindow: true });
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeWorkspace]);

  const { title = 'Claims', subtitle, claimVisits = [] } = workspaceProps ?? ({} as ClaimsListWorkspaceProps);

  return (
    <Workspace2 title={title}>
      <WorkspaceFrame onClose={() => void closeWorkspace({ closeWindow: true })}>
        <div className={styles.body}>
          <p className={styles.summary}>
            <strong>{claimVisits.length}</strong> {claimVisits.length === 1 ? 'claim' : 'claims'}
            {subtitle ? ` · ${subtitle}` : ''}
          </p>
          {claimVisits.length === 0 ? (
            <EmptyState icon={<Receipt size={20} />} title="No claims" text="Nothing in this status for the date." />
          ) : (
            <div className={styles.table}>
              <Paginated items={claimVisits} itemsPerPageText="Claims per page:">
                {(pageRows, offset) => <BillingAndClaimsPatientChart claimVisits={pageRows} offset={offset} />}
              </Paginated>
            </div>
          )}
        </div>
      </WorkspaceFrame>
    </Workspace2>
  );
};

export default ClaimsListWorkspace;
