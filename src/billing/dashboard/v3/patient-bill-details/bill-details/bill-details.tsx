import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { type PatientPayment, type PatientFacilityBillDetails, type ClaimsVisit } from '../../types';
import styles from './bill-details.scss';
import SectionHeading from '../../shared/section-heading.component';
import { formatKes, humanize, payerTagType } from '../../../v2/shared/table-format';
import { Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tag } from '@carbon/react';
import { ExtensionSlot, formatDate, parseDate, showSnackbar, useConfig } from '@openmrs/esm-framework';
import BillItemPaymentModal from '../modals/bill-item-payment/bill-item-payment.modal';
import AddClaimLineModal from '../modals/add-claim-line/add-claim-line.modal';
import { type AmrsVisitDiagnosis } from '../../../../types';
import VisitDiagnosisDetails from '../visit-diagnosis-details/visit-diagnosis-details.component';
import {
  useInvalidatePatientBillDetails,
  useInvalidateProviderClaimPreview,
} from '../../../../billing-claims.resource';
import {
  isPomsfActive,
  setEffectiveCoverage,
  type PomsfCoveragePayload,
} from '../../../../../registry/drawer/pomsf-balance.util';
import { getClientEligibityStatus } from '../../../../../shared/services/eligibility.resource';
import { type Scheme } from '../../../../../registry/types';
import { fetchPomsfBalance } from '../../../../../claims/claims.resource';
import SetEffectivePomsfCoverageModal from '../modals/pomsf/set-effective-pomsf-coverage.component';
import { type ConfigObject } from '../../../../../config-schema';
import { useRecurringBillableService } from '../../../../modals/recurring-billable-service-modal/recurring-billable-service-modal.resource';
import { hasActiveClaimLine, isCaseBased, normalizeInterventionCode } from '../claim-line-utils';

interface billDetailsProps {
  patientBillDetails: PatientFacilityBillDetails[];
  patientPayments: PatientPayment[];
  amrsVisitDiagnosis: AmrsVisitDiagnosis[];
  consentToken: string;
  locationUuid: string;
  claimsVisit?: ClaimsVisit;
  billUuid: string;
  patientUuid: string;
  visitUuid: string;
  isInpatientVisit: boolean;
  admissionDate?: string;
  dischargeDate?: string;
  defaultPaymentModeName?: string;
  alreadyBilledServiceNames?: string[];
  onBillItemsAdded?: () => void;
}
const formatOrderStatus = (value: boolean | number | string | null | undefined): string => {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return value ? 'Yes' : 'No';
  }
  const normalized = value.trim().toLowerCase();
  if (['1', 'true'].includes(normalized)) {
    return 'Yes';
  }
  if (['0', 'false'].includes(normalized)) {
    return 'No';
  }
  return humanize(value);
};

const BillDetails: React.FC<billDetailsProps> = ({
  patientBillDetails,
  patientPayments,
  amrsVisitDiagnosis,
  consentToken,
  locationUuid,
  claimsVisit,
  billUuid,
  patientUuid,
  visitUuid,
  isInpatientVisit,
  admissionDate,
  dischargeDate,
  defaultPaymentModeName,
  alreadyBilledServiceNames,
  onBillItemsAdded,
}) => {
  const { recurringBillableServiceTypeUuid } = useConfig<ConfigObject>();
  const { billableservices: recurringBillableServices } = useRecurringBillableService(recurringBillableServiceTypeUuid);
  const [showPaymentModal, setShowPaymentModal] = useState<boolean>(false);
  const [showAddClaimLineModal, setShowAddClaimLineModal] = useState<boolean>(false);
  const [showEffectiveCoverageModal, setShowEffectiveCoverageModal] = useState<boolean>(false);
  const [selectedBillItem, setSelectedBillItem] = useState<PatientFacilityBillDetails | null>(null);
  const setDiagnosisInterventionCode = useMemo(() => getConsultationBillIntervantionCode(), [patientBillDetails]);
  const invalidateProviderClaimPreview = useInvalidateProviderClaimPreview();
  const invalidatePatientBillDetails = useInvalidatePatientBillDetails();
  const [schemes, setSchemes] = useState<Scheme[]>([]);

  const scopedBillDetails = patientBillDetails;
  const recurringServiceNames = useMemo(
    () =>
      new Set(
        (recurringBillableServices ?? [])
          .flatMap((service) => [service.name, service.display])
          .filter((name): name is string => Boolean(name))
          .map((name) => name.trim().toLowerCase()),
      ),
    [recurringBillableServices],
  );
  const inpatientReferenceBillItem = scopedBillDetails.find((item) => {
    const serviceName = item.billable_service?.trim().toLowerCase() ?? '';
    return (
      !recurringServiceNames.has(serviceName) &&
      item.service_type?.trim().toLowerCase() === 'inpatient' &&
      Boolean(item.intervention_code?.trim())
    );
  });
  const scopedPayments = patientPayments;
  const scopedDiagnosis = amrsVisitDiagnosis;
  const activePomsfSchemes = schemes.filter(
    (scheme) => /^(pomsf(?:[-\s].*)?|usalama|tsc)$/i.test(scheme.schemeName.trim()) && scheme.coverage?.status === '1',
  );
  const hasActivePomsf = isPomsfActive(activePomsfSchemes);
  const defaultPolicyNumber = activePomsfSchemes[0]?.policy?.number ?? '';
  const setCoverage = useCallback(
    async (principalCrId: string, policyNumber: string) => {
      try {
        const response = await fetchPomsfBalance(principalCrId, locationUuid);
        if (!response?.memberPolicies?.length) {
          showSnackbar({
            kind: 'error',
            title: 'Unable to set effective coverage',
            subtitle: 'Kindly contact HIE to have memberPolicies configured correctly.',
          });
          return;
        }

        const payload: PomsfCoveragePayload = {
          principalCrId,
          consentToken,
          policyNumber,
          locationUuid,
        };
        const result = await setEffectiveCoverage(payload);
        if (result.success) {
          showSnackbar({
            kind: 'success',
            title: 'Effective coverage set successfully',
          });
        } else {
          showSnackbar({
            kind: 'error',
            title: 'Error setting effective coverage',
            subtitle: ('message' in result && result.message) || 'An error occurred while setting effective coverage.',
          });
        }
      } catch (error: any) {
        showSnackbar({
          kind: 'error',
          title: 'Error setting effective coverage',
          subtitle: error.message || 'An error occurred while setting effective coverage.',
        });
      }
    },
    [consentToken, locationUuid],
  );

  useEffect(() => {
    if (!claimsVisit?.member_number || !locationUuid) {
      return;
    }

    let active = true;
    getClientEligibityStatus({
      requestIdNumber: claimsVisit.member_number,
      requestIdType: '3',
      locationUuid,
    })
      .then((eligibility) => {
        if (!active) {
          return;
        }

        setSchemes(eligibility?.schemes ?? []);

        const confirmedActiveSchemes = (eligibility?.schemes ?? []).filter(
          (scheme) =>
            /^(pomsf(?:[-\s].*)?|usalama|tsc)$/i.test(scheme.schemeName.trim()) && scheme.coverage?.status === '1',
        );
        const policyNumber = confirmedActiveSchemes[0]?.policy?.number ?? '';

        if (confirmedActiveSchemes.length === 1 && policyNumber) {
          void setCoverage(claimsVisit.member_number, policyNumber);
        } else if (confirmedActiveSchemes.length > 1) {
          setShowEffectiveCoverageModal(true);
        }
      })
      .catch(() => {
        if (active) {
          setSchemes([]);
        }
      });

    return () => {
      active = false;
    };
  }, [claimsVisit?.member_number, locationUuid, setCoverage]);

  if (!patientBillDetails && !patientPayments) {
    return <>No Data</>;
  }

  function handleBillItemPayment(patientBillDetail: PatientFacilityBillDetails) {
    setSelectedBillItem(patientBillDetail);
    setShowPaymentModal(true);
  }
  function handleClosePayModal() {
    setShowPaymentModal(false);
  }
  function handleSuccessfullPayment() {
    invalidatePatientBillDetails();
    handleClosePayModal();
  }
  function handleClaimLineAddition(patientBillDetail: PatientFacilityBillDetails) {
    setSelectedBillItem(patientBillDetail);
    setShowAddClaimLineModal(true);
  }

  function handleProtocalAddition(patientBillDetail: PatientFacilityBillDetails) {
    setSelectedBillItem(patientBillDetail);
    setShowAddClaimLineModal(true);
  }
  function handleCloseAddClaimItemModal() {
    setShowAddClaimLineModal(false);
  }
  function handleCloseEffectiveCoverageModal() {
    setShowEffectiveCoverageModal(false);
  }
  function handleEffectiveCoverageSuccess(selectedPolicyNumber: string) {
    if (claimsVisit?.member_number) {
      void setCoverage(claimsVisit.member_number, selectedPolicyNumber);
    }
  }
  function getConsultationBillIntervantionCode() {
    if (!patientBillDetails || patientBillDetails.length === 0) {
      return '';
    }
    const consultationBill = patientBillDetails.find((b) => {
      return b.billable_service?.toLocaleLowerCase()?.trim()?.includes('consultation');
    });
    if (consultationBill && consultationBill?.intervention_code) {
      return consultationBill.intervention_code;
    } else {
      const firstIntervention = patientBillDetails?.find((i) => !!i.intervention_code);
      return firstIntervention?.intervention_code ?? '';
    }
  }
  function onSuccess() {
    handleCloseAddClaimItemModal();
    invalidateProviderClaimPreview();
    invalidatePatientBillDetails();
  }

  function interventionAddedToClaimLine(b: PatientFacilityBillDetails) {
    return !b.intervention_code || b.has_claim_line !== 0;
  }

  function hasCaseBasedClaimLine(b: PatientFacilityBillDetails) {
    const code = normalizeInterventionCode(b.intervention_code);
    const intervention = claimsVisit?.interventions?.find(
      (item) => normalizeInterventionCode(item.intervention_code) === code,
    );
    return Boolean(
      code &&
      b.service_type !== 'EMERGENCY' &&
      isCaseBased(intervention?.intervention_payment_mechanism ?? '') &&
      hasActiveClaimLine(claimsVisit?.invoices, code),
    );
  }

  const addBillItemButton =
    isInpatientVisit && billUuid ? (
      <ExtensionSlot
        state={{
          billUuid,
          patientUuid,
          visitUuid,
          locationUuid,
          consentToken,
          preferredInterventionCode: inpatientReferenceBillItem?.intervention_code,
          existingInterventionLines: scopedBillDetails
            .filter((item) => item.cashier_bill_line_item_uuid && item.intervention_code?.trim())
            .map((item) => ({
              lineItemUuid: item.cashier_bill_line_item_uuid,
              interventionCode: item.intervention_code,
            })),
          admissionDate,
          dischargeDate,
          defaultPaymentModeName,
          alreadyBilledServiceNames,
          onBillItemsAdded,
        }}
        name="add-bill-item-button-slot"
      />
    ) : null;

  const billDetailsLayout = (
    <div className={styles.billDetailsLayout}>
      {scopedBillDetails.length > 0 ? (
        <div className={styles.billRow}>
          <SectionHeading title="Bill items" count={scopedBillDetails.length} />
          <div className={styles.tableCard}>
            <Table aria-label="Bill items" size="sm" useZebraStyles>
              <TableHead>
                <TableRow>
                  <TableHeader className={styles.numCol}>#</TableHeader>
                  <TableHeader>Bill item</TableHeader>
                  <TableHeader>Intervention code</TableHeader>
                  <TableHeader>Order no.</TableHeader>
                  <TableHeader>Service type</TableHeader>
                  <TableHeader>Payer</TableHeader>
                  <TableHeader>Payment status</TableHeader>
                  <TableHeader>Prescription status</TableHeader>
                  <TableHeader>Dispense status</TableHeader>
                  <TableHeader className={styles.amountCol}>Qty</TableHeader>
                  <TableHeader className={styles.amountCol}>Total</TableHeader>
                  <TableHeader className={styles.rowAction}>
                    <span className={styles.srOnly}>Actions</span>
                  </TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {scopedBillDetails.map((b, index) => {
                  const billableServiceName = b.billable_service?.trim().toLowerCase() ?? '';
                  const isRecurringBillableService = recurringServiceNames.has(billableServiceName);
                  const displayedInterventionCode = isRecurringBillableService
                    ? inpatientReferenceBillItem?.intervention_code || b.intervention_code
                    : b.intervention_code;
                  const displayedServiceType = isRecurringBillableService
                    ? inpatientReferenceBillItem?.service_type || b.service_type
                    : b.service_type;

                  return (
                    <TableRow key={b.cashier_bill_line_item_uuid || `${b.patient_uuid}-${index}`}>
                      <TableCell className={styles.numCol}>{index + 1}</TableCell>
                      <TableCell>{b.billable_service}</TableCell>
                      <TableCell className={styles.nowrap}>{displayedInterventionCode || '—'}</TableCell>
                      <TableCell className={styles.nowrap}>{b.order_no || '—'}</TableCell>
                      <TableCell>{humanize(displayedServiceType)}</TableCell>
                      <TableCell>
                        {b.payment_scheme ? (
                          <Tag size="sm" type="teal">
                            {b.payment_scheme}
                          </Tag>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>
                        {b.payment_status ? (
                          <Tag size="sm" type={payerTagType(b.payment_status)}>
                            {humanize(b.payment_status)}
                          </Tag>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>{formatOrderStatus(b.prescription_status)}</TableCell>
                      <TableCell>{formatOrderStatus(b.dispense_status)}</TableCell>
                      <TableCell className={styles.amountCol}>{b.item_quantity}</TableCell>
                      <TableCell className={styles.amountCol}>{formatKes(b.item_total_price)}</TableCell>
                      <TableCell className={styles.rowAction}>
                        {!isRecurringBillableService &&
                          !(b.status == 'PAID' || b.paid_status == 'PAID') &&
                          !b.intervention_code && (
                            <Button size="sm" kind="tertiary" onClick={() => handleBillItemPayment(b)}>
                              Pay
                            </Button>
                          )}
                        {(!isRecurringBillableService || hasActivePomsf) && b.intervention_code?.trim() ? (
                          claimsVisit ? (
                            claimsVisit.workflow_state === 'DRAFT' ? (
                              !interventionAddedToClaimLine(b) &&
                              !hasCaseBasedClaimLine(b) && (
                                <Button
                                  size="sm"
                                  kind="tertiary"
                                  onClick={() =>
                                    b.service_type === 'EMERGENCY'
                                      ? handleProtocalAddition(b)
                                      : handleClaimLineAddition(b)
                                  }
                                >
                                  {b.service_type === 'EMERGENCY' ? 'Add Protocol' : 'Add Claim Line'}
                                </Button>
                              )
                            ) : (
                              <Tag size="sm">{humanize(claimsVisit.workflow_state)}</Tag>
                            )
                          ) : (
                            <></>
                          )
                        ) : (
                          <></>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : null}

      {scopedPayments.length > 0 ? (
        <div className={styles.billRow}>
          <SectionHeading title="Payments" count={scopedPayments.length} />
          <div className={styles.tableCard}>
            <Table aria-label="Payments" size="sm" useZebraStyles>
              <TableHead>
                <TableRow>
                  <TableHeader className={styles.numCol}>#</TableHeader>
                  <TableHeader>Payment type</TableHeader>
                  <TableHeader className={styles.amountCol}>Amount</TableHeader>
                  <TableHeader className={styles.amountCol}>Amount tendered</TableHeader>
                  <TableHeader>Date / time</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {scopedPayments.map((p, index) => (
                  <TableRow key={p.cashier_bill_payment_uuid}>
                    <TableCell className={styles.numCol}>{index + 1}</TableCell>
                    <TableCell>{p.payment_mode}</TableCell>
                    <TableCell className={styles.amountCol}>{formatKes(p.amount)}</TableCell>
                    <TableCell className={styles.amountCol}>{formatKes(p.amount_tendered)}</TableCell>
                    <TableCell className={styles.nowrap}>{formatDate(parseDate(p.payment_time))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : null}

      {scopedDiagnosis.length > 0 ? (
        <div className={styles.billRow}>
          <SectionHeading title="Diagnosis" count={scopedDiagnosis.length} />
          <div className={styles.tableCard}>
            <VisitDiagnosisDetails
              amrsVisitDiagnosis={scopedDiagnosis}
              consentToken={consentToken}
              locationUuid={locationUuid}
              interventionCode={setDiagnosisInterventionCode}
              claimsVisit={claimsVisit}
            />
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {addBillItemButton}

      {billDetailsLayout}

      {showPaymentModal && selectedBillItem && (
        <BillItemPaymentModal
          open={showPaymentModal}
          billItem={selectedBillItem}
          onClose={handleClosePayModal}
          onPay={handleSuccessfullPayment}
        />
      )}
      {showAddClaimLineModal && selectedBillItem && (
        <AddClaimLineModal
          open={showAddClaimLineModal}
          billItem={selectedBillItem}
          onClose={handleCloseAddClaimItemModal}
          onSuccess={onSuccess}
          locationUuid={locationUuid}
          consentToken={consentToken}
          memberNumber={claimsVisit?.member_number}
          visitIntervention={claimsVisit?.interventions?.find(
            (intervention) =>
              normalizeInterventionCode(intervention.intervention_code) ===
              normalizeInterventionCode(selectedBillItem.intervention_code),
          )}
        />
      )}
      {showEffectiveCoverageModal && claimsVisit && (
        <SetEffectivePomsfCoverageModal
          open={showEffectiveCoverageModal}
          onClose={handleCloseEffectiveCoverageModal}
          onSuccess={handleEffectiveCoverageSuccess}
          locationUuid={locationUuid}
          consentToken={consentToken}
          memberNumber={claimsVisit.member_number}
          policyNumber={defaultPolicyNumber}
          schemes={activePomsfSchemes}
        />
      )}
    </>
  );
};
export default BillDetails;
