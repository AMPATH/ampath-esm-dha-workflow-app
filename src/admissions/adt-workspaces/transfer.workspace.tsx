import React, { useEffect, useMemo, useState } from 'react';
import { Button, ButtonSet, ComboBox, Form, InlineLoading, InlineNotification, TextArea } from '@carbon/react';
import {
  showSnackbar,
  useConfig,
  useSession,
  useVisit,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
import { type TransferPatientDto, type TransferWard } from '../types';
import { admitPatientElseWhere, fetchTransferWards } from '../admissions.resource';
import styles from './adt-workspace.scss';

export interface TransferWorkspaceProps {
  patientUuid: string;
  patientName?: string;
  currentBedNumber?: string;
  /** The ward the patient is in now: the request is recorded there, and it is left out of the destinations. */
  wardLocationUuid: string;
  /** Called after the request is saved, e.g. to refresh the admissions lists. */
  onSaved?: () => void;
}

/**
 * Requests a transfer to another ward of the same facility. The request is an "Admit to Hospital" disposition with
 * the destination's location id in ADMISSION LOCATION, because that is what the ETL admission-requests list reads.
 * The receiving ward admits the patient from its Admission Requests tab; assigning the new bed releases the old one.
 */
const TransferWorkspace: React.FC<Workspace2DefinitionProps<TransferWorkspaceProps, object, object>> = ({
  closeWorkspace,
  workspaceProps,
}) => {
  const { patientUuid, patientName, currentBedNumber, wardLocationUuid, onSaved } = workspaceProps;
  const [wards, setWards] = useState<TransferWard[]>([]);
  const [isLoadingWards, setIsLoadingWards] = useState(true);
  const [wardsError, setWardsError] = useState<string | null>(null);
  const [selectedWard, setSelectedWard] = useState<TransferWard | null>(null);
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const session = useSession();
  const facilityUuid = session?.sessionLocation?.uuid;
  const { adt } = useConfig<ConfigObject>();
  const { activeVisit, isLoading: isVisitLoading } = useVisit(patientUuid);

  useEffect(() => {
    if (!facilityUuid) {
      return;
    }
    let cancelled = false;
    setIsLoadingWards(true);
    fetchTransferWards(facilityUuid, adt.wardLocationTag)
      .then((results) => {
        if (!cancelled) {
          setWards(results);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setWardsError(error?.message ?? 'Could not load wards');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingWards(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [facilityUuid, adt.wardLocationTag]);

  const wardOptions = useMemo(() => wards.filter((w) => w.uuid !== wardLocationUuid), [wards, wardLocationUuid]);
  const canSubmit = !!selectedWard && !!reason.trim() && !!activeVisit?.uuid && !isSubmitting;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }

    const payload: TransferPatientDto = {
      patient: patientUuid,
      encounterType: { uuid: adt.encounterTypes.transferRequest },
      location: wardLocationUuid,
      visit: activeVisit.uuid,
      obs: [
        {
          concept: adt.concepts.dispositionConstruct,
          groupMembers: [
            { concept: adt.concepts.patientDisposition, value: adt.concepts.admitToHospital },
            // The ETL joins this obs's value_text to location.location_id, so it must be the numeric id, not the uuid.
            { concept: adt.concepts.admissionLocation, value: String(selectedWard.locationId) },
            { concept: adt.concepts.clinicalNotes, value: reason.trim() },
          ],
        },
      ],
    };

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await admitPatientElseWhere(payload);
      showSnackbar({
        kind: 'success',
        title: 'Transfer request sent',
        subtitle: `${selectedWard.display} will see the patient in its Admission Requests`,
      });
      onSaved?.();
      await closeWorkspace({ discardUnsavedChanges: true });
    } catch (error) {
      setSubmitError(error?.responseBody?.error?.message ?? error?.message ?? 'Patient transfer request failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDirty = (!!selectedWard || !!reason.trim()) && !isSubmitting;

  return (
    <Workspace2 title="Transfer to another ward" hasUnsavedChanges={isDirty}>
      <Form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.body}>
          {patientName || currentBedNumber ? (
            <p className={styles.summary}>
              {patientName}
              {currentBedNumber ? ` · Bed ${currentBedNumber}` : ''}
            </p>
          ) : null}
          {!isVisitLoading && !activeVisit ? (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="No active visit"
              subtitle="A transfer request needs the patient's active inpatient visit."
            />
          ) : null}
          {isLoadingWards ? (
            <InlineLoading description="Loading wards…" />
          ) : wardsError ? (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="Could not load wards"
              subtitle={wardsError}
            />
          ) : wardOptions.length === 0 ? (
            <InlineNotification
              kind="warning"
              lowContrast
              hideCloseButton
              title="No other wards"
              subtitle="There are no other wards at this facility to transfer to."
            />
          ) : (
            <ComboBox
              id="transfer-ward"
              className={styles.field}
              items={wardOptions}
              itemToString={(item: TransferWard) => (item ? item.display : '')}
              onChange={({ selectedItem }) => setSelectedWard(selectedItem ?? null)}
              titleText="Transfer to ward"
            />
          )}
          <TextArea
            id="transfer-reason"
            className={styles.field}
            enableCounter
            labelText="Transfer reason"
            maxCount={500}
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {submitError ? (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="Transfer request failed"
              subtitle={submitError}
            />
          ) : null}
        </div>
        <ButtonSet className={styles.buttonSet}>
          <Button kind="secondary" onClick={() => void closeWorkspace()}>
            Cancel
          </Button>
          <Button kind="primary" type="submit" disabled={!canSubmit}>
            {isSubmitting ? 'Sending…' : 'Send transfer request'}
          </Button>
        </ButtonSet>
      </Form>
    </Workspace2>
  );
};

export default TransferWorkspace;
