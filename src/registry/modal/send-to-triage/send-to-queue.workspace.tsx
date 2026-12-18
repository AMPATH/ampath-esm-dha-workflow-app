import React from 'react';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import SendToQueueModal, { type SendToQueueWorkspaceProps } from './send-to-queue.modal';
import { useMaximizedWorkspace } from '../../../shared/utils/workspace-window';

const SendToQueueWorkspace: React.FC<Workspace2DefinitionProps<SendToQueueWorkspaceProps>> = ({
  closeWorkspace,
  workspaceProps,
  windowName,
}) => {
  // Opt-in: Pending clearance opens it full width; Registration keeps the normal drawer
  useMaximizedWorkspace(workspaceProps?.openMaximized ? windowName : undefined);
  if (!workspaceProps) {
    return (
      <Workspace2 title="Initiate SHA claim">
        <div>Loading workspace...</div>
      </Workspace2>
    );
  }

  return (
    <Workspace2 title={workspaceProps.workspaceTitle ?? 'Initiate SHA claim'}>
      <SendToQueueModal {...workspaceProps} closeWorkspace={() => void closeWorkspace()} />
    </Workspace2>
  );
};

export default SendToQueueWorkspace;
