import React, { useRef } from 'react';
import styles from './cancel-admission-request.scss';
import { Modal, ModalBody, TextArea } from '@carbon/react';
import { type FacilityAdmissionRequest, type CancelAdmissionDto } from '../../types';
import { showSnackbar, useConfig } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../../config-schema';
import { cancelAdmissionRequest } from '../../admissions.resource';

import modalStyles from '../../../shared/ui/modal-standard/modal-standard.scss';
interface CancelAdmissionRequestModalProps {
  open: boolean;
  facilityAdmissionRequest: FacilityAdmissionRequest;
  onModalClose: () => void;
  onCancelAdmission: () => void;
}
const CancelAdmissionRequestModal: React.FC<CancelAdmissionRequestModalProps> = ({
  open,
  facilityAdmissionRequest,
  onCancelAdmission,
  onModalClose,
}) => {
  const reasonRef = useRef<string>();
  const { adt } = useConfig<ConfigObject>();
  const handleReasonText = (reason: string) => {
    reasonRef.current = reason;
  };
  const handleCancelRequest = async () => {
    try {
      const cancelAdmissionDto = generateCancelAdmissionRequestDto();
      const resp = await cancelAdmissionRequest(cancelAdmissionDto);
      if (resp) {
        showSnackbar({
          kind: 'success',
          title: 'Cancel request successfull',
          subtitle: 'Admission request succesfully cancelled',
        });
      }
      onCancelAdmission();
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'Bed Assignment failed',
        subtitle: error.message ?? 'Bed Assignment failed',
      });
    }
  };
  const generateCancelAdmissionRequestDto = (): CancelAdmissionDto => {
    return {
      patient: facilityAdmissionRequest.patient_uuid,
      encounterType: {
        uuid: adt.encounterTypes.cancelAdmission,
      },
      location: facilityAdmissionRequest.location_uuid,
      obs: [
        {
          concept: adt.concepts.clinicalNotes,
          value: reasonRef.current,
        },
        {
          concept: adt.concepts.admissionToHospitalDecision,
          value: {
            uuid: adt.concepts.admissionDenied,
          },
        },
      ],
      visit: facilityAdmissionRequest.visit_uuid,
    };
  };

  return (
    <>
      <Modal
        className={modalStyles.standardModal}
        modalHeading="Cancel Admission Request"
        open={open}
        size="md"
        onSecondarySubmit={onModalClose}
        onRequestClose={onModalClose}
        onRequestSubmit={handleCancelRequest}
        primaryButtonText="Cancel Admission Request"
        secondaryButtonText="Cancel"
      >
        <ModalBody>
          <div className={styles.cancelAdmissionLayout}>
            <div className={styles.contentSection}>
              <div className={styles.formRow}>
                <TextArea
                  enableCounter
                  helperText=""
                  id="cancel-reason"
                  labelText="Cancel Reason"
                  maxCount={500}
                  placeholder=""
                  rows={4}
                  onChange={(e) => handleReasonText(e.target.value)}
                />
              </div>
            </div>
          </div>
        </ModalBody>
      </Modal>
    </>
  );
};

export default CancelAdmissionRequestModal;
