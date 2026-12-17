import React, { useMemo, useState } from "react";
import {
    Button,
    Checkbox,
    ModalBody,
    ModalFooter,
    ModalHeader,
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
import { showSnackbar, useConfig } from "@openmrs/esm-framework";
import dayjs from "dayjs";
import {
    useRecurringBillableService,
    addRecurringBillableServiceToBill,
} from "./recurring-billable-service-modal.resource";
import { useTranslation } from "react-i18next";
import { ConfigObject } from "src/config-schema";
import modalStyles from '../../../shared/ui/modal-standard/modal-standard.scss';

interface RecurringBillableServiceModalProps {
    closeModal: () => void;
    billUuid: string;
    admissionDate?: string;
    dischargeDate?: string;
    defaultPaymentModeName?: string;
    alreadyBilledServiceNames?: string[];
    onSuccess?: () => void;
}

const RecurringBillableServiceModal: React.FC<RecurringBillableServiceModalProps> = ({
    closeModal,
    billUuid,
    admissionDate,
    dischargeDate,
    defaultPaymentModeName,
    alreadyBilledServiceNames = [],
    onSuccess,
}) => {
    const { t } = useTranslation();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selections, setSelections] = useState<Record<string, { priceUuid: string; quantity: number; selected: boolean }>>({});
    const { recurringBillableServiceTypeUuid } = useConfig<ConfigObject>();
    const { isLoading, billableservices } = useRecurringBillableService(recurringBillableServiceTypeUuid);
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
        const hasValidPrice = service.servicePrices?.some((price) => price.uuid === priceUuid) ?? false;

        return selection?.selected && hasValidPrice && Number.isInteger(quantity) && quantity > 0
            ? [{ priceUuid, quantity }]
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
        if (!billUuid || selectedServices.length === 0) {
            showSnackbar({
                title: t('selectRecurringBillableService', 'Select a service and payment mode'),
                kind: 'warning',
            });
            return;
        }
        setIsSubmitting(true);
        try {
            // The billing endpoint assigns lineItemOrder as each line item is created.
            // Add sequentially so concurrent requests cannot calculate the same order.
            for (const { priceUuid, quantity } of selectedServices) {
                await addRecurringBillableServiceToBill(billUuid, priceUuid, quantity);
            }
            showSnackbar({
                title: t('recurringBillableServicesAdded', 'Recurring services added to bill'),
                kind: 'success',
            });
            onSuccess?.();
            closeModal();
        } catch (error) {
            showSnackbar({
                title: t('recurringBillableServicesAddError', 'Unable to add recurring services'),
                subtitle: error instanceof Error ? error.message : undefined,
                kind: 'error',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div>
            <ModalHeader closeModal={closeModal} title={t('addItemsToBill', 'Add items to bill')} />
            <ModalBody className={modalStyles.standardModal}>
                {isLoading ? (
                    <p>{t('loadingRecurringBillableServices', 'Loading billable services…')}</p>
                ) : availableBillableServices.length ? (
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
                                                disabled={Boolean(getDefaultPriceUuid(service))}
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
                                                    disabled={!selectedPriceUuid || !selection?.selected}
                                                    onChange={(_, state) =>
                                                        handleQuantityChange(service.uuid, Number(state.value))
                                                    }
                                                />
                                                <Checkbox
                                                    id={`bill-service-${service.uuid}`}
                                                    labelText={t('billService', 'Bill')}
                                                    checked={selection?.selected ?? false}
                                                    disabled={!selectedPriceUuid}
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
                ) : (
                    <p>
                        {billableservices?.length
                            ? t('noUnbilledRecurringBillableServices', 'All recurring services have already been billed.')
                            : t('noRecurringBillableServices', 'No recurring billable services are available.')}
                    </p>
                )}
            </ModalBody>
            <ModalFooter className={modalStyles.standardModal}>
                <Button kind="secondary" onClick={closeModal}>
                    {t('discard', 'Discard')}
                </Button>
                <Button
                    type="button"
                    onClick={handleSubmit}
                    disabled={isSubmitting || isLoading || selectedServices.length === 0}
                >
                    {t('addBillItems', 'Add bill items')}
                </Button>
            </ModalFooter>
        </div>
    )
}

export default RecurringBillableServiceModal;