import { openmrsFetch, restBaseUrl, useSession } from "@openmrs/esm-framework";
import useSWR from "swr";
import { type BillableService, type RecurringIntervention } from "./recurring-billable-service.types";
import { createOrderEncounter, getOrder } from '../../../shared/services/encounters.resource';
import { createOrderBillInHie } from '../../../shared/services/billing.resource';

export const addRecurringBillableServiceToBill = (billUuid: string, priceUuid: string, quantity: number, price: number) => {
    const url = `${restBaseUrl}/billing/bill/${billUuid}/lineItem`;
    return openmrsFetch<{ uuid: string }>(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceUuid, quantity, status: price === 0 ? 'PAID' : 'PENDING' }),
    });
};

export async function createRecurringConsultationOrder(params: {
    patientUuid: string;
    visitUuid: string;
    locationUuid: string;
    providerUuid: string;
    encounterTypeUuid: string;
    careSettingUuid: string;
    conceptUuid: string;
    orderTypeUuid?: string;
}): Promise<string> {
    const encounter = await createOrderEncounter({
        patient: params.patientUuid,
        location: params.locationUuid,
        encounterType: params.encounterTypeUuid,
        visit: params.visitUuid,
        obs: [],
        orders: [{
            action: 'NEW',
            type: 'order',
            patient: params.patientUuid,
            careSetting: params.careSettingUuid,
            orderer: params.providerUuid,
            concept: params.conceptUuid,
            urgency: 'ROUTINE',
            ...(params.orderTypeUuid ? { orderType: { uuid: params.orderTypeUuid } } : {}),
        }],
    });
    const orderUuid = encounter?.orders?.[0]?.uuid;
    if (!orderUuid) {
        throw new Error('The order encounter did not return an order UUID.');
    }
    let order: Awaited<ReturnType<typeof getOrder>>;
    try {
        order = await getOrder(orderUuid);
    } catch (error) {
        throw new Error(`Order ${orderUuid} was created, but its order number could not be resolved. ${error instanceof Error ? error.message : ''}`);
    }
    if (!order?.orderNumber) {
        throw new Error(`Order ${orderUuid} was created, but its order number could not be resolved.`);
    }
    return order.orderNumber;
}

export function linkRecurringBillOrder(params: {
    billUuid: string;
    patientUuid: string;
    orderNumber: string;
    lineItemUuid: string;
    consentToken: string;
    intervention: RecurringIntervention;
}) {
    const intervention = params.intervention;
    const electivePreauth = Boolean(
        intervention.requires_surgical_preauth || intervention.requires_renal_preauth ||
        intervention.requires_oncology_preauth || intervention.requires_radiology_preauth ||
        intervention.requires_optical_preauth,
    );
    return createOrderBillInHie({
        bill_uuid: params.billUuid,
        patient_uuid: params.patientUuid,
        order_no: params.orderNumber,
        line_item_uuid: params.lineItemUuid,
        consent_token: params.consentToken,
        intervention_code: intervention.intervention_code,
        sub_benefit_code: intervention.sub_benefit_code,
        service_type: 'INPATIENT',
        requires_preauth: Boolean(intervention.needs_preauth),
        normal_preauth: intervention.normal_preauth ?? (Boolean(intervention.needs_preauth) && !electivePreauth),
        elective_preauth: intervention.elective_preauth ?? (Boolean(intervention.needs_preauth) && electivePreauth),
        ...(intervention.applicable_document_types?.length
            ? { applicable_document_types: intervention.applicable_document_types.join(',') }
            : {}),
        ...(Array.isArray(intervention.required_preauth_document_types) && intervention.required_preauth_document_types.length
            ? { required_preauth_document_types: intervention.required_preauth_document_types.join(',') }
            : {}),
    });
}

export const useRecurringBillableService = (serviceTypeUuid: string) => {
    const { sessionLocation } = useSession();
    const customRepresentation = 'custom:(uuid,display,name,concept:(uuid),serviceType:(uuid,display,name:(uuid,display)),servicePrices:(uuid,display,name,price,paymentMode:(uuid,name)))';
    const url = `${restBaseUrl}/billing/billableService?locationUuid=${sessionLocation?.uuid}&serviceType=${serviceTypeUuid}&v=${customRepresentation}`;
    const { data, error, isLoading, isValidating } = useSWR<{
        data: {
            results: Array<BillableService>
        };
    }>(url, openmrsFetch, {
        revalidateOnFocus: false,
        revalidateOnReconnect: false,
        keepPreviousData: true,
    });

    return {
        billableservices: data?.data?.results,
        error,
        isLoading,
        isValidating,
    };
}