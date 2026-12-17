import React, { useState } from 'react';
import { type FacilityAdmissionRequest, type AdmitPatientDto, type AssignBedToPatientDto, type BedLayout } from '../../types';
import { Modal, ModalBody, Select, SelectItem } from '@carbon/react';
import { type Encounter, showSnackbar, useConfig, useSession, useVisit } from '@openmrs/esm-framework';
import styles from './admit-patient.modal.scss';
import { type ConfigObject } from '../../../config-schema';
import { admitPatientToWard, assignBedToPatient } from '../../admissions.resource';
import modalStyles from '../../../shared/ui/modal-standard/modal-standard.scss';
interface AdmitPatientModalProps {
  open: boolean;
  facilityAdmissionRequest: FacilityAdmissionRequest;
  onModalClose: () => void;
  bedLayouts: BedLayout[];
  onSuccessfullAdmission: () => void;
}
const AdmitPatientModal: React.FC<AdmitPatientModalProps> = ({
  onModalClose,
  open,
  facilityAdmissionRequest,
  bedLayouts,
  onSuccessfullAdmission,
}) => {
  const [selectedBedId, setSelectedBedId] = useState<number>();
  const session = useSession();
  const location = session.sessionLocation;
  const { activeVisit } = useVisit(facilityAdmissionRequest.patient_uuid);
  const { adt } = useConfig<ConfigObject>();

  const admitPatient = async () => {
    if (!selectedBedId) {
      showSnackbar({
        kind: 'error',
        title: 'Bed not selected',
        subtitle: 'Please ensure to select bed before admitting patient',
      });
      return;
    }
    try {
      const admitPatientDto = generateAdmitPatientPayload();
      const resp = await admitPatientToWard(admitPatientDto);

      showSnackbar({
        kind: 'success',
        title: 'Admission Successfull',
        subtitle: 'Patient Successfully Admitted',
      });

      //assign bed to patient
      const assignBedDto = generateAssignBedPayload(resp);
      if (selectedBedId) {
        await assignBedToPatient(selectedBedId, assignBedDto);
      }

      showSnackbar({
        kind: 'success',
        title: 'Bed Assignment Successfull',
        subtitle: `Patient Successfully assigned bed ${selectedBedId}`,
      });

      onSuccessfullAdmission();
    } catch (error: any) {
      showSnackbar({
        kind: 'error',
        title: 'Bed Assignment failed',
        subtitle: error.message ?? 'Bed Assignment failed',
      });
    }
  };
  const bedSelectedHandler = (bedId: number) => {
    setSelectedBedId(bedId);
  };
  const generateAdmitPatientPayload = (): AdmitPatientDto => {
    return {
      patient: facilityAdmissionRequest.patient_uuid,
      encounterType: {
        uuid: adt.encounterTypes.admit,
      },
      location: location?.uuid ?? '',
      obs: [],
      visit: activeVisit?.uuid ?? facilityAdmissionRequest.visit_uuid,
    };
  };
  const generateAssignBedPayload = (admissionEncounter: Encounter): AssignBedToPatientDto => {
    return {
      patientUuid: facilityAdmissionRequest.patient_uuid,
      encounterUuid: admissionEncounter.uuid,
    };
  };
  return (
    <>
      <Modal
        className={modalStyles.standardModal}
        modalHeading="Admit Patient"
        open={open}
        size="md"
        onSecondarySubmit={() => onModalClose()}
        onRequestClose={() => onModalClose()}
        onRequestSubmit={admitPatient}
        primaryButtonText="Admit"
        secondaryButtonText="Cancel"
      >
        <ModalBody>
          <div className={styles.serveModalLayout}>
            <div className={styles.serveModalContentSection}>
              <div className={styles.formRow}>
                <Select
                  id="ward-beds"
                  labelText="Beds"
                  onChange={($event) => bedSelectedHandler(parseInt($event.target.value))}
                >
                  <SelectItem value="" text="Select" />;
                  {bedLayouts &&
                    bedLayouts
                      .filter((bl) => {
                        // In the facility view beds from every ward are loaded: offer only the requested ward's.
                        const inRequestedWard =
                          !bl.locationUuid ||
                          !facilityAdmissionRequest.location_uuid ||
                          bl.locationUuid === facilityAdmissionRequest.location_uuid;
                        return bl.status === 'AVAILABLE' && inRequestedWard;
                      })
                      .map((bl) => {
                        return <SelectItem value={bl.bedId} text={`${bl.bedNumber} (${bl.status})`} />;
                      })}
                </Select>
              </div>
            </div>
          </div>
        </ModalBody>
      </Modal>
    </>
  );
};
export default AdmitPatientModal;
