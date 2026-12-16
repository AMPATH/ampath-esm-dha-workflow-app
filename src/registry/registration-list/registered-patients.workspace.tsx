import React, { useEffect, useMemo } from 'react';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { WorkspaceFrame } from '../../shared/ui/workspace-footer/workspace-footer.component';
import LiveStatus, { useAutoRefresh } from '../../shared/ui/live-status/live-status.component';
import { useMaximizedWorkspace } from '../../shared/utils/workspace-window';
import {
  type DateRange,
  RegisteredPatientsTable,
  rangeIncludesToday,
  useRegistrations,
} from './registration-list.component';
import styles from './registration-list.component.scss';

export interface RegisteredPatientsWorkspaceProps {
  /** yyyy-mm-dd (local), as chosen in the overview's From / To fields. */
  startDate: string;
  endDate: string;
  /** e.g. "Today" or "1 Dec 2026 – 14 Dec 2026", shown at the top of the drawer. */
  rangeLabel?: string;
}

const fromYmd = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** O3 workspace (side drawer): the registered patients list for the overview's date range. */
const RegisteredPatientsWorkspace: React.FC<Workspace2DefinitionProps<RegisteredPatientsWorkspaceProps>> = ({
  workspaceProps,
  windowName,
  closeWorkspace,
}) => {
  const { startDate, endDate, rangeLabel } = workspaceProps ?? ({} as RegisteredPatientsWorkspaceProps);
  const range = useMemo<DateRange>(() => [fromYmd(startDate), fromYmd(endDate)], [startDate, endDate]);

  // Shares the page's cached request for the same dates; refreshes only for today's range.
  const data = useRegistrations(range);
  const live = rangeIncludesToday(range);
  const autoRefresh = useAutoRefresh(() => void data.refresh(), data.lastUpdated, live, data.refreshFailed);

  useMaximizedWorkspace(windowName);

  // Esc closes the drawer, like the header's ✕.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && void closeWorkspace({ closeWindow: true });
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeWorkspace]);

  return (
    <Workspace2 title="Registered patients">
      <WorkspaceFrame onClose={() => void closeWorkspace({ closeWindow: true })}>
        <div className={styles.workspaceLayout}>
          <div className={styles.workspaceSummary}>
            <p className={styles.listCount}>
              Period: <strong>{rangeLabel ?? `${startDate} – ${endDate}`}</strong>
            </p>
            <LiveStatus
              lastUpdated={data.lastUpdated}
              failed={data.refreshFailed}
              refreshing={data.isLoading || data.refreshing}
              onRefresh={() => void data.refresh()}
              refreshLabel="Refresh registered patients"
              live={live}
              autoRefresh={autoRefresh}
            />
          </div>
          <RegisteredPatientsTable data={data} />
        </div>
      </WorkspaceFrame>
    </Workspace2>
  );
};

export default RegisteredPatientsWorkspace;
