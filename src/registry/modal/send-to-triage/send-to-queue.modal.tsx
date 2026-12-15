import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import {
  Button,
  ButtonSet,
  ComboBox,
  InlineNotification,
  Select,
  SelectItem,
  SkeletonText,
  Tag,
  TextInput,
  TextInputSkeleton,
} from '@carbon/react';
import styles from './send-to-triage.modal.scss';
import {
  useSession,
  showSnackbar,
  type Visit,
  useConfig,
  ExtensionSlot,
  Encounter,
  usePatient,
  useVisit,
  OpenmrsResource,
  type DefaultWorkspaceProps,
} from '@openmrs/esm-framework';
import {
  type HieClient,
  type CreateVisitDto,
  type QueueEntryDto,
  type ServiceQueue,
  PaymentDetail,
  type VisitAttribute,
  HieIdentificationType,
  UpdateVisitDto,
  type Scheme,
} from '../../types';
import { createQueueEntry, getFacilityServiceQueues } from '../../../resources/queue.resource';
import { QUEUE_PRIORITIES_UUIDS, QUEUE_STATUS_UUIDS } from '../../../shared/constants/concepts';
import { updateVisit } from '../../../resources/visit.resource';
import {
  createBill,
  createOrderBillInHie,
  fetchBillableServices,
  fetchCashPoints,
  fetchPaymentModes,
  updateBillLineItem,
} from '../../../shared/services/billing.resource';
import {
  type ServicePrice,
  type BillableService,
  type PaymentMode,
  type CreateBillDto,
  type CashPoint,
  type CreateOrderEncounterDto,
} from '../../../shared/types';
import { PatientCategories } from '../../../shared/constants/patient-category';
import { VisitTypeUuids } from '../../../shared/constants/visit-types';
import { type Bill } from '../../../billing/types';
import { fetchPatientBills } from '../../../billing/invoice/bill.resource';
import { type QueueEntry } from '../../../types/types';
import { getActiveQueueEntryByPatientUuid } from '../../../service-queues/service-queues.resource';
import { createOrderEncounter, getOrder } from '../../../shared/services/encounters.resource';
import { type ConfigObject } from '../../../config-schema';
import {
  type ClientSubBenefit,
  PreExistingIntervention,
  type ClaimResult,
  type Intervention,
  type VisitType,
} from '../../../claims';
import { getPaymentMode, getServiceType } from '../../../shared/services/claims.resource';
import { getClientEligibityStatus } from '../../../shared/services/eligibility.resource';
import { getActiveSchemePaymentModeUuids, isShaPaymentModeUuid } from '../../insurance-payment-mode.util';
import PaymentMethodComponent from './payment-method.component';
import ClaimsConsentExtension from '../otp-verification-modal/extension/claims-consent.extension';
import { type Order } from '@openmrs/esm-patient-common-lib';
import { useRegistrationBillableServices } from '../../../shared/services/registration-billable-services.resource';

/** Registration name, shared with whoever opens this panel. */
export const SEND_TO_QUEUE_WORKSPACE = 'send-to-queue-workspace';

/**
 * `DefaultWorkspaceProps` minus the bits a caller supplies — the platform passes
 * `closeWorkspace` and friends in itself, so a caller only ever provides the fields below.
 */
export interface SendToQueueWorkspaceProps {
  workspaceTitle?: string;
  /** Open the drawer maximised (Pending clearance); otherwise it opens at its normal width. */
  openMaximized?: boolean;
  patientUuid: string;
  visitUuid: string;
  visitTypeUuid: string;
  /** Called when the panel closes. `success` says whether a claim visit was actually
      started, which is what tells a caller to refresh its list. */
  onModalClose?: (modalCloseResp?: { success: boolean }) => void;
  addSHAClaimVisit?: boolean;
  isCash?: boolean;
  isMobileMoney?: boolean;
  order?: Order;
  billableItem?: OpenmrsResource | null;
  quantity?: number;
  initialUnitPriceUuid?: string;
}

type SendToQueueModalProps = SendToQueueWorkspaceProps & Partial<DefaultWorkspaceProps>;

// Select the field's text on focus so typing replaces the (preselected) value.
const selectInputText = (e: React.FocusEvent<HTMLElement>) => {
  const input = e.target as HTMLInputElement;
  if (input?.tagName === 'INPUT') {
    input.select();
  }
};

const SendToQueueModal: React.FC<SendToQueueModalProps> = ({
  patientUuid,
  visitUuid,
  visitTypeUuid,
  onModalClose,
  addSHAClaimVisit,
  isCash,
  isMobileMoney,
  order,
  billableItem,
  quantity = 1,
  closeWorkspace,
  initialUnitPriceUuid,
}) => {
  const { patient, isLoading: isLoadingPatient } = usePatient(patientUuid);
  const [selectedPatientType, setSelectedPatientType] = useState<string>();
  const [cashPoints, setCashPoints] = useState<CashPoint[]>([]);
  const [cashPointsLoaded, setCashPointsLoaded] = useState(false);
  const [selectedCashPoint, setSelectedCashPoint] = useState<CashPoint>(null);
  const [servicePrices, setServicePrices] = useState<ServicePrice[]>([]);
  const [loadingBillableServices, setLoadingBillableServices] = useState(true);
  const [eligibilitySchemes, setEligibilitySchemes] = useState<Scheme[]>([]);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const [filteredBillableServices, setFilteredBillableServices] = useState<ServicePrice[]>(null);
  const [selectedBillableService, setSelectedBillableService] = useState<ServicePrice | null>(null);
  const [selectedPatientCategory, setSelectedPatientCategory] = useState<string>('');
  const [patientBills, setPatientBills] = useState<Bill[]>([]);
  const [billCreated, setBillCreated] = useState<boolean>(false);
  const [createdBillResponse, setCreatedBillResponse] = useState<{
    uuid: string;
    lineItems?: Array<{ uuid: string }>;
  } | null>(null);
  const [billOrderLinked, setBillOrderLinked] = useState(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [claimResult, setClaimResult] = useState<ClaimResult>();
  const [intervention, setIntervention] = useState<Intervention>();
  const [selectedSubBenefit, setSelectedSubBenefit] = useState<ClientSubBenefit>();
  const [triggerCreateVisit, setTriggerCreateVisit] = useState<boolean>(false);
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid;
  const [otpVerified, setOtpVerified] = useState(false);
  const [otp, setOtp] = useState('');
  const [authGuid, setAuthGuid] = useState('');
  const { activeVisit } = useVisit(patientUuid);
  const [preExistingInterventions, setPreExistingInterventions] = useState<PreExistingIntervention[]>();
  // False until the billable-service ComboBox has reported a selection once. Carbon fires
  // its onChange as it initialises, and that first report is the panel settling rather
  // than a choice anyone made — see `billableServicesHandler`.
  const userPickedService = useRef(false);

  const {
    cashConsulationConceptUuid,
    shaConsulationConceptUuid,
    cashPaymentModeUuid,
    mobileMoneyPaymentModeUuid,
    outPatientCareSettingUuid,
    orderEncounterTypeUuid,
    registrationServicequeues,
    shaPaymentModes,
  } = useConfig<ConfigObject>();

  const { registrationBillableServices, isLoading: isLoadingRegistrationBillableServices } =
    useRegistrationBillableServices({
      locationUuid: locationUuid ?? '',
    });
  const registrationBillableServicesUuid = useMemo(
    () => registrationBillableServices?.map((service) => service.billableServiceUuid) ?? [],
    [registrationBillableServices],
  );

  const facilityCashPoints = useMemo(() => getfacilityCashpoints(), [cashPoints, locationUuid]);

  const visitType: VisitType = useMemo(() => {
    if (visitTypeUuid) {
      if (visitTypeUuid === VisitTypeUuids.OPD_VISIT_TYPE_UUID) {
        return 'OUTPATIENT';
      }
      if (visitTypeUuid === VisitTypeUuids.INPATIENT_VISIT_TYPE_UUID) {
        return 'INPATIENT';
      }
      if (visitTypeUuid === VisitTypeUuids.EMERGENCY_VISIT_TYPE_UUID) {
        return 'EMERGENCY';
      }
    }
  }, [visitTypeUuid, VisitTypeUuids]);

  const isPerdiem = useMemo(() => {
    if (intervention) {
      return ['PER DIEM', 'PER_DIEM'].includes(intervention?.paymentMechanism.trim().toUpperCase());
    }
    return false;
  }, [intervention]);

  const patientIdentifiers = useMemo(() => {
    if (patient) {
      return {
        crIdentifierId: patient.identifier.find((i) => i.type.coding[0].code === 'e88dc246-3614-4ee3-8141-1f2a83054e72')
          ?.value,
        nationalId: patient.identifier.find((i) => i.type.coding[0].code === '58a47054-1359-11df-a1f1-0026b9348838')
          ?.value,
      };
    }
  }, [patient]);

  const consentPatient = useMemo<HieClient>(() => {
    if (patient && patientIdentifiers) {
      return {
        id: String(patientIdentifiers.crIdentifierId),
        first_name: patient.name[0].text,
        identification_type: HieIdentificationType.NationalID,
        identification_number: String(patientIdentifiers.nationalId),
      } as unknown as HieClient;
    }
  }, [patient, patientIdentifiers]);

  // Under-18 clients skip biometric verification and whitelisting; a missing or
  // unparseable birthDate is treated as not-a-minor (normal biometric-first flow).
  const isMinor = useMemo(() => {
    if (!patient?.birthDate) {
      return false;
    }
    const age = dayjs().diff(dayjs(patient.birthDate), 'year');
    return Number.isFinite(age) && age < 18;
  }, [patient?.birthDate]);

  const selectedPaymentMode = useMemo(() => {
    if (initialUnitPriceUuid) {
      const splitPrice = initialUnitPriceUuid.split('#');
      if (splitPrice && splitPrice.length > 2) {
        return splitPrice[2];
      }
    }
    if (activeVisit) {
      return getPaymentMode(activeVisit);
    }
    return '';
  }, [activeVisit, initialUnitPriceUuid]);
  const isMobileMoneyPayment =
    isMobileMoney || (!!mobileMoneyPaymentModeUuid && selectedPaymentMode === mobileMoneyPaymentModeUuid);
  const isDirectPayment =
    isCash || isMobileMoneyPayment || (!!cashPaymentModeUuid && selectedPaymentMode === cashPaymentModeUuid);
  const paymentMethodLabel = isMobileMoneyPayment ? 'Mobile-Money' : 'Cash';
  const isLoadingBillableServices = loadingBillableServices || isLoadingRegistrationBillableServices;

  // Skeleton until the patient, cash points and billable services have first loaded, so the
  // form appears whole instead of field by field. One-way: later reloads keep the form.
  const [formReady, setFormReady] = useState(false);
  useEffect(() => {
    if (!formReady && !isLoadingPatient && cashPointsLoaded && !isLoadingBillableServices) {
      setFormReady(true);
    }
  }, [formReady, isLoadingPatient, cashPointsLoaded, isLoadingBillableServices]);
  const showBillableServices = useMemo(() => {
    if (isDirectPayment) {
      return true;
    }
    if (preExistingInterventions && preExistingInterventions.length) {
      return false;
    }
    return !isPerdiem;
  }, [isDirectPayment, preExistingInterventions, isPerdiem]);

  useEffect(() => {
    let active = true;
    if (!isShaPaymentModeUuid(selectedPaymentMode, shaPaymentModes)) {
      setEligibilitySchemes([]);
      setEligibilityLoading(false);
      return () => {
        active = false;
      };
    }

    if (!patientIdentifiers) {
      setEligibilitySchemes([]);
      setEligibilityLoading(false);
      return () => {
        active = false;
      };
    }

    const crIdentifierId = patientIdentifiers.crIdentifierId;
    if (!crIdentifierId || !locationUuid) {
      setEligibilitySchemes([]);
      setEligibilityLoading(false);
      showSnackbar({
        kind: 'error',
        title: 'Cannot load active insurance schemes',
        subtitle: 'A Client Registry ID and location are required to check scheme eligibility.',
      });
      return () => {
        active = false;
      };
    }

    setEligibilitySchemes([]);
    setEligibilityLoading(true);
    getClientEligibityStatus({
      requestIdNumber: String(crIdentifierId),
      requestIdType: '3',
      locationUuid,
    })
      .then((response) => {
        if (active) {
          setEligibilitySchemes(response?.schemes ?? []);
        }
      })
      .catch((error) => {
        if (active) {
          showSnackbar({
            kind: 'error',
            title: 'Failed to load active insurance schemes',
            subtitle: error instanceof Error ? error.message : 'Please try again or contact support.',
          });
        }
      })
      .finally(() => {
        if (active) {
          setEligibilityLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [patientIdentifiers, locationUuid, selectedPaymentMode, shaPaymentModes]);

  const activeSchemePaymentModeUuids = useMemo(
    () => getActiveSchemePaymentModeUuids(eligibilitySchemes, shaPaymentModes),
    [eligibilitySchemes, shaPaymentModes],
  );

  const selectedPaymentDetail: PaymentDetail = useMemo(() => {
    if (activeVisit) {
      const paymentDetail =
        activeVisit.attributes?.find((atr) => atr?.attributeType?.uuid === 'df0362f9-782e-4d92-8bb2-3112e9e9eb3c')
          ?.value ?? '';
      if (paymentDetail) {
        return PaymentDetail.NonPaying;
      }
    }
    return PaymentDetail.Paying;
  }, [activeVisit]);

  const selectedServicePrice = selectedBillableService;
  const billableServiceLabel = (service: ServicePrice) =>
    `${service.billableService.display} (${service.name}: ${service.price} · ${service.paymentMode?.name ?? ''})`;
  const getBillableServiceByPaymentMode = useCallback(
    (paymentModeUuid: string, prices: ServicePrice[]): ServicePrice[] => {
      const paymentBillableServices: ServicePrice[] = [];
      const useOrderBillableFilter = !!order && !!billableItem;
      const selectedModeIsSha = !isDirectPayment && isShaPaymentModeUuid(paymentModeUuid, shaPaymentModes);
      const selectedPaymentModeName = prices
        .find((servicePrice) => servicePrice.paymentMode?.uuid === paymentModeUuid)
        ?.paymentMode?.name?.trim()
        .toLowerCase();

      prices.forEach((servicePrice) => {
        if (isDirectPayment && servicePrice.paymentMode?.name?.trim().toLowerCase() !== selectedPaymentModeName) {
          return;
        }

        if (selectedModeIsSha && !activeSchemePaymentModeUuids.includes(servicePrice.paymentMode?.uuid ?? '')) {
          return;
        }

        if (useOrderBillableFilter) {
          if (servicePrice.billableService.uuid === billableItem.uuid) {
            paymentBillableServices.push(servicePrice);
          }
        } else if (registrationBillableServicesUuid.includes(servicePrice.billableService.uuid)) {
          paymentBillableServices.push(servicePrice);
        }
      });
      return paymentBillableServices;
    },
    [
      order,
      billableItem,
      registrationBillableServicesUuid,
      shaPaymentModes,
      activeSchemePaymentModeUuids,
      isDirectPayment,
    ],
  );

  useEffect(() => {
    getBillableServices();
    getCashPoints();
    getPatientBills();
  }, []);

  useEffect(() => {
    if (selectedPaymentMode && servicePrices) {
      const paymentModeBillableServices = getBillableServiceByPaymentMode(selectedPaymentMode, servicePrices);
      setFilteredBillableServices(paymentModeBillableServices);
    }
  }, [selectedPaymentMode, servicePrices, getBillableServiceByPaymentMode]);

  // Preselect the first cash point for the logged-in location (default index 0).
  useEffect(() => {
    if (!selectedCashPoint && facilityCashPoints?.length) {
      setSelectedCashPoint(facilityCashPoints[0]);
    }
  }, [facilityCashPoints, selectedCashPoint]);

  // Preselect the first billable service for an active payment mode (default index 0).
  useEffect(() => {
    const selectableServices = filteredBillableServices ?? [];
    if (billableItem) {
      const preselectedBillableService = selectableServices.find((sp) => sp.billableService.uuid === billableItem.uuid);
      if (preselectedBillableService) {
        setSelectedBillableService(preselectedBillableService);
        return;
      }
    }
    if (selectedBillableService && selectableServices.some((sp) => sp.uuid === selectedBillableService.uuid)) {
      return;
    }
    setSelectedBillableService(selectableServices[0] ?? null);
  }, [filteredBillableServices, selectedBillableService, billableItem]);

  useEffect(() => {
    if (triggerCreateVisit && claimResult) {
      const fn = async () => {
        await sendToTriage();
        setTriggerCreateVisit(false);
      };
      void fn();
    }
  }, [triggerCreateVisit, claimResult]);

  if (!formReady) {
    return <SendToQueueSkeleton />;
  }

  if (!patient) {
    return <>No Client data</>;
  }

  function onClaimsVisitStart(
    payload: ClaimResult,
    selectedIntervention: Intervention,
    subBenefit: ClientSubBenefit,
    usePreselectedIntervention: boolean,
  ) {
    if (usePreselectedIntervention) {
      setBillCreated(true);
      showAlert('success', 'Bill succesfully updated', '');
      dismiss(true);
    }
    setClaimResult(payload);
    setIntervention(selectedIntervention);
    setSelectedSubBenefit(subBenefit);
  }

  function onError(error: any) {
    setLoading(false);
  }

  function hasPreExistingInterventions(preExistingInterventions1: PreExistingIntervention[]) {
    if (preExistingInterventions1 && preExistingInterventions1.length) {
      setPreExistingInterventions(preExistingInterventions1);
    }
  }

  function onInterventionChange(selectedIntervention: Intervention) {
    setIntervention(selectedIntervention);
  }

  async function getPatientBills() {
    if (patientUuid) {
      const resp = await fetchPatientBills(patientUuid);
      const todaysBills = getTodaysBills(resp);
      setPatientBills(todaysBills);
    }
  }
  function getTodaysBills(bills: Bill[]) {
    const today = new Date();
    return bills.filter((b) => {
      const billDate = new Date(b.dateCreated);
      return (
        billDate.getFullYear() === today.getFullYear() &&
        billDate.getMonth() === today.getMonth() &&
        billDate.getDate() === today.getDate()
      );
    });
  }

  async function payForBillItem(lineItemUuid?: string) {
    if (!lineItemUuid) {
      throw new Error('Bill line item could not be resolved');
    }

    const response = await updateBillLineItem(lineItemUuid, {
      status: 'PAID',
    });
    if (!response) {
      throw new Error('Payment could not be recorded');
    }
  }

  const sendToTriage = async () => {
    const shouldCreateBill = isDirectPayment || selectedPaymentDetail === PaymentDetail.Paying;
    try {
      if (shouldCreateBill && !selectedServicePrice) {
        showAlert('error', 'Please select a billable service', '');
        return;
      }
      if (shouldCreateBill && !selectedCashPoint) {
        showAlert('error', 'Please select a cash point', '');
        return;
      }

      const newVisit: Visit = await createPatientVisit();
      if (newVisit) {
        if (isPerdiem && !isDirectPayment) {
          setBillCreated(true);
          showAlert('success', 'Bill succesfully updated', '');
          dismiss(true);
          return;
        }
        // Direct-payment visits always need a bill, even if marked non-paying.
        let createBillResp = createdBillResponse;
        if (shouldCreateBill) {
          const createBillDto = generateCreateBillDto(newVisit.uuid);
          if (!isValidCreateBillDto(createBillDto)) {
            return false;
          }
          if (!createBillResp) {
            createBillResp = await createBill(createBillDto);
            if (!createBillResp?.uuid) {
              throw new Error('Bill could not be created');
            }
            setCreatedBillResponse(createBillResp);
            showAlert('success', 'Bill succesfully created', '');
          }

          if (!billOrderLinked) {
            if (order) {
              const billOrderDto = await generateBillOrderDto(createBillResp);
              if (billOrderDto) {
                await createOrderBillInHie(billOrderDto);
              }
            } else {
              const encounter = await createOrder(patientUuid, newVisit.uuid);
              const billOrderDto = await generateBillOrderDto(createBillResp, encounter);
              if (billOrderDto) {
                await createOrderBillInHie(billOrderDto);
              }
            }
            setBillOrderLinked(true);
          }

          if (isDirectPayment) {
            const amount = selectedServicePrice.price * (quantity ?? 1);
            if (amount > 0) {
              await payForBillItem(createBillResp.lineItems?.[0]?.uuid);
              showAlert('success', `${paymentMethodLabel} payment recorded`, '');
            }
          }
          setBillCreated(true);
        }

        if (
          (shouldCreateBill && (createBillResp || billCreated)) ||
          (!shouldCreateBill && selectedPaymentDetail === PaymentDetail.NonPaying)
        ) {
          dismiss(true);
        }
      }
    } catch (error) {
      showAlert('error', error.message ?? 'Error creating visit', '');
    } finally {
      setLoading(false);
    }
  };
  const generateAddToTriageDto = (newVisit: Visit): QueueEntryDto => {
    const payload: QueueEntryDto = {
      visit: {
        uuid: newVisit.uuid,
      },
      queueEntry: {
        status: {
          uuid: QUEUE_STATUS_UUIDS.WAITING_UUID,
        },
        priority: {
          uuid: QUEUE_PRIORITIES_UUIDS.NORMAL_PRIORITY_UUID,
        },
        queue: {
          uuid: '', //selectedServiceQueue,
        },
        patient: {
          uuid: patientUuid,
        },
        startedAt: newVisit.startDatetime,
        sortWeight: 0,
      },
    };
    return payload;
  };

  const billableServicesHandler = (selectedBillableServiceUuid: string) => {
    const sB = servicePrices.find((sp) => {
      return sp.uuid === selectedBillableServiceUuid;
    });
    // Both branches did the same thing to the selection, so the service is set either way
    // and only the warning is conditional.
    setSelectedBillableService(sB);

    // "Patient has a similar bill" is worth saying when a biller picks a service the
    // patient has already been billed for. It is not worth saying as the panel opens,
    // which is what was happening: Carbon's ComboBox fires onChange while it initialises,
    // so the toast appeared on launch before anyone had chosen anything. Suppressed until
    // a service has actually been settled on and is being changed.
    if (userPickedService.current && !isValidBillableService(sB)) {
      showAlert('error', 'Existing bill', 'Patient has a similar bill');
    }
    userPickedService.current = true;
  };
  const isValidBillableService = (selectedService: ServicePrice) => {
    // check if patient has been billed for similar service
    let isValid = true;
    patientBills.forEach((b) => {
      const lineItems = b.lineItems;
      lineItems.forEach((l) => {
        if (l.billableService === selectedService.billableService.display) {
          isValid = false;
        }
      });
    });
    return isValid;
  };
  const cashPointsHandler = (selectedCashPointUuid: string) => {
    const selectedCashPoint = cashPoints.find((cp) => {
      return cp.uuid === selectedCashPointUuid;
    });
    setSelectedCashPoint(selectedCashPoint);
  };
  const patientTypeHandler = (selectedPatientType: { selectedItem: { id: string; text: string } }) => {
    const pt = selectedPatientType.selectedItem.id;
    setSelectedPatientType(pt);
  };
  const patientCategoryHandler = (categoryUuid: string) => {
    setSelectedPatientCategory(categoryUuid);
  };
  const createPatientVisit = async () => {
    const visitDto = getUpdateVisitDto();
    const result = await updateVisit(visitUuid, visitDto);
    if (result) {
      showAlert('success', 'Visit has been updated succesfully', '');
      return result;
    } else {
      showAlert('error', 'Error updating patient visit', '');
      throw new Error('Error updating patient visit');
    }
  };
  const getUpdateVisitDto = (): UpdateVisitDto => {
    const visitAttributes = getVisitAttributes();
    const visitDto: UpdateVisitDto = {};
    if (visitAttributes.length > 0) {
      visitDto['attributes'] = visitAttributes;
    }
    return visitDto;
  };
  const showAlert = (alertType: 'error' | 'success', title: string, subtitle: string) => {
    showSnackbar({
      kind: alertType,
      title: title,
      subtitle: subtitle,
    });
  };

  function getVisitAttributes(): Array<VisitAttribute & { uuid?: string }> {
    const attributes: Array<VisitAttribute & { uuid?: string }> = [];
    if (selectedPatientType) {
      attributes.push({
        attributeType: 'fbc0702d-b4c9-4968-be63-af8ad3ad6239',
        value: selectedPatientType,
      });
    }

    // Claims
    if (claimResult) {
      attributes.push({
        attributeType: '4962a633-c4f8-474c-857c-5c68c72fbbe3',
        value: claimResult.authorization_code,
      });

      // scheme code
      attributes.push({
        attributeType: '79072572-80c0-4a38-9da0-afe207e3ef2d',
        value: claimResult.scheme_code,
      });

      // service type
      attributes.push({
        attributeType: '97d892fe-38a4-4cfb-bdf7-2a03dff6e7cf',
        value: claimResult.service_type,
      });
    }

    const billablePaymentModeUuid = selectedBillableService?.paymentMode?.uuid;
    const paymentModeAttribute = activeVisit?.attributes?.find(
      (attribute) => attribute?.attributeType?.uuid === '8553afa0-bdb9-4d3c-8a98-05fa9350aa85',
    );
    const visitPaymentModeUuid = activeVisit ? getPaymentMode(activeVisit) : '';
    if (billablePaymentModeUuid && billablePaymentModeUuid !== visitPaymentModeUuid) {
      if (!paymentModeAttribute?.uuid) {
        throw new Error('The existing visit payment-mode attribute could not be found to update.');
      }
      attributes.push({
        uuid: paymentModeAttribute.uuid,
        attributeType: '8553afa0-bdb9-4d3c-8a98-05fa9350aa85',
        value: billablePaymentModeUuid,
      });
    }

    return attributes;
  }

  async function getBillableServices() {
    setLoadingBillableServices(true);
    try {
      const billableServices = await fetchBillableServices();
      generateServiceTypesList(billableServices);
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'Failed to load billable services',
        subtitle: error instanceof Error ? error.message : 'Please try again or contact support.',
      });
    } finally {
      setLoadingBillableServices(false);
    }
  }

  async function getCashPoints() {
    try {
      const cp = await fetchCashPoints();
      setCashPoints(cp);
    } finally {
      setCashPointsLoaded(true);
    }
  }

  function getfacilityCashpoints() {
    return cashPoints.filter((cp) => {
      return cp && cp.location?.uuid === locationUuid;
    });
  }

  function generateServiceTypesList(billableServices: BillableService[]) {
    const sp: ServicePrice[] = [];
    for (let bs of billableServices) {
      if (bs.servicePrices) {
        const servicePrices = bs.servicePrices;
        for (let servicePrice of servicePrices) {
          sp.push(servicePrice);
        }
      }
    }
    setServicePrices(sp);
  }

  function generateCreateBillDto(visitUuid: string): CreateBillDto {
    const payload: CreateBillDto = {
      lineItems: [
        {
          quantity: quantity ?? 1,
          priceUuid: selectedServicePrice.uuid,
          status: selectedServicePrice?.price === 0 ? 'PAID' : 'PENDING',
        },
      ],
      cashPoint: selectedCashPoint.uuid,
      patient: patientUuid,
      visit: visitUuid,
      status: 'PENDING',
      payments: [],
    };
    return payload;
  }
  function isValidCreateBillDto(createBillDto: CreateBillDto): boolean {
    if (!createBillDto.patient) {
      showAlert('error', 'Please select a patient', '');
      return false;
    }
    if (!createBillDto.status) {
      showAlert('error', 'Bill does not have a status', '');
      return false;
    }
    if (!createBillDto.cashPoint) {
      showAlert('error', 'Please select a valid cashpoint', '');
      return false;
    }
    if (!createBillDto.lineItems || createBillDto.lineItems.length === 0) {
      showAlert('error', 'Please select a valid billable service', '');
      return false;
    }
    return true;
  }

  function hasSelectedPaymentMode(paymentMode: string): boolean {
    if (!selectedPaymentMode) {
      return false;
    }
    if (paymentMode.trim().toUpperCase() === 'SHA') {
      return isShaPaymentModeUuid(selectedPaymentMode, shaPaymentModes);
    }
    return false;
  }

  function generateOrderEncounterPayload(patientUuid: string, visitUuid: string): CreateOrderEncounterDto {
    return {
      patient: patientUuid,
      location: locationUuid,
      encounterType: orderEncounterTypeUuid,
      visit: visitUuid,
      obs: [],
      orders: [
        {
          action: 'NEW',
          type: 'order',
          patient: patientUuid,
          careSetting: outPatientCareSettingUuid,
          orderer: session.currentProvider.uuid ?? 'pd25871c-1359-11df-a1f1-0026b9348838',
          encounter: null,
          concept: getOrderConcept(),
          accessionNumber: null,
          urgency: 'ROUTINE',
          scheduledDate: null,
        },
      ],
    };
  }
  function getOrderConcept() {
    if (hasSelectedPaymentMode('SHA')) {
      return shaConsulationConceptUuid;
    }
    return cashConsulationConceptUuid;
  }
  async function createOrder(patientUuid: string, visitUuid: string) {
    const createOrderPayload = generateOrderEncounterPayload(patientUuid, visitUuid);
    try {
      const resp = await createOrderEncounter(createOrderPayload);
      if (resp) {
        showAlert('success', 'Consultation order created', 'Consultation order has been succesfully created');
      }
      return resp;
    } catch (error) {
      showAlert(
        'error',
        'Error creating consulation order',
        'An error occurred while generating the consultation order. Please contact support',
      );
    }
  }

  async function generateBillOrderDto(createdBillResp: any, encounter?: Encounter) {
    try {
      let orderNumber = order?.orderNumber ?? '';

      if (!orderNumber && encounter?.orders?.length) {
        const fetchedOrder = await getOrder(encounter.orders[0]?.uuid);
        orderNumber = fetchedOrder?.orderNumber ?? '';
      }

      const billUuid = createdBillResp?.uuid;
      const lineItemUuid = createdBillResp?.lineItems?.[0]?.uuid ?? '';

      let payload = {
        bill_uuid: billUuid,
        order_no: orderNumber,
        line_item_uuid: lineItemUuid,
      };

      if (claimResult && intervention) {
        const interventionResult = intervention;
        const electivePreauth =
          interventionResult.requiresOncologyPreauth ||
          interventionResult.requiresOpticalPreauth ||
          interventionResult.requiresRadiologyPreauth ||
          interventionResult.requiresRenalPreauth ||
          interventionResult.requiresSurgicalPreauth;
        const requiresPreauth = interventionResult.needsPreauth;
        const requiredPreauthDocumentTypes = interventionResult.requiredPreauthDocumentTypes;
        const applicableDocumentTypes = interventionResult.applicableDocumentTypes;

        let interventionPayload = {
          sub_benefit_code: selectedSubBenefit ? selectedSubBenefit.code : '',
          intervention_code: interventionResult.code,
          consent_token: claimResult.authorization_code,
          service_type: getServiceType(interventionResult, visitType),
          requires_preauth: requiresPreauth,
          normal_preauth: requiresPreauth && !electivePreauth,
          elective_preauth: interventionResult.needsManualPreauthApproval && electivePreauth,
        };

        if (patientUuid) {
          interventionPayload['patient_uuid'] = patientUuid;
        }

        if (applicableDocumentTypes && applicableDocumentTypes.length) {
          interventionPayload['applicable_document_types'] = applicableDocumentTypes.join(',');
        }

        if (requiredPreauthDocumentTypes && requiredPreauthDocumentTypes.length) {
          interventionPayload['required_preauth_document_types'] = requiredPreauthDocumentTypes.join(',');
        }

        payload = {
          ...payload,
          ...interventionPayload,
        };
      }

      return payload;
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  /**
   * Everything that ends this panel goes through here: the caller is told whether a claim
   * visit was actually started — which is what makes its list refresh — and then the
   * platform is asked to close the workspace.
   *
   * `closeWorkspace` is optional because this component is still rendered inline by the
   * create-order-bill form, which is itself a workspace and cannot stack a second one on
   * top of itself. There, dismissing is the caller's own `onModalClose` doing it.
   */
  const dismiss = (success: boolean) => {
    onModalClose?.({ success });
    closeWorkspace?.();
  };

  const handleSecondaryAction = () => {
    dismiss(false);
  };

  const handleprimaryAction = async () => {
    await handleSendClientToTriage();
  };

  const handleSendClientToTriage = async () => {
    try {
      setLoading(true);
      if (isSha) {
        if (claimResult) {
          await sendToTriage();
        } else {
          setTriggerCreateVisit(true);
        }
        return;
      }
      await sendToTriage();
    } catch (error) {
      setLoading(false);
    }
  };

  function onClientConsent({ otp, authGuid }: { otp?: string; authGuid?: string }) {
    if (otp) {
      setOtp(otp);
      setOtpVerified(true);
    }
    if (authGuid) {
      setAuthGuid(authGuid);
    }
  }

  const isSha = !isDirectPayment && (hasSelectedPaymentMode('SHA') || addSHAClaimVisit);
  const patientName = patient?.name?.[0]?.text ?? '';
  const crNumber = patientIdentifiers?.crIdentifierId ?? '';
  const consentSatisfied = otpVerified || !!authGuid;

  return (
    /* The panel's own shell — overlay, header, close button — is the platform's now: this
       is a registered workspace, so O3 draws the chrome, the title bar and the hide /
       maximise controls, and this component is only what goes inside. */
    <div className={styles.workspace}>
      {/* Who this is for. It was the drawer's subtitle; the workspace header shows the
          registered title only, so the patient is named at the top of the body instead. */}
      {patientName ? (
        <div className={styles.patientBanner}>
          <span className={styles.drawerPatient}>{patientName}</span>
          {crNumber ? (
            <span className={styles.drawerCr}>{/^cr/i.test(crNumber) ? crNumber : `CR ${crNumber}`}</span>
          ) : null}
        </div>
      ) : null}

      <div className={styles.drawerBody}>
        {patient && (
          <>
            {order && (
              <section className={styles.drawerSection}>
                <h5 className={styles.drawerSectionTitle}>Order details</h5>
                <div className={styles.formRow}>
                  <InlineNotification kind="info" title={`${order?.orderNumber} - ${order?.display}`} lowContrast />
                </div>
              </section>
            )}
            <section className={styles.drawerSection}>
              <h5 className={styles.drawerSectionTitle}>
                Billing details
                {isSha ? (
                  <Tag size="sm" type="teal">
                    SHA
                  </Tag>
                ) : null}
              </h5>

              {/* Cash point and Billable service belong to this section — they were in a
                    card of their own after the claim details, which put the two fields that say
                    what is being billed below the section describing the claim built from them. */}
              {showBillableServices && (
                <div className={styles.formRow}>
                  <div
                    className={styles.formControl}
                    onFocusCapture={selectInputText}
                    onKeyDownCapture={(e) => {
                      if (!selectedCashPoint || e.ctrlKey || e.metaKey || e.altKey) {
                        return;
                      }
                      const showingLabel = (e.target as HTMLInputElement)?.value === (selectedCashPoint.name ?? '');
                      if (showingLabel && (e.key === 'Backspace' || e.key === 'Delete')) {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedCashPoint(null);
                      }
                    }}
                  >
                    <ComboBox
                      id="cash-point"
                      titleText="Cash point"
                      placeholder="Search cash point"
                      items={facilityCashPoints ?? []}
                      itemToString={(item) => item?.name ?? ''}
                      shouldFilterItem={({ item, inputValue }) => {
                        const selectedLabel = selectedCashPoint?.name ?? '';
                        if (!inputValue || inputValue === selectedLabel) {
                          return true;
                        }
                        return (item?.name ?? '').toLowerCase().includes(inputValue.toLowerCase());
                      }}
                      selectedItem={selectedCashPoint ?? null}
                      onChange={({ selectedItem }) => setSelectedCashPoint(selectedItem ?? null)}
                    />
                  </div>
                  <div
                    className={styles.formControl}
                    onFocusCapture={selectInputText}
                    onKeyDownCapture={(e) => {
                      if (!selectedBillableService || e.ctrlKey || e.metaKey || e.altKey) {
                        return;
                      }
                      const label = billableServiceLabel(selectedBillableService);
                      const showingLabel = (e.target as HTMLInputElement)?.value === label;
                      if (showingLabel && (e.key === 'Backspace' || e.key === 'Delete')) {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedBillableService(null);
                      }
                    }}
                  >
                    <ComboBox
                      id="billable-service"
                      titleText="Billable service"
                      placeholder={
                        isDirectPayment && isLoadingBillableServices
                          ? 'Loading billable services…'
                          : eligibilityLoading
                            ? 'Loading active schemes…'
                            : filteredBillableServices?.length === 0
                              ? 'No billable services available'
                              : 'Search billable service'
                      }
                      items={filteredBillableServices ?? []}
                      itemToString={(item) => (item ? billableServiceLabel(item) : '')}
                      shouldFilterItem={({ item, inputValue }) => {
                        const selectedLabel = selectedBillableService
                          ? billableServiceLabel(selectedBillableService)
                          : '';
                        if (!inputValue || inputValue === selectedLabel) {
                          return true;
                        }
                        const text = item ? billableServiceLabel(item).toLowerCase() : '';
                        return text.includes(inputValue.toLowerCase());
                      }}
                      selectedItem={selectedBillableService ?? null}
                      disabled={eligibilityLoading || (isDirectPayment && isLoadingBillableServices)}
                      onChange={({ selectedItem }) => {
                        if (!selectedItem) {
                          setSelectedBillableService(null);
                          return;
                        }
                        billableServicesHandler(selectedItem.uuid);
                      }}
                    />
                  </div>
                </div>
              )}

              {selectedPaymentDetail === PaymentDetail.NonPaying && (
                <div className={styles.formRow} style={{ marginTop: '1rem' }}>
                  <div className={styles.formControl}>
                    <Select
                      id="patient-category"
                      labelText="Patient category"
                      onChange={(e) => patientCategoryHandler(e.target.value)}
                    >
                      <SelectItem value="" text="Select" />
                      <SelectItem value={PatientCategories.CCC_PATIENT_UUID} text="CCC" />
                      <SelectItem value={PatientCategories.MCH_PATIENT_UUID} text="MCH" />
                    </Select>
                  </div>
                </div>
              )}
            </section>

            {selectedPaymentDetail === PaymentDetail.Paying && isSha && (
              <section className={styles.drawerSection}>
                <h5 className={styles.drawerSectionTitle}>SHA claim details</h5>
                <p className={styles.drawerSectionHint}>
                  Select the sub-benefit and intervention for this consultation.
                </p>
                <ExtensionSlot
                  name="billing-claims-slot"
                  state={{
                    clientRegistryId: patientIdentifiers?.crIdentifierId,
                    patientUuid: patientUuid,
                    triggerCreateVisit,
                    otp,
                    authGuid,
                    visitType,
                    order,
                    onSelectChange: () => {},
                    onClaimsVisitStart,
                    onInterventionChange,
                    onError,
                    hasPreExistingInterventions,
                  }}
                />
              </section>
            )}

            {selectedPaymentDetail === PaymentDetail.Paying && isSha && consentPatient && intervention && (
              <section className={styles.consentSection}>
                <h5 className={styles.drawerSectionTitle}>Client consent</h5>
                <ClaimsConsentExtension
                  patient={consentPatient}
                  intervention={intervention}
                  crIdentifierId={patientIdentifiers.crIdentifierId}
                  visitType={visitType}
                  onClientConsent={onClientConsent}
                  onAuthGuidReceived={setAuthGuid}
                  isMinor={isMinor}
                />
              </section>
            )}
          </>
        )}
      </div>

      {/* The O3 workspace footer: two buttons filling the panel's width, flush to its
          edges. Every other panel in the app ends this way. */}
      <ButtonSet className={styles.drawerFooter}>
        <Button kind="secondary" size="md" onClick={handleSecondaryAction} disabled={loading}>
          Cancel
        </Button>
        <Button
          kind="primary"
          size="md"
          onClick={handleprimaryAction}
          disabled={loading || (isSha && !consentSatisfied)}
        >
          {isDirectPayment ? 'PAY' : loading ? 'Starting…' : 'Start claim visit'}
        </Button>
      </ButtonSet>
    </div>
  );
};

/** The form's shape while it loads: patient banner, then the billing and claim sections. */
function SendToQueueSkeleton() {
  return (
    <div className={styles.workspace} aria-busy="true" aria-label="Loading">
      <div className={styles.patientBanner}>
        <SkeletonText width="14rem" className={styles.skeletonLine} />
      </div>
      <div className={styles.drawerBody}>
        {[2, 2].map((fields, section) => (
          <section key={section} className={styles.drawerSection}>
            <SkeletonText heading width="9rem" className={styles.skeletonLine} />
            <div className={styles.skeletonFields}>
              {Array.from({ length: fields }, (_, i) => (
                <TextInputSkeleton key={i} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export default SendToQueueModal;
