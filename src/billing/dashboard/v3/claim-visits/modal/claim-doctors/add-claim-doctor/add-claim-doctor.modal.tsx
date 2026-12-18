import React from 'react';
import { Button, TextInput } from '@carbon/react';
import { type ClaimDoctor } from '../../../../types';
import ConfirmModal from '../../../../../../../shared/ui/confirm-modal/confirm-modal.component';
import styles from './add-claim-doctor.modal.scss';

interface claimInvoiceLinesModalProps {
  open: boolean;
  handleClose: () => void;
  claimDoctors: ClaimDoctor[];
  consentToken: string;
}

// Search and Add are not wired to the server yet: they do nothing, as before.
const AddClaimDoctorModal: React.FC<claimInvoiceLinesModalProps> = ({ open, handleClose }) => {
  function handleDoctorChange(natId: string) {}
  function handleDoctorSearch() {}

  return (
    <ConfirmModal
      open={open}
      label="SHA claim"
      title="Add doctor"
      confirmText="Add"
      onConfirm={() => {}}
      onCancel={handleClose}
    >
      <div className={styles.searchRow}>
        <TextInput
          id="doctor-national-id"
          labelText="Doctor's national ID"
          type="number"
          onChange={(e) => handleDoctorChange(e.target?.value ?? '')}
        />
        <Button kind="tertiary" size="md" onClick={handleDoctorSearch}>
          Search
        </Button>
      </div>
    </ConfirmModal>
  );
};

export default AddClaimDoctorModal;
