import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { InlineLoading, Select, SelectItem, TextInput } from '@carbon/react';
import { submitClaim } from '../../../../../billing-claims.resource';
import { showSnackbar, type Patient } from '@openmrs/esm-framework';
import { DischargeReasonType, type ClaimsVisit, type SubmitClaimDto } from '../../../types';
import { type HieClient, HieIdentificationType } from '../../../../../../registry/types';
import type { Intervention, VisitType } from '../../../../../../claims';
import { searchPatientByCrNumber } from '../../../../../../resources/patient-search.resource';
import { IdentifierTypesUuids } from '../../../../../../resources/identifier-types';
import ClaimsConsentExtension from '../../../../../../registry/modal/otp-verification-modal/extension/claims-consent.extension';
import { useFormEncounters } from '../../../../../../death-reporting/death-reporting-form-button.resource';
import ConfirmModal from '../../../../../../shared/ui/confirm-modal/confirm-modal.component';
import styles from './submit-claim.modal.scss';

interface submitClaimModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  claimsVisit: ClaimsVisit;
  invoiceNumber: string;
  locationUuid: string;
  visitType: VisitType;
}
const SubmitClaimModal: React.FC<submitClaimModalProps> = ({
  open,
  onClose,
  onSuccess,
  locationUuid,
  claimsVisit,
  invoiceNumber,
  visitType,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [otp, setOtp] = useState('');
  const [authGuid, setAuthGuid] = useState('');
  const [dischargeReason, setDischargeReason] = useState<DischargeReasonType>();
  const [notes, setNotes] = useState('');
  const [deathNotificationSerialNumber, setDeathNotificationSerialNumber] = useState('');
  const DischargeReasonTypes = Object.values(DischargeReasonType);
  const [patient, setPatient] = useState<Patient>();
  const [isLoadingPatient, setIsLoadingPatient] = useState(false);
  const { hasDeathReportingFormEncounter, isLoading: isLoadingDeathReportingStatus } = useFormEncounters(
    patient?.uuid ?? '',
  );
  const isDeathReportingEncounter = Boolean(patient && hasDeathReportingFormEncounter);
  const isDeathStatusReady = Boolean(patient) && !isLoadingPatient && !isLoadingDeathReportingStatus;
  const dateOfDeath = patient?.person?.deathDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '';
  const isEmergencyClaim =
    visitType === 'EMERGENCY' ||
    claimsVisit.service_type === 'EMERGENCY' ||
    Boolean(
      claimsVisit.interventions?.length &&
      claimsVisit.interventions.every(
        (intervention) => intervention.sub_benefit_code?.trim().toUpperCase() === 'SHA-12-SC-01',
      ),
    );

  useEffect(() => {
    if (!isDeathStatusReady) {
      return;
    }

    if (isDeathReportingEncounter) {
      setDischargeReason(DischargeReasonType.DECEASED);
      setOtp('');
      setAuthGuid('');
    } else {
      setDeathNotificationSerialNumber('');
    }
  }, [isDeathReportingEncounter, isDeathStatusReady]);

  useEffect(() => {
    const fn = async () => {
      setIsLoadingPatient(true);
      try {
        const response = await searchPatientByCrNumber(claimsVisit.member_number);
        if (response.results.length) {
          setPatient(response.results[0]);
        }
      } finally {
        setIsLoadingPatient(false);
      }
    };

    if (claimsVisit) {
      setPatient(undefined);
      fn();
    }
  }, [claimsVisit]);

  const consentComplete = useMemo(() => {
    if (!isDeathStatusReady) {
      return false;
    }
    if (isDeathReportingEncounter) {
      return Boolean(
        dischargeReason === DischargeReasonType.DECEASED && deathNotificationSerialNumber.trim() && dateOfDeath,
      );
    }
    if (isEmergencyClaim) {
      return Boolean(dischargeReason && notes.trim());
    }
    if (otp || authGuid) {
      return true;
    }
    return false;
  }, [
    isDeathReportingEncounter,
    isDeathStatusReady,
    dischargeReason,
    deathNotificationSerialNumber,
    dateOfDeath,
    isEmergencyClaim,
    notes,
    otp,
    authGuid,
  ]);

  const invalidValues = useMemo(() => {
    if (invoiceNumber && claimsVisit) {
      return false;
    }
    return true;
  }, [invoiceNumber, claimsVisit]);

  function onClientConsent({ otp, authGuid }: { otp?: string; authGuid?: string }) {
    if (otp) {
      setOtp(otp);
    }
    if (authGuid) {
      setAuthGuid(authGuid);
    }
  }

  const nationalId = useMemo(() => {
    if (patient) {
      const identifiers = patient.identifiers ?? [];
      return (
        identifiers.find((i) => i.identifierType?.uuid === IdentifierTypesUuids.NATIONAL_ID_UUID)?.identifier ?? ''
      );
    }
  }, [patient]);

  // Under-18 clients skip biometric verification and whitelisting further down in
  // ClaimsConsentExtension — mirrors send-to-queue.modal.tsx's isMinor check, but reads
  // the OpenMRS REST person shape (person.age / person.birthdate) since this patient
  // comes from searchPatientByCrNumber rather than the FHIR-shaped usePatient().
  const isMinor = useMemo(() => {
    const age = patient?.person?.age;
    if (typeof age === 'number') {
      return age < 18;
    }
    const birthdate = patient?.person?.birthdate;
    if (!birthdate) {
      return false;
    }
    const computedAge = dayjs().diff(dayjs(birthdate), 'year');
    return Number.isFinite(computedAge) && computedAge < 18;
  }, [patient]);

  const consentPatient = useMemo<HieClient>(() => {
    return {
      id: String(claimsVisit.member_number),
      first_name: claimsVisit.patient_name ?? '',
      identification_type: HieIdentificationType.NationalID,
      identification_number: nationalId ? String(nationalId) : '',
    } as unknown as HieClient;
  }, [claimsVisit, nationalId]);

  const getIntervention = () => {
    const interventions = claimsVisit.interventions;
    if (interventions && interventions.length) {
      const intervention = interventions[interventions.length - 1];
      return {
        code: intervention.intervention_code,
        paymentMechanism: intervention.intervention_payment_mechanism,
      } as Intervention;
    }
  };

  async function handleSubmitClaim() {
    setLoading(true);
    try {
      const submitClaimPayload = getSubmitClaimPayload();
      const resp = await submitClaim(submitClaimPayload, isEmergencyClaim ? 'EMERGENCY' : claimsVisit.service_type);
      if ('error' in resp) {
        let message =
          'message' in resp
            ? String(resp?.message)
            : 'An error occurred while submitting the claim. Kindy retry or contact support';
        showSnackbar({
          title: 'Error submitting claim',
          kind: 'error',
          subtitle: message,
        });
        onSuccess();
      } else {
        showSnackbar({
          title: 'Success submitting claim',
          kind: 'success',
          subtitle: 'Claim submitted successfully',
        });
        onSuccess();
      }
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'Error submitting claim',
        subtitle: 'An error occurred while submitting the claim. Kindy retry or contact support',
      });
    } finally {
      setLoading(false);
    }
  }
  function getSubmitClaimPayload(): SubmitClaimDto {
    const payload = {
      consentToken: claimsVisit.authorization_code,
      invoiceNumber,
      locationUuid,
      dischargeReason,
    } as SubmitClaimDto & Record<string, unknown>;
    if (isDeathReportingEncounter) {
      payload['deathNotificationSerialNumber'] = deathNotificationSerialNumber.trim();
      payload['dateOfDeath'] = dateOfDeath;
    }
    if (otp) {
      payload['otp'] = otp;
    }
    if (authGuid) {
      payload['dischargeAuthGuid'] = authGuid;
    }
    if (notes) {
      payload['notes'] = notes;
    }
    return payload;
  }
  const showConsent =
    isDeathStatusReady && !isDeathReportingEncounter && !isEmergencyClaim && Boolean(dischargeReason) && Boolean(notes);
  // What is still needed before the claim can be sent, shown above the buttons.
  const nextStep = invalidValues
    ? 'This claim has no invoice yet, so it cannot be submitted.'
    : !isDeathStatusReady
      ? ''
      : isDeathReportingEncounter
        ? !deathNotificationSerialNumber.trim()
          ? 'Enter the death notification serial number to continue.'
          : !dateOfDeath
            ? 'Record the date of death on the patient before submitting.'
            : ''
        : !dischargeReason || !notes.trim()
          ? isEmergencyClaim
            ? 'Choose the discharge reason and add notes to submit the claim.'
            : 'Choose the discharge reason and add notes, then verify the patient below.'
          : !consentComplete
            ? "Verify the patient's consent below to submit the claim."
            : '';

  return (
    <ConfirmModal
      open={open}
      size="md"
      label="SHA claim"
      title="Submit claim"
      confirmText="Submit claim"
      busyText="Submitting claim…"
      busy={loading}
      confirmDisabled={invalidValues || !consentComplete}
      onConfirm={handleSubmitClaim}
      onCancel={onClose}
    >
      <div className={styles.lead}>
        Send this claim to SHA
        {claimsVisit?.patient_name ? (
          <>
            {' '}
            for <strong>{claimsVisit.patient_name}</strong>
          </>
        ) : null}
        {invoiceNumber ? (
          <>
            , invoice <strong>{invoiceNumber}</strong>
          </>
        ) : null}
        .
      </div>
      {!isDeathStatusReady ? <InlineLoading description="Loading patient details…" /> : null}
      <Select
        id="discharge-reason"
        labelText="Discharge reason"
        value={dischargeReason ?? ''}
        disabled={isDeathReportingEncounter}
        onChange={($event) => setDischargeReason($event.target.value as DischargeReasonType)}
      >
        <SelectItem value="" text="Select a discharge reason" />
        {DischargeReasonTypes.map((c) => (
          <SelectItem key={c} value={c} text={c} />
        ))}
      </Select>
      {isDeathReportingEncounter && (
        <div className={styles.pair}>
          <TextInput
            id="death-notification-serial-number"
            labelText="Death notification serial number"
            value={deathNotificationSerialNumber}
            required
            onChange={($event) => setDeathNotificationSerialNumber($event.target.value)}
          />
          <TextInput
            id="date-of-death"
            type="date"
            labelText="Date of death"
            value={dateOfDeath}
            required
            readOnly
            invalid={!dateOfDeath}
            invalidText="No date of death is recorded for this patient. Update the patient record before submitting."
          />
        </div>
      )}
      <TextInput
        id="notes"
        labelText="Notes"
        placeholder="Discharge notes for SHA"
        value={notes}
        onChange={($event) => setNotes($event.target.value)}
      />
      {showConsent && (
        <section className={styles.consent}>
          <h5 className={styles.consentTitle}>Patient consent</h5>
          <ClaimsConsentExtension
            patient={consentPatient}
            intervention={getIntervention()}
            crIdentifierId={claimsVisit.member_number}
            visitType={visitType}
            onClientConsent={onClientConsent}
            consentToken={claimsVisit.authorization_code}
            isDischarge={true}
            isMinor={isMinor}
          />
        </section>
      )}
      {nextStep ? <div className={styles.hint}>{nextStep}</div> : null}
    </ConfirmModal>
  );
};
export default SubmitClaimModal;
