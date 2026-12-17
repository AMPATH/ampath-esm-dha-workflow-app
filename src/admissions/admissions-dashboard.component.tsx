import React, { useEffect, useMemo, useRef, useState } from 'react';
import styles from './admissions-dashboard.component.scss';
import StatCard from '../shared/ui/stat-card/stat-card.component';
import AgregateStatCard from '../shared/ui/aggregate-stat-card/aggregate-stat-card';
import { Button, DataTableSkeleton, SkeletonText, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { ArrowLeft } from '@carbon/react/icons';
import { type Patient, useConfig, useSession, InPatientPictogram, type Location } from '@openmrs/esm-framework';
import {
  fetchFacilityEncounterBills,
  getScopedBedData,
  fetchDischargeEncountersInRange,
  fetchFacilityAdmissionRequests,
  fetchPatientsAwaitingDischarge,
  acrossLocations,
  useAdmissionLocationScope,
} from './admissions.resource';
import {
  type ScopedBedData,
  type BedLayout,
  type FhirEncounter,
  type FacilityEncounterBill,
  type FacilityAdmissionRequest,
  type AwaitingDischargePatientList,
} from './types';
import AdmittedPatientsList from './admitted-list/admitted-patients-list';
import AdmissionsRequestList from './admission-request-list/admission-request-list';
import DischargedList from './discharged-list/discharged-list';
import { buildDischargedRows } from './discharged-list/discharged-rows';
import { type DischargeRange, defaultDischargeRange } from './discharged-list/discharge-range';
import AwaitingDischargeList from './awaiting-discharge-list/awaiting-discharge-list';
import { type ConfigObject } from '../config-schema';
import dayjs from 'dayjs';
import FacilityAndWorkerSlot from '../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import LiveStatus from '../shared/ui/live-status/live-status.component';
import ConfiguredUuidWarning from './config/configured-uuid-warning.component';

/** Index of the Admitted tab, opened from the Beds tile's "View admitted" link. */
const TAB_ADMITTED = 1;

interface admissionsDashboardProps {
  ward: Location;
  /** Returns to the ward list. */
  onBack?: () => void;
}

const AdmissionsDashboard: React.FC<admissionsDashboardProps> = ({ ward, onBack }) => {
  const [dashboardData, setDashboardData] = useState<ScopedBedData>(null);
  const [admissionRequests, setAdmissionRequests] = useState<FacilityAdmissionRequest[]>([]);
  const [admittedPatientsData, setAdmittedPatientsData] = useState<BedLayout[]>([]);
  const [facilityBills, setFacilityBills] = useState<FacilityEncounterBill[]>([]);
  const [dischargeEncounters, setDischargeEncounters] = useState<FhirEncounter[]>([]);
  const [dischargeTruncated, setDischargeTruncated] = useState(false);
  const [dischargedLoading, setDischargedLoading] = useState(false);
  const [awaitingDischargePatients, setAwaitingDischargePatients] = useState<AwaitingDischargePatientList[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);
  const session = useSession();
  const locationUuid = ward.uuid;
  const { maternityDischargeEncounterTypeUuid, adt, wardDischarge } = useConfig<ConfigObject>();
  // Discharges build up over time: the tab shows a date range, the configured number of days by default
  const [dischargeRange, setDischargeRange] = useState<DischargeRange>(() =>
    defaultDischargeRange(adt.discharged?.defaultDays ?? 7),
  );
  // The login location is the hospital; patients are admitted to its wards (child locations). Every count covers both.
  const { locationUuids } = useAdmissionLocationScope(locationUuid, adt.includeChildLocations, adt.childLocationDepth);
  const scopeKey = locationUuids.join(',');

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

  // Patients still holding a bed: a stay with only a discharge form is not fully discharged for them yet
  const dischargedRows = useMemo(() => {
    const inBeds = new Set<string>(awaitingDischargePatients.map((p) => p.person_uuid));
    (admittedPatientsData ?? []).forEach((bed) => (bed.patients ?? []).forEach((p) => inBeds.add(p.uuid)));
    return buildDischargedRows(dischargeEncounters, adt.encounterTypes.discharge, inBeds);
  }, [dischargeEncounters, admittedPatientsData, awaitingDischargePatients, adt.encounterTypes.discharge]);

  useEffect(() => {
    if (scopeKey) {
      fetchData();
    }
  }, [scopeKey]);

  const fetchData = async () => {
    setLoading(true);
    // Same requests as before, run together; the status line reports when they've all answered.
    const results = await Promise.allSettled([
      getBedData(),
      getAdmissionRequests(),
      getFacilityEncounterBills(),
      getAwaitingDischargePatients(),
      getDisachargedEncounters(),
    ]);
    setRefreshFailed(results.some((r) => r.status === 'rejected'));
    setLastUpdated(new Date());
    setLoading(false);
  };
  // Beds across the whole scope: the ward (and any child locations), or every ward for the facility view.
  const getBedData = async () => {
    const res = await getScopedBedData(locationUuids);
    setDashboardData(res);
    setAdmittedPatientsData(res.bedLayouts);
    setLoading(false);
  };
  const getFreeBeds = (dashboardData: ScopedBedData): number => {
    return (dashboardData?.totalBeds ?? 0) - (dashboardData.occupiedBeds ?? 0);
  };
  const getBedOccupancy = (dashboardData: ScopedBedData): number => {
    if (!dashboardData?.totalBeds) return 0; // no beds set up: 0%, not NaN
    return parseFloat(((dashboardData.occupiedBeds / dashboardData.totalBeds) * 100).toFixed(2));
  };
  const getAwaitingDischargePatients = async () => {
    const rows = await acrossLocations(locationUuids, fetchPatientsAwaitingDischarge, (r) => r.person_uuid);
    setAwaitingDischargePatients(rows);
  };

  // Only the latest request may set the list, so a slow earlier range can't overwrite a newer one
  const dischargeRequestId = useRef(0);
  const getDisachargedEncounters = async (range: DischargeRange = dischargeRange) => {
    const requestId = ++dischargeRequestId.current;
    // The final discharge, plus the discharge forms, so a stay whose form is filled can be printed
    const dischargeTypes = [
      adt.encounterTypes.discharge,
      maternityDischargeEncounterTypeUuid,
      wardDischarge.form.encounterTypeUuid,
    ].filter(Boolean);
    setDischargedLoading(true);
    try {
      const { encounters, truncated } = await fetchDischargeEncountersInRange(
        [...new Set(dischargeTypes)].join(','),
        scopeKey,
        range.from,
        range.to,
        adt.discharged?.maxEncounters,
      );
      if (requestId !== dischargeRequestId.current) return;
      setDischargeEncounters(encounters);
      setDischargeTruncated(truncated);
    } finally {
      if (requestId === dischargeRequestId.current) setDischargedLoading(false);
    }
  };
  const handleDischargeRangeChange = (range: DischargeRange) => {
    setDischargeRange(range);
    void getDisachargedEncounters(range);
  };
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
          ward={ward}
        />
      ),
    },
    {
      label: 'Admitted',
      // Patients in beds, not beds: the layout lists every bed in the ward, empty ones included
      count: admitted.reduce((n, bed) => n + (bed.patients?.length ?? 0), 0),
      content: (
        <AdmittedPatientsList admittedPatientsData={admitted} wardLocationUuid={ward.uuid} refresh={handleRefresh} />
      ),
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
      count: dischargedRows.length,
      content: (
        <DischargedList
          dischargedRows={dischargedRows}
          range={dischargeRange}
          onRangeChange={handleDischargeRangeChange}
          defaultDays={adt.discharged?.defaultDays ?? 7}
          loading={dischargedLoading}
          truncated={dischargeTruncated}
          refresh={handleRefresh}
        />
      ),
    },
  ];

  return (
    <div className={styles.admissionsLayout}>
      <FacilityAndWorkerSlot title="Admissions" illustration={<InPatientPictogram />} />
      <ConfiguredUuidWarning />

      <div className={styles.overview}>
        {/* ---------- Overview bar (same as Triage's "Queue overview") ---------- */}
        <div className={styles.toolbar}>
          <div className={styles.titleGroup}>
            {onBack ? (
              <Button kind="ghost" size="sm" renderIcon={ArrowLeft} onClick={onBack}>
                All wards
              </Button>
            ) : null}
            <h5 className={styles.sectionTitle}>{ward.display ?? ''} Admissions overview</h5>
          </div>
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
