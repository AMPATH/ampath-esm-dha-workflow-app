import React, { useState } from 'react';
import { showSnackbar } from '@openmrs/esm-framework';
import { WarningAltFilled } from '@carbon/react/icons';
import { useTranslation } from 'react-i18next';
import { retireIntervention } from '../../../../../../claims/interventions.resource';
import ConfirmModal from '../../../../../../shared/ui/confirm-modal/confirm-modal.component';
import { type VisitIntervention } from '../../../types';
import { humanize } from '../../../../v2/shared/table-format';
import styles from './retire-intervention.modal.scss';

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
      <p className={styles.lead}>
        {t('retireFromClaimVisit', 'Retire this intervention from the claim visit?')}
      </p>
      {/* What is being retired, laid out like the Interventions table */}
      <div className={styles.card}>
        <strong className={styles.name}>
          {intervention.intervention_name || intervention.intervention_code} ({intervention.intervention_code})
        </strong>
        <dl className={styles.meta}>
          {intervention.sub_benefit_code ? (
            <>
              <dt>{t('subBenefit', 'Sub-benefit')}</dt>
              <dd>{intervention.sub_benefit_code}</dd>
            </>
          ) : null}
          {intervention.intervention_payment_mechanism ? (
            <>
              <dt>{t('payment', 'Payment')}</dt>
              <dd>{humanize(intervention.intervention_payment_mechanism)}</dd>
            </>
          ) : null}
        </dl>
      </div>
      <p className={styles.note}>
        <WarningAltFilled size={16} aria-hidden />
        <span>{t('reviewAssociatedClaimLines', 'Review any associated claim lines before proceeding.')}</span>
      </p>
    </ConfirmModal>
  );
};

export default RetireInterventionModal;