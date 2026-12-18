import React, { useState } from 'react';
import { showSnackbar } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { retireIntervention } from '../../../../../../claims/interventions.resource';
import ConfirmModal from '../../../../../../shared/ui/confirm-modal/confirm-modal.component';
import { type VisitIntervention } from '../../../types';

interface RetireInterventionModalProps {
  intervention: VisitIntervention;
  consentToken: string;
  locationUuid?: string;
  canRetire: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const RetireInterventionModal: React.FC<RetireInterventionModalProps> = ({
  intervention,
  consentToken,
  locationUuid,
  canRetire,
  onClose,
  onSuccess,
}) => {
  const { t } = useTranslation();
  const [isRetiring, setIsRetiring] = useState(false);

  const handleRetire = async () => {
    if (isRetiring || !canRetire) return;
    const token = (consentToken ?? '').trim();
    const code = (intervention.intervention_code ?? '').trim();
    if (!token || !code || !locationUuid?.trim()) {
      showSnackbar({
        kind: 'error',
        title: t('unableToRetireIntervention', 'Unable to retire intervention'),
        subtitle: t('retireInterventionMissingDetails', 'A claim token, intervention code and session location are required.'),
      });
      return;
    }
    setIsRetiring(true);
    try {
      await retireIntervention(token, code, locationUuid.trim());
      showSnackbar({
        kind: 'success',
        title: t('interventionRetired', 'Intervention retired'),
        subtitle: t('interventionRetiredMessage', '{{code}} was retired from the claim visit.', { code }),
      });
      onSuccess();
    } catch (error) {
      const message = (error as any)?.responseBody?.message ?? (error as any)?.message ?? error;
      showSnackbar({
        kind: 'error',
        title: t('unableToRetireIntervention', 'Unable to retire intervention'),
        subtitle: Array.isArray(message) ? message.join(', ') : String(message || t('pleaseTryAgain', 'Please try again.')),
      });
    } finally {
      setIsRetiring(false);
    }
  };

  return (
    <ConfirmModal
      open
      label={t('shaClaim', 'SHA claim')}
      title={t('retireIntervention', 'Retire intervention')}
      confirmText={t('retireIntervention', 'Retire intervention')}
      busyText={t('retiringIntervention', 'Retiring intervention…')}
      busy={isRetiring}
      confirmDisabled={!canRetire}
      danger
      onCancel={onClose}
      onConfirm={() => void handleRetire()}
    >
      <p>{t('confirmRetireIntervention', 'Retire {{name}} ({{code}}) from this claim visit?', { name: intervention.intervention_name, code: intervention.intervention_code })}</p>
      <p>{t('reviewAssociatedClaimLines', 'Review any associated claim lines before proceeding.')}</p>
    </ConfirmModal>
  );
};

export default RetireInterventionModal;