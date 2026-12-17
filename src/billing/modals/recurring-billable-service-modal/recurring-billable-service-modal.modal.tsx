import React, { useEffect, useMemo, useState } from "react";
import {
    Button,
    Checkbox,
    InlineNotification,
    NumberInput,
    Select,
    SelectItem,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@carbon/react";
import { showSnackbar, useConfig, useSession } from "@openmrs/esm-framework";
import dayjs from "dayjs";
import {
    useRecurringBillableService,
    addRecurringBillableServiceToBill,
    createRecurringConsultationOrder,
    linkRecurringBillOrder,
} from "./recurring-billable-service-modal.resource";
import { useTranslation } from "react-i18next";
import { ConfigObject } from "src/config-schema";
import { useProviderClaimPreview } from '../../billing-claims.resource';
import { usePreExistingIntervention } from '../../../claims/claims.resource';
import { type RecurringIntervention } from './recurring-billable-service.types';
import { isShaPaymentModeUuid } from '../../../registry/insurance-payment-mode.util';
import styles from './recurring-billable-service-modal.scss';

export interface RecurringBillableServiceProps {
    billUuid: string;
    patientUuid: string;
    visitUuid: string;
    locationUuid: string;
    consentToken: string;
    preferredInterventionCode?: string;
    existingInterventionLines?: Array<{ lineItemUuid: string; interventionCode: string }>;
    admissionDate?: string;
    dischargeDate?: string;
    defaultPaymentModeName?: string;
    alreadyBilledServiceNames?: string[];
    onSuccess?: () => void;
}

interface RecurringBillableServiceModalProps extends RecurringBillableServiceProps {
    closeModal: (saved?: boolean) => void;
    onDirtyChange?: (dirty: boolean) => void;
}

const RecurringBillableServiceModal: React.FC<RecurringBillableServiceModalProps> = ({
    closeModal,
    billUuid,
    patientUuid,
    visitUuid,
    locationUuid,
    consentToken,
    preferredInterventionCode,
    existingInterventionLines = [],
    admissionDate,
    dischargeDate,
    defaultPaymentModeName,
    alreadyBilledServiceNames = [],
    onSuccess,
    onDirtyChange,
}) => {
    const { t } = useTranslation();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submissionError, setSubmissionError] = useState('');
    const [selectedInterventionId, setSelectedInterventionId] = useState('');
    const [selections, setSelections] = useState<Record<string, { priceUuid: string; quantity: number; selected: boolean }>>({});
    useEffect(() => {
        onDirtyChange?.(isSubmitting || Object.values(selections).some((selection) => selection.selected));
    }, [isSubmitting, selections, onDirtyChange]);
    const {
        recurringBillableServiceTypeUuid,
        orderEncounterTypeUuid,
        outPatientCareSettingUuid,
        cashConsulationConceptUuid,
        shaConsulationConceptUuid,
        cashConsultationOrderTypeUuid,
        shaConsultationOrderTypeUuid,
        shaPaymentModes,
    } = useConfig<ConfigObject>();
    const { currentProvider } = useSession();
    const { isLoading, billableservices } = useRecurringBillableService(recurringBillableServiceTypeUuid);
    const { claimVisit, error: claimError, isLoading: isClaimLoading } = useProviderClaimPreview(consentToken, locationUuid);
    const { preExistingInterventions, error: billOrderError, isLoadingPreExistingIntervention } = usePreExistingIntervention(patientUuid);
    const claimResponseError = claimVisit as (typeof claimVisit & { error?: string; message?: string }) | undefined;
    const claimApiError = claimResponseError?.error ? claimResponseError.message || claimResponseError.error : '';
    const claimToken = claimVisit?.authorization_code?.trim();
    const hasMismatchedClaim = Boolean(claimVisit && !claimApiError && (!claimToken || claimToken !== consentToken?.trim()));
    const interventions = hasMismatchedClaim ? [] : claimVisit?.interventions ?? [];
    const availableInterventions: RecurringIntervention[] = interventions.filter(
        (intervention) => intervention.intervention_code?.trim() &&
            intervention.sub_benefit_code?.trim(),
    );
    const matchedBillOrders = (preExistingInterventions ?? []).filter((order) =>
        order.patient_uuid === patientUuid &&
        Boolean(consentToken?.trim()) &&
        order.consent_token?.trim() === consentToken.trim() &&
        Boolean(order.sub_benefit_code?.trim()) &&
        existingInterventionLines.some((line) =>
            line.lineItemUuid === order.line_item_uuid &&
            line.interventionCode?.trim() === order.intervention_code?.trim(),
        ),
    );
    for (const order of matchedBillOrders) {
        if (!availableInterventions.some((intervention) =>
            intervention.intervention_code === order.intervention_code &&
            intervention.sub_benefit_code === order.sub_benefit_code,
        )) {
            availableInterventions.push({
                id: `bill-order-${order.id}`,
                intervention_code: order.intervention_code,
                intervention_name: order.intervention_code,
                sub_benefit_code: order.sub_benefit_code,
                needs_preauth: order.requires_preauth,
                normal_preauth: order.normal_preauth,
                elective_preauth: order.elective_preauth,
                applicable_document_types: Array.isArray(order.applicable_document_types) ? order.applicable_document_types : undefined,
                required_preauth_document_types: order.required_preauth_document_types,
            });
        }
    }
    const interventionsLoading = !availableInterventions.length && (isClaimLoading || isLoadingPreExistingIntervention);
    const interventionLoadError = !availableInterventions.length && (claimError || claimApiError || billOrderError || hasMismatchedClaim);
    const matchingPreferredInterventions = availableInterventions.filter((intervention) =>
        intervention.intervention_code === preferredInterventionCode,
    );
    const defaultIntervention = matchingPreferredInterventions.length === 1
        ? matchingPreferredInterventions[0]
        : availableInterventions.length === 1 ? availableInterventions[0] : undefined;
    const selectedIntervention = availableInterventions.find((intervention) =>
        intervention.id === (selectedInterventionId || defaultIntervention?.id),
    );
    const inpatientDays = useMemo(() => {
        if (!admissionDate) {
            return 1;
        }
        const admission = dayjs(admissionDate).startOf('day');
        const discharge = (dischargeDate ? dayjs(dischargeDate) : dayjs()).startOf('day');
        if (!admission.isValid() || !discharge.isValid() || discharge.isBefore(admission)) {
            return 1;
        }
        return discharge.diff(admission, 'day') + 1;
    }, [admissionDate, dischargeDate]);

    const getDefaultPriceUuid = (service: NonNullable<typeof billableservices>[number]) => {
        const paymentModeName = defaultPaymentModeName?.trim().toLowerCase();
        if (!paymentModeName) {
            return '';
        }
        return (
            service.servicePrices?.find((price) => price.paymentMode?.name?.trim().toLowerCase() === paymentModeName)
                ?.uuid ?? ''
        );
    };

    const alreadyBilledServiceNameSet = useMemo(
        () => new Set(alreadyBilledServiceNames.map((name) => name.trim().toLowerCase()).filter(Boolean)),
        [alreadyBilledServiceNames],
    );

    const isServiceAlreadyBilled = (service: NonNullable<typeof billableservices>[number]) => {
        const serviceName = (service.name || service.display || '').trim().toLowerCase();
        return alreadyBilledServiceNameSet.has(serviceName);
    };
    const availableBillableServices = (billableservices ?? []).filter((service) => !isServiceAlreadyBilled(service));
    const selectedServices = availableBillableServices.flatMap((service) => {
        const selection = selections[service.uuid];
        const priceUuid = selection?.priceUuid || getDefaultPriceUuid(service);
        const quantity = selection?.quantity ?? inpatientDays;
        const price = service.servicePrices?.find((servicePrice) => servicePrice.uuid === priceUuid);

        return selection?.selected && price && Number.isFinite(Number(price.price)) && Number.isInteger(quantity) && quantity > 0
            ? [{ serviceUuid: service.uuid, serviceName: service.name || service.display, conceptUuid: service.concept?.uuid, priceUuid, price: Number(price.price), paymentModeUuid: price.paymentMode?.uuid, quantity }]
            : [];
    });

    const handlePaymentModeChange = (serviceUuid: string, priceUuid: string) => {
        setSelections((current) => ({
            ...current,
            [serviceUuid]: {
                priceUuid,
                quantity: current[serviceUuid]?.quantity ?? inpatientDays,
                selected: current[serviceUuid]?.selected ?? false,
            },
        }));
    };

    const handleQuantityChange = (serviceUuid: string, quantity: number) => {
        setSelections((current) => ({
            ...current,
            [serviceUuid]: {
                priceUuid: current[serviceUuid]?.priceUuid ?? '',
                quantity,
                selected: current[serviceUuid]?.selected ?? false,
            },
        }));
    };

    const handleServiceSelectionChange = (serviceUuid: string, selected: boolean, defaultPriceUuid: string) => {
        setSelections((current) => ({
            ...current,
            [serviceUuid]: {
                priceUuid: current[serviceUuid]?.priceUuid || defaultPriceUuid,
                quantity: current[serviceUuid]?.quantity ?? inpatientDays,
                selected,
            },
        }));
    };

    const handleSubmit = async () => {
        if (isSubmitting || submissionError || interventionsLoading || interventionLoadError || !billUuid || !patientUuid || !visitUuid || !locationUuid ||
            !consentToken || !selectedIntervention || !currentProvider?.uuid || !orderEncounterTypeUuid ||
            !outPatientCareSettingUuid || selectedServices.length === 0) {
            showSnackbar({
                title: t('recurringBillingMissingInterventionDetails', 'Select a service and an intervention; verify visit and order configuration.'),
                kind: 'warning',
            });
            return;
        }
        const servicesWithOrderSettings = selectedServices.map((service) => {
            const isSha = isShaPaymentModeUuid(service.paymentModeUuid, shaPaymentModes);
            return {
                ...service,
                conceptUuid: service.conceptUuid?.trim() || (isSha ? shaConsulationConceptUuid : cashConsulationConceptUuid)?.trim(),
                orderTypeUuid: isSha ? shaConsultationOrderTypeUuid : cashConsultationOrderTypeUuid,
            };
        });
        if (servicesWithOrderSettings.some((service) => !service.conceptUuid)) {
            showSnackbar({ title: t('missingRecurringServiceConcept', 'A selected recurring service has no order concept, and the consultation fallback is not configured.'), kind: 'error' });
            return;
        }
        if (servicesWithOrderSettings.some((service) => !service.orderTypeUuid?.trim())) {
            showSnackbar({ title: t('missingConsultationOrderType', 'The consultation order type is not configured for a selected payment mode.'), kind: 'error' });
            return;
        }
        setIsSubmitting(true);
        let currentService = '';
        let currentStage = '';
        let currentOrderNumber = '';
        let currentLineItemUuid = '';
        let completedCount = 0;
        try {
            for (const service of servicesWithOrderSettings) {
                currentService = service.serviceName;
            currentOrderNumber = '';
            currentLineItemUuid = '';
                currentStage = 'order';
            currentOrderNumber = await createRecurringConsultationOrder({
                    patientUuid,
                    visitUuid,
                    locationUuid,
                    providerUuid: currentProvider.uuid,
                    encounterTypeUuid: orderEncounterTypeUuid,
                    careSettingUuid: outPatientCareSettingUuid,
                    conceptUuid: service.conceptUuid,
                    orderTypeUuid: service.orderTypeUuid,
                });
                currentStage = 'bill line item';
                const lineItem = await addRecurringBillableServiceToBill(billUuid, service.priceUuid, service.quantity, service.price);
                if (!lineItem?.data?.uuid) {
                    throw new Error('The bill line item response did not contain a UUID.');
                }
                currentLineItemUuid = lineItem.data.uuid;
                currentStage = 'bill-order link';
                await linkRecurringBillOrder({
                    billUuid,
                    patientUuid,
                    orderNumber: currentOrderNumber,
                    lineItemUuid: currentLineItemUuid,
                    consentToken,
                    intervention: selectedIntervention,
                });
                completedCount += 1;
            }
            showSnackbar({
                title: t('recurringBillableServicesAdded', 'Recurring services added to bill'),
                kind: 'success',
            });
            onSuccess?.();
            closeModal(true);
        } catch (error) {
            const message = t(
                'recurringBillingPartialFailure',
                'Could not complete {{service}} at the {{stage}} step. {{count}} service(s) completed. Orders or bill items may have been created; check and reconcile before retrying.',
                { service: currentService, stage: currentStage, count: completedCount },
            );
            const details = [
                `Bill: ${billUuid}`,
                currentOrderNumber && `Order: ${currentOrderNumber}`,
                currentLineItemUuid && `Line item: ${currentLineItemUuid}`,
                error instanceof Error && error.message,
            ].filter(Boolean).join(' · ');
            setSubmissionError(`${message} ${details}`);
            onSuccess?.();
            showSnackbar({
                title: t('recurringBillableServicesAddError', 'Unable to add recurring services'),
                subtitle: message,
                kind: 'error',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className={styles.workspaceContent}>
            <div className={styles.workspaceBody}>
                {submissionError && <InlineNotification kind="error" title={t('recurringBillableServicesAddError', 'Unable to add recurring services')} subtitle={submissionError} hideCloseButton />}
                {interventionsLoading && <p>{t('loadingInterventions', 'Loading claim interventions…')}</p>}
                {!interventionsLoading && (!consentToken?.trim() || interventionLoadError) && (
                    <InlineNotification
                        kind="error"
                        title={t('unableToLoadClaimInterventions', 'Unable to load interventions for this visit')}
                        subtitle={claimApiError || t('unableToLoadClaimInterventionsDetail', 'Check the visit consent token and try again.')}
                        hideCloseButton
                    />
                )}
                {!interventionsLoading && consentToken?.trim() && !interventionLoadError && !availableInterventions.length && (
                    <InlineNotification
                        kind="warning"
                        title={t('noRecurringIntervention', 'No intervention available')}
                        subtitle={t('noRecurringInterventionDetail', 'An intervention with a sub-benefit is required before recurring services can be billed.')}
                        hideCloseButton
                    />
                )}
                <Select
                    id="recurring-intervention"
                    labelText={t('intervention', 'Intervention')}
                    value={selectedIntervention?.id ?? ''}
                    disabled={isSubmitting || Boolean(submissionError) || interventionsLoading || Boolean(interventionLoadError) || availableInterventions.length === 0}
                    onChange={(event) => setSelectedInterventionId(event.target.value)}
                >
                    <SelectItem value="" text={t('selectIntervention', 'Select an intervention')} />
                    {availableInterventions.map((intervention) => (
                        <SelectItem key={intervention.id} value={intervention.id} text={`${intervention.intervention_code} — ${intervention.intervention_name || intervention.intervention_code} (${intervention.sub_benefit_code})`} />
                    ))}
                </Select>
                {isLoading ? (
                    <p>{t('loadingRecurringBillableServices', 'Loading billable services…')}</p>
                ) : availableBillableServices.length ? (
                    <div className={styles.tableContainer}>
                    <Table aria-label={t('recurringBillableServices', 'Recurring billable services')} size="sm">
                        <TableHead>
                            <TableRow>
                                <TableHeader>{t('serviceName', 'Service name')}</TableHeader>
                                <TableHeader>{t('paymentModeAndPrice', 'Payment mode and price')}</TableHeader>
                                <TableHeader>{t('days', 'Days')}</TableHeader>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {availableBillableServices.map((service) => {
                                const selection = selections[service.uuid];
                                const defaultPriceUuid = getDefaultPriceUuid(service);
                                const selectedPriceUuid = selection?.priceUuid || defaultPriceUuid;
                                return (
                                    <TableRow key={service.uuid}>
                                        <TableCell>{service.name || service.display}</TableCell>
                                        <TableCell>
                                            <Select
                                                id={`payment-mode-${service.uuid}`}
                                                labelText={t('selectPaymentMode', 'Select payment mode')}
                                                hideLabel
                                                value={selectedPriceUuid}
                                                disabled={isSubmitting || Boolean(submissionError) || Boolean(getDefaultPriceUuid(service))}
                                                onChange={(event) => handlePaymentModeChange(service.uuid, event.target.value)}
                                            >
                                                <SelectItem value="" text={t('selectPaymentMode', 'Select payment mode')} />
                                                {(service.servicePrices ?? []).map((price) => (
                                                    <SelectItem
                                                        key={price.uuid}
                                                        value={price.uuid}
                                                        text={`${price.name} (${price.price})`}
                                                    />
                                                ))}
                                            </Select>
                                        </TableCell>
                                        <TableCell>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                                <NumberInput
                                                    id={`quantity-${service.uuid}`}
                                                    label={t('days', 'Days')}
                                                    hideLabel
                                                    min={1}
                                                    step={1}
                                                    value={selection?.quantity ?? inpatientDays}
                                                    disabled={isSubmitting || Boolean(submissionError) || !selectedPriceUuid || !selection?.selected}
                                                    onChange={(_, state) =>
                                                        handleQuantityChange(service.uuid, Number(state.value))
                                                    }
                                                />
                                                <Checkbox
                                                    id={`bill-service-${service.uuid}`}
                                                    labelText={t('billService', 'Bill')}
                                                    checked={selection?.selected ?? false}
                                                    disabled={isSubmitting || Boolean(submissionError) || !selectedPriceUuid}
                                                    onChange={(_, { checked }) =>
                                                        handleServiceSelectionChange(service.uuid, checked, defaultPriceUuid)
                                                    }
                                                />
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                    </div>
                ) : (
                    <p>
                        {billableservices?.length
                            ? t('noUnbilledRecurringBillableServices', 'All recurring services have already been billed.')
                            : t('noRecurringBillableServices', 'No recurring billable services are available.')}
                    </p>
                )}
            </div>
            <div className={styles.workspaceFooter}>
                <Button kind="secondary" onClick={() => closeModal()} disabled={isSubmitting}>
                    {t('discard', 'Discard')}
                </Button>
                <Button
                    type="button"
                    onClick={handleSubmit}
                    disabled={isSubmitting || Boolean(submissionError) || isLoading || interventionsLoading || Boolean(interventionLoadError) || !selectedIntervention || selectedServices.length === 0}
                >
                    {t('addBillItems', 'Add bill items')}
                </Button>
            </div>
        </div>
    )
}

export default RecurringBillableServiceModal;