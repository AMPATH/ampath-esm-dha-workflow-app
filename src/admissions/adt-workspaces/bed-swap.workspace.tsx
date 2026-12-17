import React, { useMemo, useState } from 'react';
import { Button, ButtonSet, Form, InlineNotification, Select, SelectItem } from '@carbon/react';
import { showSnackbar, useConfig, useVisit, Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
import { type BedLayout, type BedSwapDto } from '../types';
import { assignBedToPatient, bedSwapRequest } from '../admissions.resource';
import styles from './adt-workspace.scss';

export interface BedSwapWorkspaceProps {
  patientUuid: string;
  patientName?: string;
  currentBedNumber?: string;
  /** The ward being viewed: the bed-assignment encounter is recorded there. */
  wardLocationUuid: string;
  /** The ward's bed layout; only its AVAILABLE beds are offered. */
  bedLayouts: BedLayout[];
  /** Called after a successful swap, e.g. to refresh the admissions lists. */
  onSaved?: () => void;
}

const BedSwapWorkspace: React.FC<Workspace2DefinitionProps<BedSwapWorkspaceProps, object, object>> = ({
  closeWorkspace,
  workspaceProps,
}) => {
  const { patientUuid, patientName, currentBedNumber, wardLocationUuid, bedLayouts, onSaved } = workspaceProps;
  const [selectedBedId, setSelectedBedId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { adt } = useConfig<ConfigObject>();
  const { activeVisit, isLoading: isVisitLoading } = useVisit(patientUuid);

  const availableBeds = useMemo(() => (bedLayouts ?? []).filter((bl) => bl.status === 'AVAILABLE'), [bedLayouts]);
  const selectedBed = availableBeds.find((bl) => bl.bedId === selectedBedId);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedBed || !wardLocationUuid) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const payload: BedSwapDto = {
        patient: patientUuid,
        encounterType: { uuid: adt.encounterTypes.bedAssignment },
        location: wardLocationUuid,
        obs: [],
        ...(activeVisit?.uuid ? { visit: activeVisit.uuid } : {}),
      };
      const encounter = await bedSwapRequest(payload);
      if (!encounter?.uuid) {
        throw new Error('Bed assignment encounter was not created');
      }

      // bedmanagement's assignPatientToBed releases the patient's current bed before assigning the new one
      await assignBedToPatient(selectedBed.bedId, { patientUuid, encounterUuid: encounter.uuid });

      showSnackbar({
        kind: 'success',
        title: 'Bed swap successful',
        subtitle: `Patient moved to bed ${selectedBed.bedNumber}`,
      });
      onSaved?.();
      await closeWorkspace({ discardUnsavedChanges: true });
    } catch (error) {
      setSubmitError(error?.responseBody?.error?.message ?? error?.message ?? 'Bed swap failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBedChange = (value: string) => {
    const bedId = parseInt(value, 10);
    setSelectedBedId(Number.isNaN(bedId) ? null : bedId);
  };

  return (
    <Workspace2 title="Bed swap" hasUnsavedChanges={selectedBedId !== null && !isSubmitting}>
      <Form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.body}>
          {patientName || currentBedNumber ? (
            <p className={styles.summary}>
              {patientName}
              {currentBedNumber ? ` · Current bed ${currentBedNumber}` : ''}
            </p>
          ) : null}
          {availableBeds.length === 0 ? (
            <InlineNotification
              kind="warning"
              lowContrast
              hideCloseButton
              title="No available beds"
              subtitle="There are no free beds in this ward to move the patient to."
            />
          ) : (
            <Select
              id="ward-beds"
              className={styles.field}
              labelText="Move patient to bed"
              value={selectedBedId ?? ''}
              onChange={(event) => handleBedChange(event.target.value)}
            >
              <SelectItem value="" text="Select" />
              {availableBeds.map((bl) => (
                <SelectItem key={bl.bedId} value={bl.bedId} text={`${bl.bedNumber} (${bl.status})`} />
              ))}
            </Select>
          )}
          {submitError ? (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="Bed swap failed"
              subtitle={submitError}
            />
          ) : null}
        </div>
        <ButtonSet className={styles.buttonSet}>
          <Button kind="secondary" onClick={() => void closeWorkspace()}>
            Cancel
          </Button>
          <Button kind="primary" type="submit" disabled={!selectedBed || isSubmitting || isVisitLoading}>
            {isSubmitting ? 'Swapping…' : 'Swap bed'}
          </Button>
        </ButtonSet>
      </Form>
    </Workspace2>
  );
};

export default BedSwapWorkspace;
