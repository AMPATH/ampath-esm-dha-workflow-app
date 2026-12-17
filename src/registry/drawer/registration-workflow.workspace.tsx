import React, { useEffect, useRef } from 'react';
import {
  closeWorkspaceGroup2,
  createGlobalStore,
  getGlobalStore,
  launchWorkspace2,
  useStore,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import WorkflowDrawer, { type WorkflowDrawerProps } from './workflow-drawer.component';
import { useWorkspaceWidth } from '../../shared/utils/workspace-window';

/*
 * The patient registration workflow (verify & consent, then start visit) opens in the standard
 * OpenMRS side drawer. The registration page keeps owning the state the workflow shows (the
 * client, the EMR lookup, create / sync progress), and those values change while the drawer is
 * open, so they are passed through a store rather than as launch props, which are fixed at launch.
 */

export const REGISTRATION_WORKFLOW_WORKSPACE = 'registration-workflow-workspace';
const REGISTRATION_WORKFLOW_GROUP = 'registration-workflow-workspace-group';
const STORE_NAME = 'ampath-registration-workflow';

type DrawerProps = Omit<WorkflowDrawerProps, 'open'>;

interface RegistrationWorkflowState {
  props: DrawerProps | null;
}

const getStore = () => {
  try {
    return getGlobalStore<RegistrationWorkflowState>(STORE_NAME);
  } catch {
    return createGlobalStore<RegistrationWorkflowState>(STORE_NAME, { props: null });
  }
};
const store = getStore();

const isOpen = () =>
  (getGlobalStore('workspace2').getState() as { openedGroup?: { groupName?: string } | null })?.openedGroup
    ?.groupName === REGISTRATION_WORKFLOW_GROUP;

// Closes the drawer only if it is the one showing, so another app's drawer is never touched.
const closeDrawer = () => {
  if (isOpen()) void closeWorkspaceGroup2(true);
};

/**
 * Rendered where the old custom drawer was: while `open`, it keeps the workspace's props up to
 * date and opens the workspace; when `open` turns false (or the page goes away) it closes it.
 */
export const RegistrationWorkflowLauncher: React.FC<WorkflowDrawerProps> = ({ open, ...props }) => {
  // Every render: the workspace always sees the page's latest values and callbacks.
  useEffect(() => {
    if (open) store.setState({ props });
  });

  useEffect(() => {
    if (!open) {
      closeDrawer();
      return;
    }
    void launchWorkspace2(REGISTRATION_WORKFLOW_WORKSPACE);
    return () => closeDrawer();
  }, [open]);

  useEffect(() => () => store.setState({ props: null }), []);

  return null;
};

const RegistrationWorkflowWorkspace: React.FC<Workspace2DefinitionProps> = ({ closeWorkspace }) => {
  const { props } = useStore(store);
  const propsRef = useRef(props);
  propsRef.current = props;
  // The workflow's tables and the EMR comparison need more room than the standard 32rem drawer;
  // 40rem is the size the registration drawer has always had.
  const frameRef = useRef<HTMLDivElement>(null);
  useWorkspaceWidth(frameRef, '40rem');

  // Closed from the drawer's own ✕: let the page know, so it stops showing the workflow.
  useEffect(() => () => propsRef.current?.onClose(), []);

  return (
    <Workspace2 title="Patient registration">
      <div ref={frameRef} style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
        {props ? (
          <WorkflowDrawer
            // A different client starts the workflow over (OTP consent first), so a
            // verification done for one patient can never carry over to another.
            key={props.client?.id ?? 'no-client'}
            {...props}
            open
            onClose={() => {
              props.onClose();
              void closeWorkspace({ closeWindow: true, discardUnsavedChanges: true });
            }}
          />
        ) : null}
      </div>
    </Workspace2>
  );
};

export default RegistrationWorkflowWorkspace;
