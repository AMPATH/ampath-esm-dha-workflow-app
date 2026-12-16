import React, { useEffect, useMemo, useState } from 'react';
import styles from './admissions-dashboard.component.scss';
import StatCard from '../shared/ui/stat-card/stat-card.component';
import AgregateStatCard from '../shared/ui/aggregate-stat-card/aggregate-stat-card';
import { DataTableSkeleton, SkeletonText, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { type Patient, useConfig, useSession, InPatientPictogram } from '@openmrs/esm-framework';
import {
  fetchFacilityEncounterBills,
  getAdmissionLoactionData,
  getAdmissionRequests,
  getAdmittedPatientsData,
  getDichargedEncounters,
  fetchFacilityAdmissionRequests,
  fetchPatientsAwaitingDischarge,
  acrossLocations,
  useAdmissionLocationScope,
} from './admissions.resource';
import {
  type Disposition,
  type AdmissionLocationData,
  type BedLayout,
  type FhirEncounter,
  type FhirEncounterBundle,
  type FacilityEncounterBill,
  type FacilityAdmissionRequest,
  type AwaitingDischargePatientList,
} from './types';
import AdmittedPatientsList from './admitted-list/admitted-patients-list';
import AdmissionsRequestList from './admission-request-list/admission-request-list';
import DischargedList from './discharged-list/discharged-list';
import AwaitingDischargeList from './awaiting-discharge-list/awaiting-discharge-list';
import { type ConfigObject } from '../config-schema';
import dayjs from 'dayjs';
import FacilityAndWorkerSlot from '../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import LiveStatus from '../shared/ui/live-status/live-status.component';
import AdmittedList from './bed-assigment-request/bed-assignment-request-list';
import BedAssignmentRequestList from './bed-assigment-request/bed-assignment-request-list';
import ConfiguredUuidWarning from './config/configured-uuid-warning.component';

/** Index of the Admitted tab, opened from the Beds tile's "View admitted" link. */
const TAB_ADMITTED = 1;

const AdmissionsDashboard: React.FC = () => {
  const [dashboardData, setDashboardData] = useState<AdmissionLocationData>(null);
  const [admissionRequests, setAdmissionRequests] = useState<FacilityAdmissionRequest[]>([]);
  const [admissionListData, setAdmissionListData] = useState<Disposition[]>([]);
  const [admittedPatientsData, setAdmittedPatientsData] = useState<BedLayout[]>([]);
  const [facilityBills, setFacilityBills] = useState<FacilityEncounterBill[]>([]);
  const [dischargeEncounterBundle, setDischargeEncounterBundle] = useState<FhirEncounterBundle>();
  const [awaitingDischargePatients, setAwaitingDischargePatients] = useState<AwaitingDischargePatientList[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);
  const session = useSession();
  const locationUuid = session.sessionLocation.uuid;
  const { maternityDischargeEncounterTypeUuid, adt } = useConfig<ConfigObject>();
  // The login location is the hospital; patients are admitted to its wards (child locations). Every count covers both.
  const { locationUuids } = useAdmissionLocationScope(locationUuid, adt.includeChildLocations, adt.childLocationDepth);
  const scopeKey = locationUuids.join(',');
  const sortedDischargeEncounters = useMemo(() => generateDischargeEncounters(), [dischargeEncounterBundle]);

  const getPatient = (patients: Patient[]) => {
    if (patients) {
      return patients[0];
    }
  };

  // A patient is awaiting discharge exactly when they are on the Awaiting Discharge list (same source as that tab),
  // so every admitted patient shows in one tab only.
  const { admitted } = useMemo(() => {
    const awaitingPatientUuids = new Set(awaitingDischargePatients.map((p) => p.person_uuid));
    return {
      admitted: (admittedPatientsData ?? []).filter((p) => !awaitingPatientUuids.has(getPatient(p.patients)?.uuid)),
    };
  }, [admittedPatientsData, awaitingDischargePatients]);

  useEffect(() => {
    if (scopeKey) {
      fetchData();
    }
  }, [scopeKey]);

  const fetchData = async () => {
    setLoading(true);
    // Same requests as before, run together; the status line reports when they've all answered.
    const results = await Promise.allSettled([
      getDashboardData(),
      getAdmissionRequests(),
      getFacilityEncounterBills(),
      getAwaitingDischargePatients(),
      getAdmittedPatients(),
      getDisachargedEncounters(),
    ]);
    setRefreshFailed(results.some((r) => r.status === 'rejected'));
    setLastUpdated(new Date());
    setLoading(false);
  };
  const getDashboardData = async () => {
    const res = await getAdmissionLoactionData(locationUuid);
    setDashboardData(res);
    setLoading(false);
  };
  const getFreeBeds = (dashboardData: AdmissionLocationData): number => {
    return (dashboardData?.totalBeds ?? 0) - (dashboardData.occupiedBeds ?? 0);
  };
  const getBedOccupancy = (dashboardData: AdmissionLocationData): number => {
    if (!dashboardData?.totalBeds) return 0; // no beds set up: 0%, not NaN
    return parseFloat(((dashboardData.occupiedBeds / dashboardData.totalBeds) * 100).toFixed(2));
  };
  const getAdmittedPatients = async () => {
    const res = await getAdmittedPatientsData(locationUuid);
    setAdmittedPatientsData(res);
    setLoading(false);
  };
  const getAwaitingDischargePatients = async () => {
    const rows = await acrossLocations(locationUuids, fetchPatientsAwaitingDischarge, (r) => r.person_uuid);
    setAwaitingDischargePatients(rows);
  };

  const getDisachargedEncounters = async () => {
    const res = await getDichargedEncounters(adt.encounterTypes.discharge, scopeKey);
    setDischargeEncounterBundle(res);
  };
  function generateDischargeEncounters(): FhirEncounter[] {
    if (dischargeEncounterBundle && dischargeEncounterBundle.entry) {
      const fhirEntries = dischargeEncounterBundle.entry ?? [];
      let dischargeEncounters: FhirEncounter[] = [];
      fhirEntries?.forEach((fe) => {
        const resource = fe.resource;
        if (resource && resource.resourceType === 'Encounter') {
          dischargeEncounters.push(resource);
        }
      });
      // order encounters in desc order
      const sortedEnc = dischargeEncounters.sort((a, b) => {
        return new Date(b.period.start).getTime() - new Date(a.period.start).getTime();
      });
      return sortedEnc;
    } else {
      return [];
    }
  }
  const getFacilityEncounterBills = async () => {
    const billingFrom = dayjs().subtract(1, 'day').format('YYYY-MM-DD');
    const res = await acrossLocations(
      locationUuids,
      (uuid) => fetchFacilityEncounterBills(uuid, maternityDischargeEncounterTypeUuid, billingFrom),
      (b) => `${b.bill_uuid}|${b.patient_uuid}`,
    );
    setFacilityBills(res);
    setLoading(false);
  };
  const getAdmissionRequests = async () => {
    const admissionRequests = await acrossLocations<FacilityAdmissionRequest>(
      locationUuids,
      fetchFacilityAdmissionRequests,
      (r) => `${r.patient_uuid}|${r.location_uuid}|${r.visit_uuid}`,
    );
    if (admissionRequests) {
      setAdmissionRequests(admissionRequests);
    } else {
      setAdmissionRequests([]);
    }
  };
  const handleRefresh = () => {
    fetchData();
  };
  /** Nothing has answered yet: skeletons instead of zeros and empty tables. */
  const firstLoad = !lastUpdated;

  const tabs: { label: string; count?: number; content: React.ReactNode }[] = [
    {
      label: 'Admission Requests',
      count: admissionRequests?.length ?? 0,
      content: (
        <AdmissionsRequestList
          admissionRequests={admissionRequests ?? []}
          bedLayouts={admittedPatientsData}
          refresh={handleRefresh}
        />
      ),
    },
    {
      label: 'Admitted',
      // Patients in beds, not beds: the layout lists every bed in the ward, empty ones included
      count: admitted.reduce((n, bed) => n + (bed.patients?.length ?? 0), 0),
      content: <AdmittedPatientsList admittedPatientsData={admitted} refresh={handleRefresh} />,
    },
    {
      label: 'Awaiting Discharge',
      count: awaitingDischargePatients.length,
      content: (
        <AwaitingDischargeList
          patients={awaitingDischargePatients}
          refresh={handleRefresh}
          facilityBills={facilityBills}
        />
      ),
    },
    {
      label: 'Discharged',
      count: sortedDischargeEncounters.length,
      content: <DischargedList dischargedEncounters={sortedDischargeEncounters} refresh={handleRefresh} />,
    },
  ];

  return (
    <div className={styles.admissionsLayout}>
      <FacilityAndWorkerSlot title="Admissions" illustration={<InPatientPictogram />} />
      <ConfiguredUuidWarning />

      <div className={styles.overview}>
        {/* ---------- Overview bar (same as Triage's "Queue overview") ---------- */}
        <div className={styles.toolbar}>
          <h5 className={styles.sectionTitle}>Admissions overview</h5>
          <LiveStatus
            lastUpdated={lastUpdated}
            failed={refreshFailed}
            refreshing={loading}
            onRefresh={handleRefresh}
            refreshLabel="Refresh admissions"
            live={false}
          />
        </div>

        {/* ---------- Tiles: same layout as Triage (wide breakdown tile, then two small ones) ---------- */}
        <div className={styles.statsSection}>
          <div className={styles.aggregate}>
            <AgregateStatCard
              title="Beds"
              label="Ward"
              totalCount={dashboardData?.totalBeds ?? 0}
              stats={[
                { title: 'Admitted patients', count: dashboardData?.occupiedBeds ?? 0 },
                { title: 'Free beds', count: dashboardData ? getFreeBeds(dashboardData) : 0 },
              ]}
              breakdownLabel="Beds in use and free"
              onStatDetailsRequest={() => setSelectedTab(TAB_ADMITTED)}
              detailsLabel="View admitted"
              loading={firstLoad}
            />
          </div>
          <StatCard
            title="Bed occupancy"
            label="Now"
            count={dashboardData ? getBedOccupancy(dashboardData) : 0}
            other="%"
            loading={firstLoad}
          />
          <StatCard title="Admission requests" label="Now" count={admissionRequests?.length ?? 0} loading={firstLoad} />
        </div>
      </div>

      {/* ---------- Lists: edge-to-edge tab band, like the Triage room tabs ---------- */}
      <div className={styles.contentSection}>
        {firstLoad ? (
          <div aria-busy="true" aria-label="Loading admissions">
            <div className={styles.tabSkeleton}>
              <SkeletonText className={styles.tabSkeletonText} />
            </div>
            <div className={styles.tablePanel}>
              <DataTableSkeleton columnCount={6} rowCount={5} showHeader={false} showToolbar={false} />
            </div>
          </div>
        ) : (
          <Tabs selectedIndex={selectedTab} onChange={({ selectedIndex }) => setSelectedTab(selectedIndex)}>
            <TabList contained aria-label="Admission lists">
              {tabs.map((t) => (
                <Tab key={t.label}>
                  {t.label} {t.count !== undefined && <span className={styles.tabCount}>{t.count}</span>}
                </Tab>
              ))}
            </TabList>
            <TabPanels>
              {tabs.map((t) => (
                <TabPanel key={t.label}>
                  <div className={styles.tablePanel}>{t.content}</div>
                </TabPanel>
              ))}
            </TabPanels>
          </Tabs>
        )}
      </div>
    </div>
  );
};
export default AdmissionsDashboard;
