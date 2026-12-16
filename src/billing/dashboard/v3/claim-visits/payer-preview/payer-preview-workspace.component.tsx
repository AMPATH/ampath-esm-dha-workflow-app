import React, { useEffect } from 'react';
import { WorkspaceFrame } from '../../../../../shared/ui/workspace-footer/workspace-footer.component';
import { useTranslation } from 'react-i18next';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import styles from './index.scss';
import { type PayerPreviewResult } from '../../../../types';
import { PayerPreviewContent } from './payer-preview-content.component';

export interface ClaimDetailsWorkspaceProps {
  payerPreviewResult: PayerPreviewResult;
}

const PayerPreviewWorkspace: React.FC<Workspace2DefinitionProps<ClaimDetailsWorkspaceProps>> = ({
  closeWorkspace,
  workspaceProps,
}) => {
  const { t } = useTranslation();
  const payerPreviewResult = workspaceProps?.payerPreviewResult;
  const close = () => void closeWorkspace({ closeWindow: true });

  // Esc closes the drawer, like the header's ✕ (same as the other drawers).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeWorkspace]);

  if (!payerPreviewResult) {
    return (
      <Workspace2 title={t('payerPreviewDetails', 'Payer preview details')}>
        <div>{t('loading', 'Loading...')}</div>
      </Workspace2>
    );
  }

  return (
    <Workspace2 title={t('payerPreviewDetails', 'Payer preview details')}>
      <WorkspaceFrame onClose={close}>
        <div className={`${styles.workspaceContainer} ${styles.tiles}`}>
          <PayerPreviewContent payerPreviewResult={payerPreviewResult} />
        </div>
      </WorkspaceFrame>
    </Workspace2>
  );
};

export default PayerPreviewWorkspace;
