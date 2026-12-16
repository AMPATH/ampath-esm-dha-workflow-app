import { openmrsFetch, restBaseUrl, useSession } from "@openmrs/esm-framework";
import useSWR from "swr";
import { type BillableService } from "./recurring-billable-service.types";

export const addRecurringBillableServiceToBill = (billUuid: string, priceUuid: string, quantity: number) => {
    const url = `${restBaseUrl}/billing/bill/${billUuid}/lineItem`;
    return openmrsFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceUuid, quantity }),
    });
};

export const useRecurringBillableService = (serviceTypeUuid: string) => {
    const { sessionLocation } = useSession();
    const customRepresentation = 'custom:(uuid,display,name,serviceType:(uuid,display,name:(uuid,display)),servicePrices:(uuid,display,name,price,paymentMode:(uuid,name)))';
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