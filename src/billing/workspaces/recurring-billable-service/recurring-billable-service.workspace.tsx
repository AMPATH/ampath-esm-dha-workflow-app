import React, { useState } from 'react';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import RecurringBillableServiceModal, {
  type RecurringBillableServiceProps,
} from '../../modals/recurring-billable-service-modal/recurring-billable-service-modal.modal';
import { useMaximizedWorkspace } from '../../../shared/utils/workspace-window';

const RecurringBillableServiceWorkspace: React.FC<Workspace2DefinitionProps<RecurringBillableServiceProps>> = ({
  workspaceProps,
  windowName,
  closeWorkspace,
}) => {
  const { t } = useTranslation();
  const [dirty, setDirty] = useState(false);
  useMaximizedWorkspace(windowName);

  return (
    <Workspace2 title={t('addItemsToBill', 'Add items to bill')} hasUnsavedChanges={dirty}>
      {workspaceProps && (
        <RecurringBillableServiceModal
          {...workspaceProps}
          onDirtyChange={setDirty}
          closeModal={(saved) => void closeWorkspace({ closeWindow: true, discardUnsavedChanges: Boolean(saved) })}
        />
      )}
    </Workspace2>
  );
};

export default RecurringBillableServiceWorkspace;