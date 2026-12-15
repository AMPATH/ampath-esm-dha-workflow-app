import React, { useEffect, useMemo, useState, useCallback } from 'react';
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
  useActiveVisitEncounterUuids,
} from './admissions.resource';
import {
  type Disposition,
  type AdmissionLocationData,
  type BedLayout,
  type FhirEncounter,
  type FhirEncounterBundle,
  type FacilityEncounterBill,
  type FacilityAdmissionRequest,
} from './types';
import AdmittedPatientsList from './admitted-list/admitted-patients-list';
import AdmissionsRequestList from './admission-request-list/admission-request-list';
import { AdmissionEncounterTypeUuids } from './constants';
import DischargedList from './discharged-list/discharged-list';
import AwaitingDischargeList from './awaiting-discharge-list/awaiting-discharge-list';
import { type ConfigObject } from '../config-schema';
import dayjs from 'dayjs';
import FacilityAndWorkerSlot from '../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import LiveStatus from '../shared/ui/live-status/live-status.component';
import AdmittedList from './bed-assigment-request/bed-assignment-request-list';
import BedAssignmentRequestList from './bed-assigment-request/bed-assignment-request-list';

/** Index of the Admitted tab, opened from the Beds tile's "View admitted" link. */
const TAB_ADMITTED = 1;

const AdmissionsDashboard: React.FC = () => {
  const [dashboardData, setDashboardData] = useState<AdmissionLocationData>(null);
  const [admissionRequests, setAdmissionRequests] = useState<FacilityAdmissionRequest[]>([]);
  const [admissionListData, setAdmissionListData] = useState<Disposition[]>([]);
  const [admittedPatientsData, setAdmittedPatientsData] = useState<BedLayout[]>([]);
  const [facilityBills, setFacilityBills] = useState<FacilityEncounterBill[]>([]);
  const [dischargeEncounterBundle, setDischargeEncounterBundle] = useState<FhirEncounterBundle>();
  const [awaitingDischargeEncounterBundle, setAwaitingDischargeEncounterBundle] = useState<FhirEncounterBundle>();
  const [loading, setLoading] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);
  const session = useSession();
  const locationUuid = session.sessionLocation.uuid;
  const { maternityDischargeEncounterTypeUuid } = useConfig<ConfigObject>();
  const { activeVisitEncounterUuids } = useActiveVisitEncounterUuids(locationUuid);
  const sortedDischargeEncounters = useMemo(() => generateDischargeEncounters(), [dischargeEncounterBundle]);

  const getPatient = (patients: Patient[]) => {
    if (patients) {
      return patients[0];
    }
  };

  const { awaiting, admitted } = useMemo(() => {
    if (admittedPatientsData && awaitingDischargeEncounterBundle) {
      const fhirEntries = awaitingDischargeEncounterBundle.entry;
      let patientUuids = [];
      if (fhirEntries) {
        fhirEntries.forEach((fe) => {
          const resource = fe.resource;
          if (resource && resource.resourceType === 'Encounter') {
            const subject = resource.subject.reference.split('/');
            const patientUuid = subject[1];
            patientUuids.push(patientUuid);
          }
        });
      }

      const awaiting = admittedPatientsData.filter((p) => patientUuids.includes(getPatient(p.patients)?.uuid));
      const admitted = admittedPatientsData.filter((p) => !patientUuids.includes(getPatient(p.patients)?.uuid));

      return {
        awaiting,
        admitted,
      };
    }
    return {
      awaiting: [],
      admitted: [],
    };
  }, [admittedPatientsData, awaitingDischargeEncounterBundle]);

  useEffect(() => {
    fetchData();
  }, [locationUuid]);

  useEffect(() => {
    if (activeVisitEncounterUuids.length > 0) {
      getAwaitingDischargeEncounters();
      getDisachargedEncounters();
    }
  }, [activeVisitEncounterUuids]);

  const fetchData = async () => {
    setLoading(true);
    // Same requests as before, run together; the status line reports when they've all answered.
    const results = await Promise.allSettled([
      getDashboardData(),
      getAdmissionRequests(),
      getFacilityEncounterBills(),
      getAwaitingDischargeEncounters(),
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
  const getAwaitingDischargeEncounters = useCallback(async () => {
    const res = await getDichargedEncounters(maternityDischargeEncounterTypeUuid, locationUuid);

    if (res && res.entry) {
      const filteredEntries = res.entry.filter((entry) => {
        const resource = entry.resource;
        return resource && resource.resourceType === 'Encounter' && activeVisitEncounterUuids.includes(resource.id);
      });
      setAwaitingDischargeEncounterBundle({
        ...res,
        entry: filteredEntries,
        total: filteredEntries.length,
      });
    } else {
      setAwaitingDischargeEncounterBundle(res);
    }
  }, [maternityDischargeEncounterTypeUuid, locationUuid, activeVisitEncounterUuids]);

  const getDisachargedEncounters = useCallback(async () => {
    const res = await getDichargedEncounters(AdmissionEncounterTypeUuids.DISCHARGE_ENCOUNTER_TYPE_UUID, locationUuid);
    setDischargeEncounterBundle(res);
  }, [locationUuid, activeVisitEncounterUuids]);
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
    const res = await fetchFacilityEncounterBills(locationUuid, maternityDischargeEncounterTypeUuid, billingFrom);
    setFacilityBills(res);
    setLoading(false);
  };
  const getAdmissionRequests = async () => {
    const admissionRequests = await fetchFacilityAdmissionRequests(locationUuid);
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
      // This list loads its own patients, so there's no count to show on the tab.
      label: 'Awaiting Discharge',
      content: (
        <AwaitingDischargeList locationUuid={locationUuid} refresh={handleRefresh} facilityBills={facilityBills} />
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
