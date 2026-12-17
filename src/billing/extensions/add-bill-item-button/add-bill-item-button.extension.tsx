import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@carbon/react';
import { showModal } from '@openmrs/esm-framework';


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

  const launchAddBillItemModal = useCallback(() => {
    const dispose = showModal('recurring-billable-service-modal', {
      size: 'lg',
      closeModal: () => dispose(),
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
    <Button size="md" kind="primary" onClick={launchAddBillItemModal}>
      {t('addDailyBills', 'Add daily bills')}
    </Button>
  )
};

export default AddBillItemButton;