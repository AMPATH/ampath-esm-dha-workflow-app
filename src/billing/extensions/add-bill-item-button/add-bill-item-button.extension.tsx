import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@carbon/react';
import { launchMaximizedWorkspace } from '../../../shared/utils/workspace-window';


interface AddBillItemButtonProps {
  billUuid: string;
  patientUuid: string;
  visitUuid: string;
  locationUuid: string;
  consentToken: string;
  preferredInterventionCode?: string;
  existingInterventionLines?: Array<{ lineItemUuid: string; interventionCode: string }>;
  admissionDate?: string;
  dischargeDate?: string;
  defaultPaymentModeName?: string;
  alreadyBilledServiceNames?: string[];
  onBillItemsAdded?: () => void;
}

const AddBillItemButton: React.FC<AddBillItemButtonProps> = ({
  billUuid,
  patientUuid,
  visitUuid,
  locationUuid,
  consentToken,
  preferredInterventionCode,
  existingInterventionLines,
  admissionDate,
  dischargeDate,
  defaultPaymentModeName,
  alreadyBilledServiceNames,
  onBillItemsAdded,
}) => {
  const { t } = useTranslation();

  const launchAddBillItemWorkspace = useCallback(() => {
    void launchMaximizedWorkspace('recurring-billable-service-workspace', {
      billUuid,
      patientUuid,
      visitUuid,
      locationUuid,
      consentToken,
      preferredInterventionCode,
      existingInterventionLines,
      admissionDate,
      dischargeDate,
      defaultPaymentModeName,
      alreadyBilledServiceNames,
      onSuccess: onBillItemsAdded,
    });
  }, [billUuid, patientUuid, visitUuid, locationUuid, consentToken, preferredInterventionCode, existingInterventionLines, admissionDate, dischargeDate, defaultPaymentModeName, alreadyBilledServiceNames, onBillItemsAdded]);

  return (
    <Button size="md" kind="primary" onClick={launchAddBillItemWorkspace}>
      {t('addDailyBills', 'Add daily bills')}
    </Button>
  )
};

export default AddBillItemButton;