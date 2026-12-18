import { openmrsFetch, restBaseUrl, useConfig, useVisit } from '@openmrs/esm-framework';
import { type QueueEntry, type Queue, type CreateQueueDto, type QueueRoom, type CreateQueueRoomDto } from '../types/types';
import useSWR from 'swr';
import { useMemo } from 'react';
import { type QueueEntryResult, type RegistrationQueueList } from '../registry/types';
import { getEtlBaseUrl } from '../shared/utils/get-base-url';
import {
  type ServiceQueueDailyPatientListReportResp,
  type ServiceQueueDailyReport,
  type ServiceQueueDailyReportResp,
  type ServiceQueueReportPatientList,
} from '../shared/types';
import { getConsentToken, getPaymentMode } from '../shared/services/claims.resource';
import { type ConfigObject } from '../config-schema';
import { isShaPaymentModeUuid } from '../registry/insurance-payment-mode.util';

export async function getServiceQueueByLocationUuid(
  serviceUuid: string,
  locationUuid: string,
): Promise<QueueEntryResult[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const queueEntryUrl = `${etlBaseUrl}/queue-entry`;
  const params = {
    locationUuid: locationUuid,
    serviceUuid: serviceUuid,
  };
  const queryString = new URLSearchParams(params).toString();
  const response = await openmrsFetch(`${queueEntryUrl}?${queryString}`);
  const result = await response.json();
  return result.data;
}

export async function closeQueueEntry(entryQueueUuid: string): Promise<QueueEntryResult[]> {
  const queueEntryUrl = `${restBaseUrl}/queue-entry/${entryQueueUuid}`;
  const params = {
    endedAt: new Date().toISOString(),
  };
  const response = await openmrsFetch(queueEntryUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  const result = await response.json();
  return result.data;
}

export async function getQueuesByLocationUuid(locationUuid: string): Promise<Queue[]> {
  const queueUrl = `${restBaseUrl}/queue`;
  const params = {
    location: locationUuid,
    v: 'full',
  };
  const queryString = new URLSearchParams(params).toString();
  const response = await openmrsFetch(`${queueUrl}?${queryString}`);
  const result = await response.json();
  return result.results;
}

export async function deleteQueue(queueUuid: string): Promise<any> {
  const queueUrl = `${restBaseUrl}/queue/${queueUuid}?!purge`;
  const response = await openmrsFetch(queueUrl, {
    method: 'DELETE',
  });
  return response;
}

export async function createQueue(createQueueDto: CreateQueueDto): Promise<Queue> {
  const createQueueUrl = `${restBaseUrl}/queue/`;
  const response = await openmrsFetch(createQueueUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(createQueueDto),
  });
  const result = await response.json();
  return result;
}

export async function editQueue(queueUuid: string, editQueueDto: CreateQueueDto): Promise<Queue> {
  const editQueueUrl = `${restBaseUrl}/queue/${queueUuid}`;
  const response = await openmrsFetch(editQueueUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(editQueueDto),
  });
  const result = await response.json();
  return result;
}

export async function getQueueRoomsByLocationUuid(locationUuid: string): Promise<QueueRoom[]> {
  const queueUrl = `${restBaseUrl}/queue-room`;
  const v =
    'custom:(uuid,display,name,description,queue:(uuid,display,location:(uuid,display),service:(uuid,display)))';
  const params = {
    location: locationUuid,
    v: v,
  };
  const queryString = new URLSearchParams(params).toString();
  const response = await openmrsFetch(`${queueUrl}?${queryString}`);
  const result = await response.json();
  return result.results;
}

export async function createQueueRoom(createQueueRoomDto: CreateQueueRoomDto): Promise<QueueRoom> {
  const createQueueUrl = `${restBaseUrl}/queue-room/`;
  const response = await openmrsFetch(createQueueUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(createQueueRoomDto),
  });
  const result = await response.json();
  return result;
}

export async function deleteQueueRoom(queueRoomUuid: string): Promise<any> {
  const queueUrl = `${restBaseUrl}/queue-room/${queueRoomUuid}?!purge`;
  const response = await openmrsFetch(queueUrl, {
    method: 'DELETE',
  });
  return response;
}

export async function editQueueRoom(queueRoomUuid: string, editQueueRoomDto: CreateQueueRoomDto): Promise<QueueRoom> {
  const editQueueUrl = `${restBaseUrl}/queue-room/${queueRoomUuid}`;
  const response = await openmrsFetch(editQueueUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(editQueueRoomDto),
  });
  const result = await response.json();
  return result;
}
export async function getActiveQueueEntryByPatientUuid(patientUuid: string): Promise<QueueEntry[]> {
  const queueUrl = `${restBaseUrl}/queue-entry`;
  const v =
    'custom:(uuid,display,queue,status,patient:(uuid,display,person,identifiers:(uuid,display,identifier,identifierType)),visit:(uuid,display,startDatetime,encounters:(uuid,display,diagnoses,encounterDatetime,encounterType,obs,encounterProviders,voided),attributes:(uuid,display,value,attributeType)),priority,priorityComment,sortWeight,startedAt,endedAt,locationWaitingFor,queueComingFrom,providerWaitingFor,previousQueueEntry)';
  const params = {
    patient: patientUuid,
    v: v,
    isEnded: 'false',
    totalCount: 'true',
  };
  const queryString = new URLSearchParams(params).toString();
  const response = await openmrsFetch(`${queueUrl}?${queryString}`);
  const result = await response.json();
  return result.results;
}

export async function getServiceQueueDailyReport(
  serviceUuid: string,
  locationUuid: string,
): Promise<ServiceQueueDailyReport[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const reportUrl = `${etlBaseUrl}/service-queue-daily-report?serviceUuid=${serviceUuid}&locationUuid=${locationUuid}`;
  const response = await openmrsFetch<ServiceQueueDailyReportResp>(reportUrl);
  const result = await response.json();
  return result.result;
}

export async function getServiceQueueDailyPatientListReport(
  serviceUuid: string,
  locationUuid: string,
): Promise<ServiceQueueReportPatientList[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const reportUrl = `${etlBaseUrl}/service-queue-daily-report/patient-list?serviceUuid=${serviceUuid}&locationUuid=${locationUuid}`;
  const response = await openmrsFetch<ServiceQueueDailyPatientListReportResp>(reportUrl);
  const result: ServiceQueueDailyPatientListReportResp = await response.json();
  if (result && result.results) {
    return result.results.results ?? [];
  } else {
    return [];
  }
}
export async function getQueueEntryByLocationUuid(locationUuid: string): Promise<QueueEntry[]> {
  const queueUrl = `${restBaseUrl}/queue-entry`;
  const v =
    'custom:(uuid,display,queue,status,patient:(uuid,display,person),visit:(uuid,display,startDatetime,stopDatetime),priority,priorityComment,sortWeight,startedAt,endedAt,locationWaitingFor,queueComingFrom,providerWaitingFor,previousQueueEntry)';
  const params = {
    location: locationUuid,
    v: v,
    isEnded: 'false',
    totalCount: 'true',
  };
  const queryString = new URLSearchParams(params).toString();
  const response = await openmrsFetch(`${queueUrl}?${queryString}`);
  const result = await response.json();
  return result.results;
}

export async function deleteQueueEntry(queueEntryUuid: string): Promise<any> {
  const queueUrl = `${restBaseUrl}/queue-entry/${queueEntryUuid}?!purge`;
  const response = await openmrsFetch(queueUrl, {
    method: 'DELETE',
  });
  return response;
}

export async function endQueueEntry(entryQueueUuid: string, endedAt: string): Promise<QueueEntryResult[]> {
  const queueEntryUrl = `${restBaseUrl}/queue-entry/${entryQueueUuid}`;
  const params = {
    endedAt: endedAt,
  };
  const response = await openmrsFetch(queueEntryUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  const result = await response.json();
  return result.data;
}

export async function getRegistrationQueueList(
  locationUuid: string,
  startDate: string,
  endDate: string,
): Promise<RegistrationQueueList[]> {
  const etlBaseUrl = await getEtlBaseUrl();
  const reportUrl = `${etlBaseUrl}/queue-entry/registration?locationUuid=${locationUuid}&startDate=${startDate}&endDate=${endDate}`;
  const response = await openmrsFetch(reportUrl);
  const result: { data: RegistrationQueueList[] } = await response.json();
  return result.data ?? [];
}

export const useActiveVisitBills = (visitUuid: string | null) => {
  const representation = 'custom:(uuid,status,patient:(uuid),lineItems:(uuid,billableService,priceName,status))';
  const url = visitUuid ? `${restBaseUrl}/billing/bill?visitUuid=${visitUuid}&v=${representation}` : null;

  const { data, error, isLoading, isValidating } = useSWR<{
    data: {
      results: Array<{
        uuid: string;
        status: string;
        patient: {
          uuid: string;
        };
        lineItems: Array<{
          uuid: string;
          billableService: string;
          priceName: string;
          status: string;
        }>;
      }>;
    };
  }>(url, openmrsFetch, {
    keepPreviousData: true,
  });

  return {
    bills: data?.data?.results,
    error,
    isLoading,
    isValidating,
  };
};

export const usePatientBill = (patientUuid: string) => {
  const { activeVisit, isLoading: isLoadingVisit, isValidating: isValidatingVisit } = useVisit(patientUuid);
  const { cashPaymentModeUuid, mobileMoneyPaymentModeUuid, shaPaymentModes, consultationBillableServiceNames } =
    useConfig<ConfigObject>();
  const paymentMode = activeVisit ? getPaymentMode(activeVisit) : null;
  const isCash = paymentMode === cashPaymentModeUuid;
  const isMobileMoney = paymentMode === mobileMoneyPaymentModeUuid;
  const isDirectPayment = isCash || isMobileMoney;
  const { bills, error, isLoading, isValidating } = useActiveVisitBills(
    isDirectPayment ? (activeVisit?.uuid ?? null) : null,
  );

  const message = useMemo(() => {
    if (!isLoadingVisit && activeVisit) {
      if (isDirectPayment) {
        const hasPaidConsultation = bills?.some((bill) =>
          bill?.lineItems?.some(
            (lineItem) =>
              consultationBillableServiceNames?.some(
                (serviceName) => serviceName?.toUpperCase() === lineItem?.billableService?.toUpperCase(),
              ) && lineItem?.status?.toUpperCase() === 'PAID',
          ),
        );

        return hasPaidConsultation ? null : `Awaiting ${isMobileMoney ? 'Mobile-Money' : 'Cash'} Payment`;
      }

      const isSha = isShaPaymentModeUuid(paymentMode ?? undefined, shaPaymentModes);
      if (isSha && !getConsentToken(activeVisit)) {
        return 'Awaiting Start of SHA Visit';
      }
    }

    return null;
  }, [
    activeVisit,
    bills,
    consultationBillableServiceNames,
    isDirectPayment,
    isMobileMoney,
    isLoadingVisit,
    paymentMode,
    shaPaymentModes,
  ]);

  return {
    message,
    showQueueActions: !isLoading && !isLoadingVisit && !message && !error,
    error,
    isLoading: isLoading || isLoadingVisit,
    isValidating: isValidating || isValidatingVisit,
  };
};
