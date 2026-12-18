import React, { useState } from 'react';

import styles from './submit-emergency.scss';
import { TextArea, TextInput } from '@carbon/react';
import ConfirmModal from '../../../../../../shared/ui/confirm-modal/confirm-modal.component';
import { showSnackbar } from '@openmrs/esm-framework';
import { submitEmergencyClaim } from '../../../../../../registry/emergency/emergency.resource';

interface SubmitEmergencyClaimModalProps {
  consentToken: string;
  invoiceNumber: string;
  open: boolean;
  onClose: () => void;
  locationUuid: string;
}

const SubmitEmergencyClaimModal: React.FC<SubmitEmergencyClaimModalProps> = ({
  consentToken,
  invoiceNumber,
  open,
  onClose,
  locationUuid,
}) => {
  const [reasonForUnknownPatient, setReasonForUnknownPatient] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function postEmergencyClaim() {
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitEmergencyClaim(
        consentToken,
        invoiceNumber,
        locationUuid,
        reasonForUnknownPatient.trim() || undefined,
      );
      if (res?.error) {
        showSnackbar({
          title: res['error'] ?? 'Error Submitting Claim',
          kind: 'error',
          subtitle: res['message'] ?? 'An error occurred while submitting the claim. Kindy retry or contact support',
        });
        return;
      }

      showSnackbar({
        title: 'Success Submitting Claim',
        kind: 'success',
        subtitle: 'Claim submitted successfully',
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  }
  return (
    <ConfirmModal
      open={open}
      label="Emergency claim"
      title="Submit emergency claim"
      confirmText="Submit claim"
      busyText="Submitting claim…"
      busy={isSubmitting}
      onConfirm={postEmergencyClaim}
      onCancel={onClose}
    >
      <div className={styles.lead}>Send this emergency claim to SHA.</div>
      <TextInput id="invoice-number" labelText="Invoice number" value={invoiceNumber} readOnly />
      <TextArea
        id="reason-for-unknown-patient"
        labelText="Reason for unknown patient (optional)"
        rows={3}
        value={reasonForUnknownPatient}
        onChange={(event) => setReasonForUnknownPatient(event.target.value)}
      />
    </ConfirmModal>
  );
};

export default SubmitEmergencyClaimModal;
