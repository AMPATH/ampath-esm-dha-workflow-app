import React, { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { useForm, type Resolver } from 'react-hook-form';
import {
  Button,
  ButtonSet,
  Checkbox,
  ComboBox,
  DatePicker,
  DatePickerInput,
  Form,
  InlineLoading,
  InlineNotification,
  Select,
  SelectItem,
  TextArea,
  TextInput,
} from '@carbon/react';
import {
  launchWorkspace2,
  showSnackbar,
  useConfig,
  usePatient,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
import { type DischargeFieldKey } from '../config/adt-config.defaults';
import {
  buildDischargeEncounterPayload,
  computeLengthOfStay,
  DATE_FORMAT,
  DISCHARGE_FIELD_KINDS,
  emptyDischargeValues,
  followUpFormsForValues,
  isFieldActive,
  isTargetVisible,
  validateDischarge,
  DISCHARGE_SECTIONS,
  type DischargeFormValues,
  type DischargeSectionItem,
} from './discharge-form.logic';
import {
  fetchVisitForWorkspace,
  saveDischargeEncounter,
  useDischargeContext,
  type DischargeLoadResult,
  type LicensedDoctor,
} from './ward-discharge.resource';
import DiagnosisPicker from './diagnosis-picker.component';
import { openDischargeSummary } from './open-discharge-summary';
import styles from './ward-discharge.scss';

export interface WardDischargeWorkspaceProps {
  patientUuid: string;
  /** Ward the patient is discharged from (the encounter location). */
  locationUuid: string;
  locationDisplay?: string;
  bedNumber?: string;
  /** Called after a successful save, e.g. to refresh the admissions lists. */
  onSaved?: () => void;
}

function initialValues(
  data: DischargeLoadResult,
  config: ConfigObject['wardDischarge'],
  locationUuid: string,
  now: Date,
): DischargeFormValues {
  const values = emptyDischargeValues();
  const { context, savedValues } = data;
  values.dateAdmission = context.admissionDatetime ? dayjs(context.admissionDatetime).format(DATE_FORMAT) : '';
  values.dischargeDate = dayjs(now).format(DATE_FORMAT);
  values.admitToWard = config.wardConceptByLocation.find((m) => m.locationUuid === locationUuid)?.wardConceptUuid ?? '';
  values.doctor = data.sessionDoctorValue;
  values.primaryDiagnoses = data.visitPrimary;
  values.secondaryDiagnoses = data.visitSecondary;

  if (savedValues) {
    Object.entries(savedValues).forEach(([key, value]) => {
      if (value) values[key as DischargeFieldKey] = value;
    });
    values.primaryDiagnoses = data.savedPrimary;
    values.secondaryDiagnoses = data.savedSecondary;
  }
  return values;
}

const WardDischargeWorkspace: React.FC<Workspace2DefinitionProps<WardDischargeWorkspaceProps, object, object>> = ({
  closeWorkspace,
  workspaceProps,
}) => {
  const { patientUuid, locationUuid, locationDisplay, bedNumber, onSaved } = workspaceProps;
  const { wardDischarge: config } = useConfig<ConfigObject>();
  const { patient } = usePatient(patientUuid);
  const { data, error, isLoading } = useDischargeContext(patientUuid, locationUuid);
  const [submitError, setSubmitError] = useState('');
  /**
   * Patient-chart workspaces (drug orders, appointments) chosen to open once the discharge is saved.
   * Opening them while this form is open would close it first: the framework asks to discard the form.
   */
  const [openAfterSave, setOpenAfterSave] = useState<Array<'medicationsLauncher' | 'appointmentsLauncher'>>([]);

  const resolver: Resolver<DischargeFormValues> = async (values) => {
    const errors = validateDischarge(values, config, { now: new Date() });
    if (!Object.keys(errors).length) return { values, errors: {} };
    return {
      values: {},
      errors: Object.fromEntries(
        Object.entries(errors).map(([key, message]) => [key, { type: 'validate', message }]),
      ) as any,
    };
  };

  const form = useForm<DischargeFormValues>({ defaultValues: emptyDischargeValues(), resolver });
  const { formState, handleSubmit, reset, setValue, watch } = form;
  const values = watch();

  const initial = useMemo(
    () => (data ? initialValues(data, config, locationUuid, new Date()) : null),
    [data, config, locationUuid],
  );
  useEffect(() => {
    if (initial) reset(initial);
  }, [initial, reset]);

  /** Read-only fields lock only when the system actually found a value; otherwise the clinician fills them. */
  const locked = useMemo(() => {
    const set = new Set<DischargeFieldKey>();
    if (!initial) return set;
    (Object.keys(config.fields) as Array<DischargeFieldKey>).forEach((key) => {
      if (config.fields[key].mode === 'readonly' && (key === 'lengthOfStay' || initial[key])) set.add(key);
    });
    return set;
  }, [initial, config.fields]);

  const isEdit = Boolean(data?.context.existingEncounter);
  const lengthOfStay = computeLengthOfStay(values.dateAdmission, values.dischargeDate, config.rules);
  const update = (key: keyof DischargeFormValues, value: any) =>
    setValue(key, value, { shouldDirty: true, shouldValidate: formState.isSubmitted });
  const errorOf = (key: string) => (formState.errors as Record<string, { message?: string }>)[key]?.message;

  const launcherWorkspace = (item: 'medicationsLauncher' | 'appointmentsLauncher') =>
    item === 'medicationsLauncher'
      ? config.launchers.medicationsWorkspaceName
      : config.launchers.appointmentsWorkspaceName;

  /** Opens the chosen patient-chart workspaces with the patient and visit they need. */
  const openPatientChartWorkspaces = async (items: Array<'medicationsLauncher' | 'appointmentsLauncher'>) => {
    if (!items.length || !data) return;
    try {
      const visit = await fetchVisitForWorkspace(data.context.visitUuid);
      for (const item of items) {
        await launchWorkspace2(
          launcherWorkspace(item),
          {},
          { patient, patientUuid, visitContext: visit },
          { patient, patientUuid, activeVisit: visit, showPatientBanner: 'always' },
        );
      }
    } catch (e) {
      showSnackbar({
        kind: 'error',
        title: 'Could not open drug orders or appointments',
        subtitle: `${(e as Error)?.message ?? ''} Open them from the patient chart.`.trim(),
      });
    }
  };

  const onSubmit = async (submitted: DischargeFormValues) => {
    if (!data) return;
    setSubmitError('');
    try {
      const { uuid, payload } = buildDischargeEncounterPayload(submitted, { ...data.context, now: new Date() }, config);
      const saved = await saveDischargeEncounter(uuid, payload);
      showSnackbar({
        kind: 'success',
        title: isEdit ? 'Discharge summary updated' : 'Discharge summary saved',
        subtitle: 'The patient now appears under Awaiting Discharge.',
        actionButtonLabel: 'View summary',
        onActionButtonClick: () => openDischargeSummary({ patientUuid, encounterUuid: saved?.uuid ?? uuid }),
      });
      onSaved?.();
      await closeWorkspace({ discardUnsavedChanges: true });

      // Follow-up forms (e.g. death reporting) open only when the triggering answer is new.
      const followUps = followUpFormsForValues(submitted, config.followUpForms).filter(
        (f) => data.savedValues?.[f.whenField] !== submitted[f.whenField as DischargeFieldKey],
      );
      for (const followUp of followUps) {
        await launchWorkspace2(
          'admissions-form-entry',
          { workspaceTitle: followUp.workspaceTitle, formUuid: followUp.formUuid, patientUuid },
          { patient, patientUuid },
        );
      }
      // A follow-up form is a different workspace group; opening the chart workspaces would replace it.
      if (!followUps.length) {
        await openPatientChartWorkspaces(
          openAfterSave.filter(
            (item) => launcherWorkspace(item) && isTargetVisible(item, submitted, config.visibilityRules),
          ),
        );
      }
    } catch (e) {
      const err = e as { responseBody?: { error?: { message?: string } }; message?: string };
      setSubmitError(err?.responseBody?.error?.message ?? err?.message ?? 'The discharge could not be saved.');
    }
  };

  const renderField = (key: DischargeFieldKey) => {
    if (!isFieldActive(key, values, config)) return null;
    const field = config.fields[key];
    const kind = DISCHARGE_FIELD_KINDS[key];
    const id = `ward-discharge-${key}`;
    const label = field.required ? field.label : `${field.label} (optional)`;
    const invalidText = errorOf(key);

    if (locked.has(key)) {
      let display = values[key];
      if (key === 'lengthOfStay')
        display = lengthOfStay === null ? '—' : `${lengthOfStay} day${lengthOfStay === 1 ? '' : 's'}`;
      else if (kind === 'date' && display) display = dayjs(display).format('DD/MM/YYYY');
      else if (kind === 'coded') display = field.answers.find((a) => a.conceptUuid === display)?.label ?? display;
      return (
        <TextInput
          key={key}
          id={id}
          className={styles.field}
          labelText={field.label}
          value={display}
          readOnly
          helperText={
            key === 'lengthOfStay' ? 'Calculated from the admission and discharge dates' : 'From the admission record'
          }
        />
      );
    }

    switch (kind) {
      case 'date': {
        const allowFuture = key === 'rtc' || (key === 'dischargeDate' && config.rules.allowFutureDischarge);
        return (
          <div key={key} className={styles.dateField}>
            <DatePicker
              datePickerType="single"
              dateFormat="d/m/Y"
              maxDate={allowFuture ? undefined : dayjs().format('DD/MM/YYYY')}
              value={values[key] ? dayjs(values[key]).toDate() : undefined}
              onChange={([date]: Array<Date>) => update(key, date ? dayjs(date).format(DATE_FORMAT) : '')}
            >
              <DatePickerInput
                id={id}
                labelText={label}
                placeholder="dd/mm/yyyy"
                invalid={Boolean(invalidText)}
                invalidText={invalidText}
              />
            </DatePicker>
          </div>
        );
      }
      case 'coded':
        return (
          <Select
            key={key}
            id={id}
            className={styles.field}
            labelText={label}
            value={values[key]}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => update(key, e.target.value)}
            invalid={Boolean(invalidText)}
            invalidText={invalidText}
          >
            <SelectItem value="" text="Select" />
            {field.answers.map((a) => (
              <SelectItem key={a.conceptUuid} value={a.conceptUuid} text={a.label} />
            ))}
          </Select>
        );
      case 'doctor': {
        const doctors = data?.doctors ?? [];
        return (
          <ComboBox
            key={key}
            id={id}
            className={styles.field}
            titleText={label}
            items={doctors}
            itemToString={(d: LicensedDoctor | null) => d?.label ?? ''}
            selectedItem={doctors.find((d) => d.value === values.doctor) ?? null}
            onChange={({ selectedItem }: { selectedItem?: LicensedDoctor | null }) =>
              update('doctor', selectedItem?.value ?? '')
            }
            helperText={doctors.length ? 'Licensed providers' : 'The licensed provider list could not be loaded'}
            invalid={Boolean(invalidText)}
            invalidText={invalidText}
          />
        );
      }
      case 'number':
        return (
          <TextInput
            key={key}
            id={id}
            type="number"
            className={styles.field}
            labelText={label}
            value={values[key] || (lengthOfStay ?? '')}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => update(key, e.target.value)}
            invalid={Boolean(invalidText)}
            invalidText={invalidText}
          />
        );
      default:
        return key === 'referralFacility' ? (
          <TextInput
            key={key}
            id={id}
            className={styles.field}
            labelText={label}
            value={values[key]}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => update(key, e.target.value)}
            invalid={Boolean(invalidText)}
            invalidText={invalidText}
          />
        ) : (
          <TextArea
            key={key}
            id={id}
            className={styles.field}
            labelText={label}
            rows={3}
            value={values[key]}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => update(key, e.target.value)}
            invalid={Boolean(invalidText)}
            invalidText={invalidText}
          />
        );
    }
  };

  const renderItem = (item: DischargeSectionItem) => {
    if (item === 'diagnoses') {
      return (
        <React.Fragment key={item}>
          <DiagnosisPicker
            id="ward-discharge-primary-diagnoses"
            label="Primary diagnosis"
            selected={values.primaryDiagnoses}
            onChange={(next) => update('primaryDiagnoses', next)}
            conceptSourceUuid={config.diagnoses.conceptSourceUuid}
            invalidText={errorOf('primaryDiagnoses')}
            helperText={!isEdit && data?.visitPrimary.length ? "Pre-filled from this visit's diagnoses" : undefined}
          />
          <DiagnosisPicker
            id="ward-discharge-secondary-diagnoses"
            label="Secondary diagnosis (optional)"
            selected={values.secondaryDiagnoses}
            onChange={(next) => update('secondaryDiagnoses', next)}
            conceptSourceUuid={config.diagnoses.conceptSourceUuid}
            invalidText={errorOf('secondaryDiagnoses')}
          />
        </React.Fragment>
      );
    }
    if (item === 'medicationsLauncher' || item === 'appointmentsLauncher') {
      if (!launcherWorkspace(item) || !isTargetVisible(item, values, config.visibilityRules)) return null;
      return (
        <Checkbox
          key={item}
          id={`ward-discharge-${item}`}
          labelText={
            item === 'medicationsLauncher'
              ? 'Prescribe discharge drugs after saving'
              : 'Book a follow-up appointment after saving'
          }
          checked={openAfterSave.includes(item)}
          onChange={(_e: React.ChangeEvent<HTMLInputElement>, { checked }: { checked: boolean }) =>
            setOpenAfterSave((prev) => (checked ? [...prev, item] : prev.filter((i) => i !== item)))
          }
        />
      );
    }
    return renderField(item);
  };

  const title = isEdit ? `${config.form.workspaceTitle} (edit)` : config.form.workspaceTitle;

  return (
    <Workspace2 title={title} hasUnsavedChanges={formState.isDirty}>
      <Form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
        <div className={styles.body}>
          {isLoading && <InlineLoading description="Loading admission details…" />}
          {error && (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="Could not load the admission."
              subtitle={(error as Error).message}
            />
          )}
          {data && (
            <>
              <p className={styles.summary}>
                {patient?.name?.[0]?.text ?? ''}
                {locationDisplay ? ` · ${locationDisplay}` : ''}
                {bedNumber ? ` · Bed ${bedNumber}` : ''}
              </p>
              {isEdit && (
                <InlineNotification
                  kind="info"
                  lowContrast
                  hideCloseButton
                  title="A discharge summary already exists for this admission."
                  subtitle={`Recorded ${dayjs(data.context.existingEncounter.encounterDatetime).format('DD/MM/YYYY HH:mm')}. Saving updates it.`}
                />
              )}
              {DISCHARGE_SECTIONS.map((section) => {
                const items = section.fields.map(renderItem).filter(Boolean);
                if (!items.length) return null;
                return (
                  <section key={section.title} className={styles.section}>
                    <h4 className={styles.sectionTitle}>{section.title}</h4>
                    {items}
                  </section>
                );
              })}
              {formState.isSubmitted && Object.keys(formState.errors).length > 0 && (
                <InlineNotification
                  kind="error"
                  lowContrast
                  hideCloseButton
                  title="Some fields need attention."
                  subtitle="Check the highlighted fields above."
                />
              )}
              {submitError && (
                <InlineNotification
                  kind="error"
                  lowContrast
                  hideCloseButton
                  title="The discharge was not saved."
                  subtitle={submitError}
                />
              )}
            </>
          )}
        </div>
        <ButtonSet className={styles.buttonSet}>
          <Button kind="secondary" onClick={() => void closeWorkspace()}>
            Cancel
          </Button>
          <Button kind="primary" type="submit" disabled={!data || formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : isEdit ? 'Update discharge summary' : 'Save discharge summary'}
          </Button>
        </ButtonSet>
      </Form>
    </Workspace2>
  );
};

export default WardDischargeWorkspace;
