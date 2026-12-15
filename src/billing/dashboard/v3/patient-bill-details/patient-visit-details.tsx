import React, { useEffect, useMemo, useState } from 'react';
import {
  type PatientFacilityBillDetails,
  type PatientBillVisit,
  type ClaimsVisit,
  type PatientPayment,
  type PatientPaymentsDto,
} from '../types';
import {
  fetchMaternityDiagnosis,
  fetchPatientBillDetails,
  fetchPatientBillPayments,
  fetchPatientDiagnosis,
  fetchPatientEncounterDiagnosis,
  fetchPatientVisits,
  useInvalidatePatientBillDetails,
  usePatientBillDetails,
} from '../../../billing-claims.resource';
import { ContentSwitcher, Switch, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { showSnackbar } from '@openmrs/esm-framework';
import VisitPicker from './visit-picker/visit-picker.component';
import TableSkeleton from '../../v2/shared/table-skeleton.component';
import EmptyState from '../../v2/shared/empty-state.component';
import { FinalizeBillContent } from '../finalize-bill/finalize-bill.component';

import styles from './patient-visit.scss';
import BillDetails from './bill-details/bill-details';
import PatientClaimDetails from './claim-details/patient-claim-details.component';
import { type AmrsMaternityDiagnosisDto, type AmrsVisitDiagnosisDto, type AmrsVisitDiagnosis } from '../../../types';
import { useTranslation } from 'react-i18next';

interface PatientVisitDetailsComponentProps {
  patientUuid: string;
  billingDate: string;
  locationUuid: string;
}

const PatientVisitDetailsComponent: React.FC<PatientVisitDetailsComponentProps> = ({
  patientUuid,
  locationUuid,
  billingDate,
}) => {
  const { t } = useTranslation();
  const [patientVisits, setPatientVisits] = useState<PatientBillVisit[]>([]);
  const [selectedVisitUuid, setSelectedVisitUuid] = useState<string>('');
  const [claimDetails, setClaimDetails] = useState([]);
  const [claimsVisit, setClaimsVisit] = useState<ClaimsVisit>();
  const [patientBillPayments, setPatientBillPayments] = useState<PatientPayment[]>([]);
  const [visitDiagnosis, setVisitDiagnosis] = useState<AmrsVisitDiagnosis[]>([]);
  const [maternityDiagnosis, setMaternityDiagnosis] = useState<AmrsVisitDiagnosis[]>([]);
  const [encounterDiagnosis, setEncounterDiagnosis] = useState<AmrsVisitDiagnosis[]>([]);
  const patientAmrsVisitDiagnosis = useMemo(
    () => [...visitDiagnosis, ...maternityDiagnosis, ...encounterDiagnosis],
    [visitDiagnosis, maternityDiagnosis, encounterDiagnosis],
  );
  const [visitDiagnosisLoading, setVisitDiagnosisLoading] = useState<boolean>(true);
  const [maternityDiagnosisLoading, setMaternityDiagnosisLoading] = useState<boolean>(true);
  const [encounterDiagnosisLoading, setEncounterDiagnosisLoading] = useState<boolean>(true);
  const diagnosisLoading = visitDiagnosisLoading || maternityDiagnosisLoading || encounterDiagnosisLoading;
  const [consentToken, setConsentToken] = useState<string>('');
  const [selectedTab, setSelectedTab] = useState(0);
  const [selectedBillIndex, setSelectedBillIndex] = useState(0);

  const { results: patientBillDetails, isLoading, isValidating } = usePatientBillDetails(selectedVisitUuid);
  const invalidatePatientBillDetails = useInvalidatePatientBillDetails();
  const billUuids = Array.from(new Set((patientBillDetails ?? []).map((bill) => bill.bill_uuid).filter(Boolean)));

  const getPatientVisits = async () => {
    const res = await fetchPatientVisits(patientUuid, billingDate, locationUuid);
    setPatientVisits(res);
    if (res && res.length > 0) {
      const visit = res[0];
      setSelectedVisitUuid(visit?.visit_uuid ?? '');
      setConsentToken(visit.consent_token ?? '');
    }
  };

  const handVisitTypeChange = (value: any) => {
    const selectedVisit = patientVisits.find((v) => {
      return v.visit_uuid === value;
    });
    setSelectedVisitUuid(selectedVisit?.visit_uuid ?? '');
    setConsentToken(selectedVisit?.consent_token ?? '');
    setSelectedBillIndex(0);
  };

  useEffect(() => {
    if (locationUuid && patientUuid && billingDate) {
      getPatientPayments();
      getPatientAmrsVisitDiagnosis();
      getPatientAmrsMaternityDiagnosis();
      getPatientAmrsEncounterDiagnosis();
    }
  }, [locationUuid, patientUuid, billingDate]);

  useEffect(() => {
    if (patientUuid && locationUuid && billingDate) {
      getPatientVisits();
    }
  }, [locationUuid, patientUuid, billingDate]);

  function onLoadingClaimVisit(claimVisit: ClaimsVisit) {
    if (claimVisit) {
      setClaimsVisit(claimVisit);
    }
  }

  async function getPatientPayments() {
    const patientPaymentPayload = getPatientPaymentsPayload();
    try {
      const resp = await fetchPatientBillPayments(patientPaymentPayload);
      if (resp && resp.length > 0) {
        setPatientBillPayments(resp);
      } else {
        setPatientBillPayments([]);
      }
    } catch (error) {
      showSnackbar({
        title: 'Error fetching patient bill payments',
        kind: 'error',
        subtitle: 'An error occurred while fetching the patient bill payments',
      });
    }
  }
  function getPatientPaymentsPayload(): PatientPaymentsDto {
    return {
      patientUuid: patientUuid,
      billingDate: billingDate,
    };
  }

  async function getPatientAmrsVisitDiagnosis() {
    setVisitDiagnosisLoading(true);
    const amrsVisitDiagnosisPayload = getPatientAmrsVisitDiagnosisPayload();
    try {
      const resp = await fetchPatientDiagnosis(amrsVisitDiagnosisPayload);
      setVisitDiagnosis(resp ?? []);
    } catch (error) {
      showSnackbar({
        title: 'Error fetching patient diagnosis',
        kind: 'error',
        subtitle: 'An error occurred while fetching the patient diagnosis',
      });
    } finally {
      setVisitDiagnosisLoading(false);
    }
  }
  async function getPatientAmrsMaternityDiagnosis() {
    setMaternityDiagnosisLoading(true);
    const amrsMaternityDiagnosisPayload = getPatientAmrsMaternityDiagnosisPayload();
    try {
      const resp: any = await fetchMaternityDiagnosis(amrsMaternityDiagnosisPayload);
      const results = (resp ?? [])
        .filter((r) => r?.uuid != null)
        .map((v) => ({ ...v, practitioner_identifier_type: 'National ID' }));
      setMaternityDiagnosis(results);
    } catch (error) {
      showSnackbar({
        title: 'Error fetching patient maternity diagnosis',
        kind: 'error',
        subtitle: 'An error occurred while fetching the patient maternity diagnosis',
      });
    } finally {
      setMaternityDiagnosisLoading(false);
    }
  }
  async function getPatientAmrsEncounterDiagnosis() {
    setEncounterDiagnosisLoading(true);
    const amrsMaternityDiagnosisPayload = getPatientAmrsVisitDiagnosisPayload();
    try {
      const resp: any = await fetchPatientEncounterDiagnosis(amrsMaternityDiagnosisPayload);
      const results = (resp ?? []).filter((r) => r?.uuid != null && r?.dx_rank === 2).map((v) => ({ ...v }));
      setEncounterDiagnosis(results);
    } catch (error) {
      showSnackbar({
        title: 'Error fetching patient encounter diagnosis',
        kind: 'error',
        subtitle: 'An error occurred while fetching the patient encounter diagnosis',
      });
    } finally {
      setEncounterDiagnosisLoading(false);
    }
  }
  function getPatientAmrsVisitDiagnosisPayload(): AmrsVisitDiagnosisDto {
    return {
      patientUuid: patientUuid,
      visitDate: billingDate,
      locationUuid: locationUuid,
    };
  }
  function getPatientAmrsMaternityDiagnosisPayload(): AmrsMaternityDiagnosisDto {
    return {
      patientUuid: patientUuid,
      billingDate: billingDate,
    };
  }

  const billsLoading = (isLoading || isValidating) && !patientBillDetails;
  const activeBillUuid = billUuids[Math.min(selectedBillIndex, billUuids.length - 1)];

  return (
    <div className={styles.visitDetailsLayout}>
      {/* The visit: one line, or every visit on the date to choose from */}
      <VisitPicker visits={patientVisits} selectedVisitUuid={selectedVisitUuid} onSelect={handVisitTypeChange} />

      {!selectedVisitUuid ? (
        billsLoading || patientVisits.length === 0 ? (
          <TableSkeleton columns={6} />
        ) : null
      ) : (
        <Tabs selectedIndex={selectedTab} onChange={({ selectedIndex }) => setSelectedTab(selectedIndex)}>
          <TabList contained aria-label={t('billViews', 'Bill views')} className={styles.subTabs}>
            <Tab>{t('billDetails', 'Bill details')}</Tab>
            <Tab>{t('claim', 'Claim')}</Tab>
            <Tab>
              {t('openBill', 'Open bill')}
              {billUuids.length > 1 ? ` (${billUuids.length})` : ''}
            </Tab>
          </TabList>
          <TabPanels>
            <TabPanel>
              {billsLoading ? (
                <TableSkeleton columns={9} />
              ) : patientBillDetails?.length ? (
                <BillDetails
                  patientBillDetails={patientBillDetails}
                  patientPayments={patientBillPayments}
                  amrsVisitDiagnosis={patientAmrsVisitDiagnosis}
                  locationUuid={locationUuid}
                  consentToken={consentToken}
                  claimsVisit={claimsVisit}
                />
              ) : (
                <EmptyState message={t('noBillItems', 'No bill items for this visit')} />
              )}
            </TabPanel>
            <TabPanel>
              {/* Always mounted: it loads the claim visit that Bill details needs for "Add claim line" */}
              {locationUuid && consentToken ? (
                <PatientClaimDetails
                  locationUuid={locationUuid}
                  patientBillDetails={patientBillDetails}
                  consentToken={consentToken ?? ''}
                  onBillDetailsChange={() => invalidatePatientBillDetails()}
                  billingDate={billingDate}
                  onLoadingClaimVisit={onLoadingClaimVisit}
                  patientUuid={patientUuid}
                />
              ) : (
                <EmptyState
                  message={t('noShaClaim', 'No SHA claim for this visit')}
                  hint={t('noShaClaimHint', 'Only SHA visits with a consent token have a claim.')}
                />
              )}
            </TabPanel>
            <TabPanel>
              {/* Mounted only while open, so the bill isn't fetched until it's wanted */}
              {selectedTab === 2 &&
                (billsLoading ? (
                  <TableSkeleton columns={6} rows={3} />
                ) : billUuids.length === 0 ? (
                  <EmptyState
                    message={t('noOpenBill', 'No bill for this visit')}
                    hint={t('noOpenBillHint', 'A bill appears here once services are ordered for the visit.')}
                  />
                ) : (
                  <div className={styles.openBill}>
                    {billUuids.length > 1 ? (
                      <ContentSwitcher
                        size="sm"
                        selectedIndex={Math.min(selectedBillIndex, billUuids.length - 1)}
                        onChange={({ index }) => setSelectedBillIndex(index)}
                        className={styles.billSwitcher}
                      >
                        {billUuids.map((uuid, index) => (
                          <Switch key={uuid} name={uuid} text={t('billN', 'Bill {{n}}', { n: index + 1 })} />
                        ))}
                      </ContentSwitcher>
                    ) : null}
                    <FinalizeBillContent key={activeBillUuid} billUuid={activeBillUuid} />
                  </div>
                ))}
            </TabPanel>
          </TabPanels>
        </Tabs>
      )}
    </div>
  );
};

export default PatientVisitDetailsComponent;
