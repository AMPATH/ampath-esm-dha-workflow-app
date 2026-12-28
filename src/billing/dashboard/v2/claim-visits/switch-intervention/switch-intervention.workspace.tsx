import React, { useMemo, useState } from 'react';
import {
  Button,
  ComboBox,
  DatePicker,
  DatePickerInput,
  Dropdown,
  Form,
  InlineLoading,
  RadioButton,
  RadioButtonGroup,
  SkeletonPlaceholder,
  SkeletonText,
  Tag,
  Toggle,
} from '@carbon/react';
import { ArrowDown, CheckmarkFilled, ErrorFilled, WarningAltFilled } from '@carbon/react/icons';
import {
  showSnackbar,
  useConfig,
  useSession,
  useVisit,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import styles from './switch-intervention.workspace.scss';
import { WorkspaceFrame } from '../../../../../shared/ui/workspace-footer/workspace-footer.component';
import { type SwitchInterventionDto, type VisitIntervention } from '../../types';
import { switchClaimIntervention } from '../../../../billing-claims.resource';
import { useClientSubBenefits, useInterventions } from '../../../../../claims/claims.resource';
import { type ClientSubBenefit, type Intervention } from '../../../../../claims';
import { type ConfigObject } from '../../../../../config-schema';
import { isShaPaymentModeUuid } from '../../../../../registry/insurance-payment-mode.util';
import { type CreateBillDto } from '../../../../../shared/types';
import {
  createOrderBillInHie,
  createPatientBill,
  removePatientBill,
  useBillableItems,
  useCashPoint,
} from '../../../../workspaces/create-order-bill-form-workspace/create-order-bill-form.resource';
import { createSwitchInterventionOrder } from './switch-intervention.resource';
import ConfirmModal from '../../../../../shared/ui/confirm-modal/confirm-modal.component';
import { formatKes, humanize } from '../../shared/table-format';

type ServicePrice = { uuid: string; name: string; price: number; paymentMode?: { uuid: string; name: string } };

interface SwitchInterventionWorkspaceProps {
  consentToken: string;
  currentInterventions: VisitIntervention[];
  patientId?: string;
  patientUuid?: string;
  visitUuid?: string;
  billDate?: string;
  onSwitchSuccess?: () => void;
}

type SwitchInterventionFormProps = SwitchInterventionWorkspaceProps & Pick<Workspace2DefinitionProps, 'closeWorkspace'>;

// A claim intervention is switchable only while its workflow_state is ACTIVE;
// INACTIVE (e.g. already switched out) interventions are hidden.
const isActive = (iv: VisitIntervention) => (iv?.workflow_state ?? '').toUpperCase() === 'ACTIVE';

// Normalize any date-ish value (Carbon's DatePicker Date, or a bill-date string)
// to a full ISO timestamp, so the DTO's bill window is always full ISO.
const toIso = (value?: string | Date): string => {
  if (!value) {
    return '';
  }
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
};

/** One intervention, laid out like a row of the claim's Interventions table. */
const InterventionCard: React.FC<{
  label: string;
  code: string;
  name?: string;
  subBenefit?: string;
  payment?: string;
  needsPreauth?: boolean;
  tone?: 'from' | 'to';
}> = ({ label, code, name, subBenefit, payment, needsPreauth, tone = 'from' }) => (
  <div className={`${styles.ivCard} ${tone === 'to' ? styles.ivCardTo : ''}`}>
    <span className={styles.ivLabel}>{label}</span>
    <span className={styles.ivName}>{name || code}</span>
    <span className={styles.ivMeta}>
      <span className={styles.ivKey}>Code</span> {code}
      {subBenefit ? (
        <>
          <span className={styles.ivKey}>Sub-benefit</span> {subBenefit}
        </>
      ) : null}
    </span>
    {payment || needsPreauth ? (
      <span className={styles.ivTags}>
        {payment ? (
          <Tag size="sm" type="gray">
            {humanize(payment)}
          </Tag>
        ) : null}
        {needsPreauth ? (
          <Tag size="sm" type="magenta">
            Needs preauth
          </Tag>
        ) : null}
      </span>
    ) : null}
  </div>
);

/** A field still loading: its label and box as grey bars. */
const FieldSkeleton: React.FC<{ label: string }> = ({ label }) => (
  <div className={styles.fieldSkeleton} aria-busy="true" aria-label={label}>
    <SkeletonText width="25%" />
    <SkeletonPlaceholder className={styles.skeletonBox} />
  </div>
);

/** Search boxes match what is typed anywhere in the item's text (code or name). */
const matchesTyped = (text: string, inputValue?: string | null) =>
  !inputValue?.trim() || text.toLowerCase().includes(inputValue.trim().toLowerCase());

const SwitchInterventionForm: React.FC<SwitchInterventionFormProps> = ({
  closeWorkspace,
  consentToken,
  currentInterventions,
  patientId,
  patientUuid,
  visitUuid,
  billDate,
  onSwitchSuccess,
}) => {
  const { t } = useTranslation();
  const session = useSession();
  const locationUuid = session.sessionLocation?.uuid;
  const { orderEncounterTypeUuid, outPatientCareSettingUuid, shaInterventionSwitchingUuid, shaPaymentModes } =
    useConfig<ConfigObject>();

  // Step 1 — the intervention being switched FROM.
  const [selectedCurrentCode, setSelectedCurrentCode] = useState<string>(
    (currentInterventions ?? []).find(isActive)?.intervention_code ?? '',
  );
  // Step 2a — the sub-benefit to browse (gates the interventions fetch).
  const [selectedSubBenefitCode, setSelectedSubBenefitCode] = useState<string>('');
  // Step 2b — the intervention being switched TO.
  const [targetCode, setTargetCode] = useState<string>('');

  const [retainBillItems, setRetainBillItems] = useState<boolean>(true);
  const [billFrom, setBillFrom] = useState<string>('');
  const [billTo, setBillTo] = useState<string>('');

  // Step 2b — the service type whose SHA-tariff price becomes the switch's
  // billed amount. Keyed to the currently selected target so a target
  // change starts it over.
  const [selectedServiceUuid, setSelectedServiceUuid] = useState<string>('');

  // The OpenMRS order is created only *after* switchClaimIntervention
  // succeeds — switchCompleted gates the post-switch order-creation step and
  // locks the form against a second submission. The bill item is then
  // created only after the order exists, tied to it via orderNumber.
  const [switchCompleted, setSwitchCompleted] = useState<boolean>(false);
  const [creatingOrder, setCreatingOrder] = useState<boolean>(false);
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [orderError, setOrderError] = useState<string>('');
  const [creatingBillItem, setCreatingBillItem] = useState<boolean>(false);
  const [billItemCreated, setBillItemCreated] = useState<boolean>(false);
  const [billItemError, setBillItemError] = useState<string>('');

  const [showConfirm, setShowConfirm] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const { activeVisit } = useVisit(patientUuid);

  const { lineItems: billableItems } = useBillableItems();
  const { cashPoints } = useCashPoint();
  const selectedBillableItem = useMemo(
    () => (billableItems ?? []).find((item) => item.uuid === selectedServiceUuid),
    [billableItems, selectedServiceUuid],
  );
  const shaPrice = useMemo(
    () =>
      (selectedBillableItem?.servicePrices as ServicePrice[] | undefined)?.find((sp) =>
        isShaPaymentModeUuid(sp.paymentMode?.uuid, shaPaymentModes),
      ),
    [selectedBillableItem, shaPaymentModes],
  );

  // Sub-benefits load once; interventions load lazily only after a sub-benefit
  // is chosen (useInterventions returns a null key until both args are set).
  const { clientSubBenefits, isLoadingClientSubBenefits } = useClientSubBenefits(patientId);
  const { interventions, isLoadingInterventions } = useInterventions(patientId, selectedSubBenefitCode);

  // Only ACTIVE interventions are switchable.
  const activeInterventions = useMemo(() => (currentInterventions ?? []).filter(isActive), [currentInterventions]);
  const currentIntervention = useMemo(
    () => activeInterventions.find((iv) => iv.intervention_code === selectedCurrentCode),
    [activeInterventions, selectedCurrentCode],
  );

  // Candidate targets: interventions in the chosen sub-benefit, minus the source.
  const targetOptions = useMemo(
    () => (interventions ?? []).filter((iv) => iv.code !== selectedCurrentCode),
    [interventions, selectedCurrentCode],
  );
  const target = useMemo(() => targetOptions.find((iv) => iv.code === targetCode), [targetOptions, targetCode]);

  // Create the bill item for the switch. Called only after the OpenMRS order
  // already exists, tying the two together via orderNumber — mirrors
  // create-order-bill-form.workspace.tsx's create-then-link-to-HIE pattern.
  // A failure here never leaves an orphaned order: the order already
  // succeeded, so the user just retries this step alone.
  const attemptCreateBillItem = async (createdOrderNumber: string) => {
    if (!selectedBillableItem || !shaPrice) {
      setBillItemError(t('missingServiceType', 'Select a service type before creating the bill item.'));
      return;
    }
    const cashPointUuid = cashPoints?.[0]?.uuid;
    if (!cashPointUuid || !patientUuid) {
      setBillItemError(
        t('missingBillContext', 'Cash point or patient context unavailable — cannot create the bill item.'),
      );
      return;
    }
    setCreatingBillItem(true);
    setBillItemError('');
    try {
      const billPayload: CreateBillDto = {
        lineItems: [
          {
            quantity: 1,
            priceUuid: shaPrice.uuid,
            status: shaPrice.price === 0 ? 'PAID' : 'PENDING',
          },
        ],
        visit: activeVisit?.uuid ?? '',
        cashPoint: cashPointUuid,
        patient: patientUuid,
        status: 'PENDING',
        payments: [],
      };
      const billResponse = await createPatientBill(billPayload);
      const billUuid = billResponse?.data?.uuid;
      const lineItemUuid = billResponse?.data?.lineItems?.find((li) => li.lineItemOrder === 0)?.uuid;
      if (!billUuid) {
        throw new Error('Bill was created without a uuid');
      }
      try {
        await createOrderBillInHie({
          bill_uuid: billUuid,
          order_no: createdOrderNumber,
          line_item_uuid: lineItemUuid,
          intervention_code: target?.code,
          consent_token: consentToken,
        });
      } catch (hieError) {
        await removePatientBill(billUuid);
        throw hieError;
      }
      setBillItemCreated(true);
      // Refresh again now that the order + bill are actually in place, on
      // top of the earlier refresh right after the switch itself succeeded.
      onSwitchSuccess?.();
      await closeWorkspace({ discardUnsavedChanges: true });
    } catch (error) {
      setBillItemError(
        typeof error === 'string' ? error : ((error as Error)?.message ?? 'Failed to create bill item.'),
      );
      showSnackbar({
        kind: 'error',
        title: t('billItemCreationFailed', 'Bill item creation failed'),
        subtitle: t(
          'billItemCreationFailedSubtitle',
          'The order was already created. Retry creating the bill item below.',
        ),
      });
    } finally {
      setCreatingBillItem(false);
    }
  };

  // Create the OpenMRS order for the switch. Called only after
  // switchClaimIntervention has already succeeded, so a failure here never
  // leaves an orphaned order — the switch itself is already done, and the
  // user can retry just this step.
  const attemptCreateOrder = async () => {
    if (!patientUuid || !visitUuid || !locationUuid) {
      setOrderError(t('missingOrderContext', 'Patient or visit context unavailable — cannot create an order.'));
      return;
    }
    setCreatingOrder(true);
    setOrderError('');
    try {
      const { orderNumber: createdOrderNumber } = await createSwitchInterventionOrder({
        patientUuid,
        visitUuid,
        locationUuid,
        providerUuid: session.currentProvider?.uuid ?? '',
        orderEncounterTypeUuid,
        outPatientCareSettingUuid,
        shaInterventionSwitchingUuid,
      });
      setOrderNumber(createdOrderNumber);
      await attemptCreateBillItem(createdOrderNumber);
    } catch (error) {
      setOrderError(typeof error === 'string' ? error : ((error as Error)?.message ?? 'Failed to create order.'));
      showSnackbar({
        kind: 'error',
        title: t('orderCreationFailed', 'Order creation failed'),
        subtitle: t(
          'orderCreationFailedSubtitle',
          'The intervention switch already succeeded. Retry creating the order below.',
        ),
      });
    } finally {
      setCreatingOrder(false);
    }
  };

  const subBenefitDiffers = Boolean(
    currentIntervention && selectedSubBenefitCode && selectedSubBenefitCode !== currentIntervention.sub_benefit_code,
  );
  const hasUnsavedSelection = Boolean(targetCode) && (!switchCompleted || !orderNumber || !billItemCreated);

  if (!activeInterventions.length) {
    return (
      <Workspace2 title={t('switchIntervention', 'Switch intervention')}>
        <WorkspaceFrame onClose={() => void closeWorkspace()}>
          <div className={styles.emptyState}>
            <p>{t('noInterventionsToSwitch', 'This claim has no active interventions to switch.')}</p>
          </div>
        </WorkspaceFrame>
      </Workspace2>
    );
  }

  // Clears the service-type selection and any switch/order/bill progress so
  // nothing from a previous target carries into a switch for a different one.
  const resetOrderState = () => {
    setSelectedServiceUuid('');
    setSwitchCompleted(false);
    setOrderNumber('');
    setOrderError('');
    setBillItemCreated(false);
    setBillItemError('');
  };

  const pickCurrent = (code: string) => {
    setSelectedCurrentCode(code);
    setTargetCode('');
    setShowConfirm(false);
    resetOrderState();
  };

  const pickSubBenefit = (code: string) => {
    setSelectedSubBenefitCode(code);
    setTargetCode('');
    setShowConfirm(false);
    resetOrderState();
  };

  const pickTarget = (code: string) => {
    setTargetCode(code);
    setShowConfirm(false);
    resetOrderState();
  };

  const confirmSwitch = async () => {
    if (!currentIntervention || !target || !locationUuid || !shaPrice) {
      return;
    }
    setSubmitting(true);
    // Bill window is always full ISO. When not retaining, the endpoint still
    // needs one — default it to the bill's creation date through now.
    const now = new Date().toISOString();
    const dto: SwitchInterventionDto = {
      consentToken,
      existingInterventionCode: currentIntervention.intervention_code,
      newInterventionCode: target.code,
      retainBillItems,
      billFrom: retainBillItems ? billFrom : toIso(billDate) || now,
      billTo: retainBillItems ? billTo : now,
      locationUuid,
      billedAmount: String(shaPrice.price),
    };
    try {
      await switchClaimIntervention(dto);
      setSwitchCompleted(true);
      showSnackbar({
        kind: 'success',
        title: t('interventionSwitched', 'Intervention switched'),
        subtitle: t('interventionSwitchedSubtitle', 'Switched {{from}} → {{to}}.', {
          from: currentIntervention.intervention_code,
          to: target.code,
        }),
      });
      onSwitchSuccess?.();
      // The switch succeeded before any order exists, so nothing is orphaned
      // if the order-creation step below fails — the user just retries it.
      await attemptCreateOrder();
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: t('switchInterventionFailed', 'Switch failed'),
        subtitle: typeof error === 'string' ? error : (error as Error)?.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const stepIcon = (state: 'done' | 'busy' | 'error' | 'waiting') =>
    state === 'done' ? (
      <CheckmarkFilled size={16} className={styles.stepDone} aria-hidden />
    ) : state === 'error' ? (
      <ErrorFilled size={16} className={styles.stepError} aria-hidden />
    ) : state === 'busy' ? (
      <InlineLoading className={styles.stepBusy} />
    ) : (
      <span className={styles.stepWaiting} aria-hidden />
    );
  const orderState = orderNumber ? 'done' : creatingOrder ? 'busy' : orderError ? 'error' : 'waiting';
  const billState = billItemCreated ? 'done' : creatingBillItem ? 'busy' : billItemError ? 'error' : 'waiting';

  return (
    <Workspace2 title={t('switchIntervention', 'Switch intervention')} hasUnsavedChanges={hasUnsavedSelection}>
      <WorkspaceFrame
        closeLabel={t('cancel', 'Cancel')}
        onClose={() => !submitting && void closeWorkspace()}
        actions={
          <Button
            kind="primary"
            size="sm"
            onClick={() => setShowConfirm(true)}
            disabled={!targetCode || !shaPrice || submitting || showConfirm || switchCompleted}
          >
            {t('switchIntervention', 'Switch intervention')}
          </Button>
        }
      >
        <Form className={styles.form} onSubmit={(e) => e.preventDefault()}>
          <div className={styles.body}>
            {/* 1 — the intervention being switched out */}
            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <h5>{t('currentIntervention', 'Current intervention')}</h5>
              </div>
              {activeInterventions.length > 1 ? (
                <RadioButtonGroup
                  legendText={t('whichToSwitch', 'Which intervention do you want to switch?')}
                  name="current-intervention"
                  orientation="vertical"
                  valueSelected={selectedCurrentCode}
                  onChange={(value) => pickCurrent(value as string)}
                >
                  {activeInterventions.map((iv) => (
                    <RadioButton
                      key={iv.intervention_code}
                      id={`cur-${iv.intervention_code}`}
                      value={iv.intervention_code}
                      labelText={`${iv.intervention_code} · ${iv.intervention_name}`}
                    />
                  ))}
                </RadioButtonGroup>
              ) : null}
              {currentIntervention ? (
                <InterventionCard
                  label={t('switchingFrom', 'Switching from')}
                  code={currentIntervention.intervention_code}
                  name={currentIntervention.intervention_name}
                  subBenefit={currentIntervention.sub_benefit_code}
                  payment={currentIntervention.intervention_payment_mechanism}
                  needsPreauth={currentIntervention.needs_preauth}
                />
              ) : null}
            </section>

            {/* 2 — sub-benefit, then the intervention to switch to */}
            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <h5>{t('switchTo', 'Switch to')}</h5>
                <span className={styles.sectionHint}>
                  {t('pickSubBenefitFirst', 'Choose a sub-benefit, then one of its interventions')}
                </span>
              </div>

              {!patientId ? (
                <p className={styles.hintBad}>
                  {t('missingPatientId', "The patient's CR number is missing, so interventions can't be loaded.")}
                </p>
              ) : (
                <>
                  {isLoadingClientSubBenefits ? (
                    <FieldSkeleton label={t('loadingSubBenefits', 'Loading sub-benefits')} />
                  ) : (
                    <Dropdown
                      id="sub-benefit"
                      size="sm"
                      className={styles.wrapList}
                      titleText={t('subBenefit', 'Sub-benefit')}
                      label={t('selectSubBenefit', 'Select a sub-benefit')}
                      items={clientSubBenefits ?? []}
                      itemToString={(item) =>
                        item ? `${(item as ClientSubBenefit).name} (${(item as ClientSubBenefit).code})` : ''
                      }
                      selectedItem={(clientSubBenefits ?? []).find((sb) => sb.code === selectedSubBenefitCode) ?? null}
                      onChange={({ selectedItem }) => pickSubBenefit((selectedItem as ClientSubBenefit)?.code ?? '')}
                    />
                  )}

                  {selectedSubBenefitCode ? (
                    isLoadingInterventions ? (
                      <FieldSkeleton label={t('loadingInterventions', 'Loading interventions')} />
                    ) : targetOptions.length === 0 ? (
                      <p className={styles.hintBad}>
                        {t('noInterventionsInSubBenefit', 'No other interventions in this sub-benefit.')}
                      </p>
                    ) : (
                      <ComboBox
                        id="target-intervention"
                        size="sm"
                        className={styles.wrapList}
                        titleText={t('targetIntervention', 'Intervention')}
                        placeholder={t('searchIntervention', 'Search by code or name')}
                        items={targetOptions}
                        itemToString={(item) =>
                          item ? `${(item as Intervention).code} · ${(item as Intervention).name}` : ''
                        }
                        shouldFilterItem={({ item, inputValue }) =>
                          // Once chosen, the box shows the full label: list everything again then
                          (target && inputValue === `${target.code} · ${target.name}`) ||
                          matchesTyped(`${(item as Intervention).code} ${(item as Intervention).name}`, inputValue)
                        }
                        selectedItem={target ?? null}
                        onChange={({ selectedItem }) => pickTarget((selectedItem as Intervention)?.code ?? '')}
                      />
                    )
                  ) : null}
                </>
              )}

              {target ? (
                <InterventionCard
                  tone="to"
                  label={t('switchingTo', 'Switching to')}
                  code={target.code}
                  name={target.name}
                  subBenefit={selectedSubBenefitCode}
                  payment={target.paymentMechanism}
                  needsPreauth={target.needsPreauth}
                />
              ) : null}
            </section>

            {/* 3 — the service whose SHA tariff becomes the switch's billed amount */}
            {target && !switchCompleted ? (
              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h5>{t('billing', 'Billing')}</h5>
                  <span className={styles.sectionHint}>{t('billingHint', 'Billed at the service’s SHA tariff')}</span>
                </div>
                <ComboBox
                  id="service-type"
                  size="sm"
                  className={styles.wrapList}
                  titleText={t('serviceBilled', 'Service billed')}
                  placeholder={t('searchServiceType', 'Search billable services')}
                  items={billableItems ?? []}
                  itemToString={(item) => item?.name ?? ''}
                  shouldFilterItem={({ item, inputValue }) =>
                    inputValue === selectedBillableItem?.name || matchesTyped(item?.name ?? '', inputValue)
                  }
                  selectedItem={selectedBillableItem ?? null}
                  onChange={({ selectedItem }) => setSelectedServiceUuid(selectedItem?.uuid ?? '')}
                  invalid={Boolean(selectedBillableItem && !shaPrice)}
                  invalidText={t('noShaPrice', 'This service has no SHA price. Choose another.')}
                  helperText={
                    selectedBillableItem && shaPrice
                      ? t('shaTariff', 'SHA tariff {{amount}}', { amount: formatKes(shaPrice.price) })
                      : undefined
                  }
                />
              </section>
            ) : null}
          </section>

            {/* 4 — whether the bill items already on the bill carry over */}
            {!switchCompleted ? (
              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h5>{t('billItems', 'Bill items')}</h5>
                </div>
                <Toggle
                  id="retain-bill-items"
                  size="sm"
                  labelText={t('retainBillItems', 'Keep the bill items already on this claim')}
                  labelA={t('no', 'No')}
                  labelB={t('yes', 'Yes')}
                  toggled={retainBillItems}
                  onToggle={(checked) => setRetainBillItems(checked)}
                />
                {retainBillItems ? (
                  <div className={styles.dateRange}>
                    <DatePicker
                      datePickerType="single"
                      dateFormat="Y-m-d"
                      onChange={(dates) => setBillFrom(toIso(dates?.[0]))}
                    >
                      <DatePickerInput
                        id="bill-from"
                        labelText={t('billFrom', 'Bill from')}
                        placeholder="yyyy-mm-dd"
                        size="sm"
                      />
                    </DatePicker>
                    <DatePicker
                      datePickerType="single"
                      dateFormat="Y-m-d"
                      onChange={(dates) => setBillTo(toIso(dates?.[0]))}
                    >
                      <DatePickerInput
                        id="bill-to"
                        labelText={t('billTo', 'Bill to')}
                        placeholder="yyyy-mm-dd"
                        size="sm"
                      />
                    </DatePicker>
                  </div>
                ) : null}
              </section>
            ) : null}

            {/* After the switch: the order, then its bill item. Each failure is retried on its own. */}
            {switchCompleted ? (
              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h5>{t('finishingSwitch', 'Finishing the switch')}</h5>
                </div>
                <ol className={styles.steps}>
                  <li>
                    {stepIcon('done')}
                    <span className={styles.stepText}>{t('interventionSwitched', 'Intervention switched')}</span>
                  </li>
                  <li>
                    {stepIcon(orderState)}
                    <span className={styles.stepText}>
                      {orderNumber
                        ? t('orderCreatedNo', 'Order {{orderNumber}} created', { orderNumber })
                        : creatingOrder
                          ? t('creatingOrder', 'Creating the order…')
                          : t('createOrder', 'Create the order')}
                      {orderError ? <span className={styles.hintBad}>{orderError}</span> : null}
                    </span>
                    {orderError && !creatingOrder ? (
                      <Button kind="tertiary" size="sm" onClick={attemptCreateOrder}>
                        {t('retry', 'Retry')}
                      </Button>
                    ) : null}
                  </li>
                  <li>
                    {stepIcon(billState)}
                    <span className={styles.stepText}>
                      {billItemCreated
                        ? t('billItemCreated', 'Bill item created')
                        : creatingBillItem
                          ? t('creatingBillItem', 'Creating the bill item…')
                          : t('createBillItem', 'Create the bill item')}
                      {billItemError ? <span className={styles.hintBad}>{billItemError}</span> : null}
                    </span>
                    {billItemError && orderNumber && !creatingBillItem ? (
                      <Button kind="tertiary" size="sm" onClick={() => attemptCreateBillItem(orderNumber)}>
                        {t('retry', 'Retry')}
                      </Button>
                    ) : null}
                  </li>
                </ol>
              </section>
            ) : null}
          </div>
        </Form>
      </WorkspaceFrame>

      {/* Confirm in the app's standard popup, as Retire intervention does */}
      {currentIntervention && target ? (
        <ConfirmModal
          open={showConfirm && !switchCompleted}
          label={t('shaClaim', 'SHA claim')}
          title={t('switchIntervention', 'Switch intervention')}
          confirmText={t('confirmSwitch', 'Confirm switch')}
          busyText={t('switching', 'Switching…')}
          busy={submitting}
          onCancel={() => setShowConfirm(false)}
          onConfirm={() => void confirmSwitch()}
        >
          <div className={styles.confirmCards}>
            <InterventionCard
              label={t('from', 'From')}
              code={currentIntervention.intervention_code}
              name={currentIntervention.intervention_name}
              subBenefit={currentIntervention.sub_benefit_code}
            />
            <ArrowDown size={16} className={styles.confirmArrow} aria-hidden />
            <InterventionCard
              tone="to"
              label={t('to', 'To')}
              code={target.code}
              name={target.name}
              subBenefit={selectedSubBenefitCode}
            />
          </div>
          <dl className={styles.confirmFacts}>
            <dt>{t('billedAt', 'Billed at')}</dt>
            <dd>
              {formatKes(shaPrice?.price)} · {selectedBillableItem?.name}
            </dd>
            <dt>{t('billItems', 'Bill items')}</dt>
            <dd>{retainBillItems ? t('kept', 'Kept') : t('notKept', 'Not kept')}</dd>
          </dl>
          {subBenefitDiffers ? (
            <p className={styles.warn}>
              <WarningAltFilled size={16} aria-hidden />
              <span>
                {t('subBenefitChanges', 'Sub-benefit changes from {{from}} to {{to}}.', {
                  from: currentIntervention.sub_benefit_code || '—',
                  to: selectedSubBenefitCode || '—',
                })}
              </span>
            </p>
          ) : null}
          {target.needsPreauth ? (
            <p className={styles.warn}>
              <WarningAltFilled size={16} aria-hidden />
              <span>{t('targetNeedsPreauth', '{{name}} needs a preauth.', { name: target.name })}</span>
            </p>
          ) : null}
        </ConfirmModal>
      ) : null}
    </Workspace2>
  );
};

// Remount the whole form when the workspace is reused for a different claim /
// patient, so no selection, fetched data, or Carbon widget state carries over.
const SwitchInterventionWorkspace: React.FC<Workspace2DefinitionProps<SwitchInterventionWorkspaceProps>> = ({
  workspaceProps,
  closeWorkspace,
}) => {
  const props = workspaceProps ?? ({} as SwitchInterventionWorkspaceProps);
  return (
    <SwitchInterventionForm
      key={`${props.consentToken}::${props.patientId ?? ''}`}
      {...props}
      closeWorkspace={closeWorkspace}
    />
  );
};

export default SwitchInterventionWorkspace;
