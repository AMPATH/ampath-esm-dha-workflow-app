import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  DataTableSkeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Hospital } from '@carbon/react/icons';
import { InPatientPictogram, type Location, useConfig, useSession } from '@openmrs/esm-framework';
import styles from './admissions-home.component.scss';
import { getLocationByUuid } from '../shared/services/location.resource';
import { AdmissionsView, type FacilityAdmissionRequest } from './types';
import { type ConfigObject } from '../config-schema';
import AdmissionsDashboard from './admissions-dashboard.component';
import { acrossLocations, fetchFacilityAdmissionRequests, getScopedBedData } from './admissions.resource';
import FacilityAndWorkerSlot from '../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import LiveStatus from '../shared/ui/live-status/live-status.component';
import StatCard from '../shared/ui/stat-card/stat-card.component';
import AgregateStatCard from '../shared/ui/aggregate-stat-card/aggregate-stat-card';
import EmptyState from '../shared/ui/empty-state/empty-state.component';
import Paginated from '../shared/ui/paginated/paginated.component';
import ConfiguredUuidWarning from './config/configured-uuid-warning.component';

/** Beds and open admission requests of one row of the ward list. */
interface WardSummary {
  totalBeds: number;
  occupiedBeds: number;
  requests: number;
}

interface WardRow {
  location: Location;
  /** The login location itself, shown as one view over all its wards. */
  isFacility: boolean;
}

const occupancy = (s?: WardSummary) =>
  s?.totalBeds ? `${parseFloat(((s.occupiedBeds / s.totalBeds) * 100).toFixed(2))}%` : '0%';

const AdmissionsHome: React.FC = () => {
  const session = useSession();
  const sessionLocationUuid = session.sessionLocation?.uuid ?? '';
  const { adt } = useConfig<ConfigObject>();
  const [facility, setFacility] = useState<Location>();
  const [wardLocations, setWardLocations] = useState<Location[]>([]);
  const [summaries, setSummaries] = useState<Record<string, WardSummary>>({});
  const [selectedWard, setSelectedWard] = useState<Location>();
  const [selectedView, setSelectedView] = useState<AdmissionsView>(AdmissionsView.WardList);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);

  const loadWards = useCallback(async () => {
    if (!sessionLocationUuid) {
      return;
    }
    setLoading(true);
    try {
      const location = await getLocationByUuid(sessionLocationUuid);
      const wards = (location?.childLocations ?? []).filter((l: any) =>
        (l.tags ?? []).some((t: any) => t.display === adt.wardLocationTag),
      );
      setFacility(location ?? undefined);
      setWardLocations(wards);

      // One summary per ward, and one for the facility covering it and all its wards
      const wardUuids = wards.map((w) => w.uuid);
      const perWard = await Promise.allSettled(
        wardUuids.map(async (uuid) => {
          const [beds, requests] = await Promise.all([getScopedBedData([uuid]), fetchFacilityAdmissionRequests(uuid)]);
          return [uuid, { totalBeds: beds.totalBeds, occupiedBeds: beds.occupiedBeds, requests: requests.length }];
        }),
      );
      const facilityScope = [sessionLocationUuid, ...wardUuids];
      const [facilityBeds, facilityRequests] = await Promise.all([
        getScopedBedData(facilityScope),
        acrossLocations<FacilityAdmissionRequest>(
          facilityScope,
          fetchFacilityAdmissionRequests,
          (r) => `${r.patient_uuid}|${r.location_uuid}|${r.visit_uuid}`,
        ),
      ]);

      const next: Record<string, WardSummary> = {
        [sessionLocationUuid]: {
          totalBeds: facilityBeds.totalBeds,
          occupiedBeds: facilityBeds.occupiedBeds,
          requests: facilityRequests.length,
        },
      };
      perWard.forEach((r) => {
        if (r.status === 'fulfilled') {
          const [uuid, summary] = r.value as [string, WardSummary];
          next[uuid] = summary;
        }
      });
      setSummaries(next);
      setRefreshFailed(perWard.some((r) => r.status === 'rejected'));
    } catch {
      setRefreshFailed(true);
    } finally {
      setLastUpdated(new Date());
      setLoading(false);
    }
  }, [sessionLocationUuid, adt.wardLocationTag]);

  useEffect(() => {
    loadWards();
  }, [loadWards]);

  const rows: WardRow[] = useMemo(
    () => [
      ...(facility ? [{ location: facility, isFacility: true }] : []),
      ...wardLocations.map((location) => ({ location, isFacility: false })),
    ],
    [facility, wardLocations],
  );

  const openWard = (row: WardRow) => {
    setSelectedWard(
      row.isFacility ? { ...row.location, display: `${row.location.display} – all wards` } : row.location,
    );
    setSelectedView(AdmissionsView.Ward);
  };

  const backToWards = () => {
    setSelectedView(AdmissionsView.WardList);
    loadWards();
  };

  if (selectedView === AdmissionsView.Ward && selectedWard) {
    return <AdmissionsDashboard ward={selectedWard} onBack={backToWards} />;
  }

  const facilitySummary = summaries[sessionLocationUuid];
  const firstLoad = !lastUpdated;

  return (
    <div className={styles.admissionsHomeLayout}>
      <FacilityAndWorkerSlot title="Admissions" illustration={<InPatientPictogram />} />
      <ConfiguredUuidWarning />

      <div className={styles.overview}>
        <div className={styles.toolbar}>
          <h5 className={styles.sectionTitle}>{facility?.display ?? ''} Wards overview</h5>
          <LiveStatus
            lastUpdated={lastUpdated}
            failed={refreshFailed}
            refreshing={loading}
            onRefresh={loadWards}
            refreshLabel="Refresh wards"
            live={false}
          />
        </div>

        <div className={styles.statsSection}>
          <div className={styles.aggregate}>
            <AgregateStatCard
              title="Beds"
              label="All wards"
              totalCount={facilitySummary?.totalBeds ?? 0}
              stats={[
                { title: 'Admitted patients', count: facilitySummary?.occupiedBeds ?? 0 },
                {
                  title: 'Free beds',
                  count: (facilitySummary?.totalBeds ?? 0) - (facilitySummary?.occupiedBeds ?? 0),
                },
              ]}
              breakdownLabel="Beds in use and free"
              loading={firstLoad}
            />
          </div>
          <StatCard
            title="Bed occupancy"
            label="Now"
            count={
              facilitySummary?.totalBeds
                ? parseFloat(((facilitySummary.occupiedBeds / facilitySummary.totalBeds) * 100).toFixed(2))
                : 0
            }
            other="%"
            loading={firstLoad}
          />
          <StatCard title="Admission requests" label="Now" count={facilitySummary?.requests ?? 0} loading={firstLoad} />
        </div>
      </div>

      <div className={styles.contentSection}>
        <h5 className={`${styles.sectionTitle} ${styles.listHeader}`}>Wards</h5>
        <div className={styles.tablePanel}>
          {firstLoad ? (
            <DataTableSkeleton columnCount={7} rowCount={5} showHeader={false} showToolbar={false} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Hospital size={20} />}
              title="No wards"
              text={`No child locations of this facility are tagged "${adt.wardLocationTag}".`}
            />
          ) : (
            <Paginated items={rows}>
              {(pageRows, offset) => (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeader>No</TableHeader>
                      <TableHeader>Ward</TableHeader>
                      <TableHeader className={styles.numeric}>Beds</TableHeader>
                      <TableHeader className={styles.numeric}>Admitted</TableHeader>
                      <TableHeader className={styles.numeric}>Free</TableHeader>
                      <TableHeader className={styles.numeric}>Occupancy</TableHeader>
                      <TableHeader className={styles.numeric}>Requests</TableHeader>
                      <TableHeader>Action</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pageRows.map((row, index) => {
                      const s = summaries[row.location.uuid];
                      return (
                        <TableRow
                          key={`${row.isFacility ? 'facility' : 'ward'}-${row.location.uuid}`}
                          className={row.isFacility ? styles.facilityRow : undefined}
                        >
                          <TableCell>{row.isFacility ? '–' : offset + index + (facility ? 0 : 1)}</TableCell>
                          <TableCell className={styles.wardName}>
                            {row.isFacility ? `${row.location.display} – all wards` : row.location.display}
                          </TableCell>
                          <TableCell className={styles.numeric}>{s?.totalBeds ?? '–'}</TableCell>
                          <TableCell className={styles.numeric}>{s?.occupiedBeds ?? '–'}</TableCell>
                          <TableCell className={styles.numeric}>{s ? s.totalBeds - s.occupiedBeds : '–'}</TableCell>
                          <TableCell className={styles.numeric}>{s ? occupancy(s) : '–'}</TableCell>
                          <TableCell className={styles.numeric}>{s?.requests ?? '–'}</TableCell>
                          <TableCell>
                            <Button kind="ghost" size="sm" onClick={() => openWard(row)}>
                              Open
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Paginated>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdmissionsHome;
