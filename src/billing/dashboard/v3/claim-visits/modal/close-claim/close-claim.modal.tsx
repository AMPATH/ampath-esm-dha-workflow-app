import React, { useState } from 'react';
import { Select, SelectItem, TextInput } from '@carbon/react';
import { showSnackbar } from '@openmrs/esm-framework';
import { closeClaim } from '../../../../../billing-claims.resource';
import { ClaimCloseReasonType, type CloseClaimDto } from '../../../types';
import ConfirmModal from '../../../../../../shared/ui/confirm-modal/confirm-modal.component';
import styles from './close-claim.modal.scss';

interface closeClaimModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  consentToken: string;
  locationUuid: string;
}

const closeClaimReasonTypes = Object.values(ClaimCloseReasonType);

const CloseClaimModal: React.FC<closeClaimModalProps> = ({ open, onClose, onSuccess, locationUuid, consentToken }) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [cancelReasonType, setCancelReasonType] = useState<string>('');
  const [cancelReason, setCancelReason] = useState<string>('');
  // Field messages show once the user has tried to close the claim with something missing.
  const [attempted, setAttempted] = useState(false);

  const reasonTypeMissing = !cancelReasonType;
  const reasonMissing = !cancelReason.trim();

  async function handleCloseClaim() {
    setAttempted(true);
    if (reasonTypeMissing || reasonMissing) {
      return;
    }
    setLoading(true);
    try {
      const payload: CloseClaimDto = {
        consentToken,
        cancelReasonType,
        cancelReasonText: cancelReason.trim(),
        locationUuid,
      };
      const resp = await closeClaim(payload);
      if ('error' in resp) {
        showSnackbar({
          title: 'Error closing claim',
          kind: 'error',
          subtitle: 'An error occurred while closing the claim. Kindly retry or contact support',
        });
      } else {
        showSnackbar({
          title: 'Claim closed',
          kind: 'success',
          subtitle: 'Claim closed successfully',
        });
      }
      onSuccess();
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'Error closing claim',
        subtitle: 'An error occurred while closing the claim. Kindly retry or contact support',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <ConfirmModal
      open={open}
      label="SHA claim"
      title="Close claim"
      confirmText="Close claim"
      busyText="Closing claim…"
      busy={loading}
      danger
      onConfirm={handleCloseClaim}
      onCancel={onClose}
    >
      <div className={styles.lead}>Closing the claim stops it from being submitted to SHA. Give the reason below.</div>
      <Select
        id="cancel_reason_type"
        labelText="Reason type"
        value={cancelReasonType}
        invalid={attempted && reasonTypeMissing}
        invalidText="Select a reason type"
        onChange={(event) => setCancelReasonType(event.target.value)}
      >
        <SelectItem value="" text="Select a reason type" />
        {closeClaimReasonTypes.map((c) => (
          <SelectItem key={c} value={c} text={c} />
        ))}
      </Select>
      <TextInput
        id="cancel_reason_text"
        labelText="Reason"
        placeholder="Why is this claim being closed?"
        value={cancelReason}
        invalid={attempted && reasonMissing}
        invalidText="Enter the reason"
        onChange={(event) => setCancelReason(event.target.value)}
      />
    </ConfirmModal>
  );
};

export default CloseClaimModal;
