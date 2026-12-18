import React, { useEffect, useMemo, useState } from 'react';
import { type QueueEntryResult } from '../../registry/types';
import { showSnackbar, useSession } from '@openmrs/esm-framework';
import { closeQueueEntry, getServiceQueueByLocationUuid, getServiceQueueDailyReport } from '../service-queues.resource';
import { DataTableSkeleton, SkeletonText, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { UserMultiple, WarningAltFilled } from '@carbon/react/icons';
import QueueList from '../queue-list/queue-list.component';
import styles from './service-queue.component.scss';
import MovePatientModal from '../modals/move/move-patient.component';
import TransitionPatientModal from '../modals/transition/transition-patient.component';
import ServePatientModal from '../modals/serve/serve-patient.comppnent';
import StatDetails from './stats/stat-details/stat-details.component';
import SignOffEntryModal from '../modals/sign-off/sign-off.modal';
import { endVisit } from '../../resources/visit.resource';
import { QUEUE_SERVICE_UUIDS } from '../../shared/constants/concepts';
import ConfirmModal from '../../shared/ui/confirm-modal/confirm.modal';
import { type ServiceQueueDailyReport } from '../../shared/types';
import LiveStatus, { useAutoRefresh } from '../../shared/ui/live-status/live-status.component';
import { CHECKED_IN_PATIENTS_WORKSPACE } from '../checked-in-patients/checked-in-patients.workspace';
import { launchMaximizedWorkspace } from '../../shared/utils/workspace-window';

interface ServiceQueueComponentProps {
  serviceTypeUuid: string;
  title: string;
  /** Pages that put the title in the shared PageHeader pass false to avoid showing it twice. */
  showTitle?: boolean;
  /** Let the room tabs and table run to the page edges (for pages padded with page.$page-padding). */
  fullBleed?: boolean;
}

const ServiceQueueComponent: React.FC<ServiceQueueComponentProps> = ({
  serviceTypeUuid,
  title,
  showTitle = true,
  fullBleed = false,
}) => {
  const [queueEntries, setQueueEntries] = useState<QueueEntryResult[]>([]);
  const [queueEntryDailyReport, setQueueEntryDailyReport] = useState<ServiceQueueDailyReport[]>([]);
  const [selectedQueueEntry, setSelectedQueueEntry] = useState<QueueEntryResult>();
  const [displayMoveModal, setDisplayMoveModal] = useState<boolean>(false);
  const [displayTransitionModal, setDisplayTransitionModal] = useState<boolean>(false);
  const [displayServeModal, setDisplayServeModal] = useState<boolean>(false);
  const [displaySignOffModal, setDisplaySignOffModal] = useState<boolean>(false);
  const [displayConfirmClearQueueModal, setDisplayConfirmClearQueueModal] = useState<boolean>(false);
  const [queueEntryToClear, setQueueEntryToClear] = useState<QueueEntryResult[]>();
  const [loading, setLoading] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  /** A background refresh is running (no full loading state, just the spinning icon). */
  const [refreshing, setRefreshing] = useState(false);
  /** The most recent refresh failed: the data shown is from lastUpdated. */
  const [refreshFailed, setRefreshFailed] = useState(false);
  /** The daily report (checked-in totals) has answered at least once, successfully or not. */
  const [reportSettled, setReportSettled] = useState(false);
  const session = useSession();
  const locationUuid = session.sessionLocation.uuid;

  const groupEntriesByRooms = () => {
    const roomEntries = {};
    if (!queueEntries || queueEntries.length === 0) return {};
    queueEntries.forEach((qe) => {
      const room = qe.queue_room;
      if (!roomEntries[room]) {
        roomEntries[room] = [qe];
      } else {
        roomEntries[room].push(qe);
      }
    });
    return roomEntries;
  };

  const groupedByRoom: { [key: string]: QueueEntryResult[] } = useMemo(() => groupEntriesByRooms(), [queueEntries]);

  useEffect(() => {
    if (serviceTypeUuid && locationUuid) {
      getEntryQueues();
      getEntryQueueDailyReport();
    }
  }, [serviceTypeUuid, locationUuid]);

  /** Background refresh: no snackbars (a failure shows in the status text instead). */
  const silentRefresh = async () => {
    setRefreshing(true);
    try {
      // The checked-in list isn't fetched here: its drawer loads it only when someone opens it.
      const [entries, report] = await Promise.all([
        getServiceQueueByLocationUuid(serviceTypeUuid, locationUuid),
        getServiceQueueDailyReport(serviceTypeUuid, locationUuid),
      ]);
      setQueueEntries(entries);
      setQueueEntryDailyReport(report);
      setLastUpdated(new Date());
      setRefreshFailed(false);
    } catch {
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  };
  // Keep the queue live: refresh every minute while visible, and on return to a stale tab.
  const autoRefresh = useAutoRefresh(() => void silentRefresh(), lastUpdated, true, refreshFailed);

  const getEntryQueues = async () => {
    setLoading(true);
    try {
      const res = await getServiceQueueByLocationUuid(serviceTypeUuid, locationUuid);
      setQueueEntries(res);
      setLastUpdated(new Date());
      setRefreshFailed(false);
    } catch (error) {
      setRefreshFailed(true);
      showSnackbar({
        kind: 'error',
        title: 'Error fetching queue',
        subtitle: 'An error occurred while fetching the queue. Please reload or contact support',
      });
    } finally {
      setLoading(false);
    }
  };

  const getEntryQueueDailyReport = async () => {
    setLoading(true);
    try {
      const res = await getServiceQueueDailyReport(serviceTypeUuid, locationUuid);
      setQueueEntryDailyReport(res);
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'Error fetching queue daily report',
        subtitle: 'An error occurred while fetching the queue daily report. Please reload or contact support',
      });
    } finally {
      setLoading(false);
      setReportSettled(true);
    }
  };

  if (!groupedByRoom) {
    return <>No Data to Display</>;
  }

  /** Nothing has loaded yet (and nothing has failed): show skeletons instead of zeros and empty tabs. */
  const firstLoad = !lastUpdated && !refreshFailed;
  const hasRooms = Object.keys(groupedByRoom).length > 0;
  const handleMovePatient = (queueEntry: QueueEntryResult) => {
    setDisplayMoveModal(true);
    setSelectedQueueEntry(queueEntry);
  };
  const handleModalCloes = () => {
    setDisplayMoveModal(false);
    setDisplayTransitionModal(false);
    setDisplayServeModal(false);
    handleRefresh();
  };

  const handleTransitionPatient = (queueEntry: QueueEntryResult) => {
    setDisplayTransitionModal(true);
    setSelectedQueueEntry(queueEntry);
  };

  const handleServePatient = (queueEntry: QueueEntryResult) => {
    setDisplayServeModal(true);
    setSelectedQueueEntry(queueEntry);
  };

  const navigateToPatientChart = () => {
    if (selectedQueueEntry && selectedQueueEntry.patient_uuid) {
      window.location.href = `${window.spaBase}/patient/${selectedQueueEntry.patient_uuid}/chart`;
    }
  };

  const handleSuccessfullServe = () => {
    handleModalCloes();
    navigateToPatientChart();
  };

  const handleSignOff = (queueEntry: QueueEntryResult) => {
    setDisplaySignOffModal(true);
    setSelectedQueueEntry(queueEntry);
  };

  const onSuccessfullSignOff = () => {
    setDisplaySignOffModal(false);
    handleRefresh();
  };

  // Refresh the queue and the stat cards together, so the numbers always match the table.
  const handleRefresh = () => {
    getEntryQueues();
    getEntryQueueDailyReport();
  };

  const handleRemovePatient = async (queueEntryResult: QueueEntryResult) => {
    try {
      await closeQueueEntry(queueEntryResult.queue_entry_uuid);
      showSnackbar({
        kind: 'success',
        title: 'Patient removal from queue successfully!',
        subtitle: '',
      });
      await endVisit(queueEntryResult.visit_uuid, {
        stopDatetime: new Date().toISOString(),
      });
      showSnackbar({
        kind: 'success',
        title: 'Visit Ended successfully!',
        subtitle: '',
      });
      handleRefresh();
    } catch (e) {
      showSnackbar({
        kind: 'error',
        title: 'Patient removal from queue failed!',
        subtitle: e.message ?? '',
      });
    }
  };
  const handleClearQueue = async (queueEntries: QueueEntryResult[]) => {
    setQueueEntryToClear(queueEntries);
    setDisplayConfirmClearQueueModal(true);
  };

  const clearQueue = async () => {
    for (let i = 0; i < queueEntryToClear.length; i++) {
      const queueEntryResult = queueEntries[i];
      await closeQueue(queueEntryResult);
    }
  };

  const closeQueue = async (queueEntryResult: QueueEntryResult) => {
    try {
      await closeQueueEntry(queueEntryResult.queue_entry_uuid);
      await endVisit(queueEntryResult.visit_uuid, {
        stopDatetime: new Date().toISOString(),
      });
      showSnackbar({
        kind: 'success',
        title: 'Queue entry successfully closed',
        subtitle: `Queue entry ${queueEntryResult.queue_id} successfully closed`,
      });
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'Queue entry close failrure',
        subtitle: `Queue entry ${queueEntryResult.queue_id} could not be closed. Please retry of contact support`,
      });
    }
  };

  const handleConfirmClearQueue = () => {
    setDisplayConfirmClearQueueModal(false);
    clearQueue();
    setQueueEntryToClear([]);
    handleRefresh();
  };

  const handleCloseConfirmClearQueueModal = () => {
    setDisplayConfirmClearQueueModal(false);
    setQueueEntryToClear([]);
  };

  // Opens the O3 side drawer (workspace); it loads and refreshes the list itself.
  const getStatsPatientList = () => {
    void launchMaximizedWorkspace(CHECKED_IN_PATIENTS_WORKSPACE, {
      serviceUuid: serviceTypeUuid,
      locationUuid,
      serviceName: title,
    });
  };

  if (!serviceTypeUuid) {
    return <>No service type defined</>;
  }

  return (
    <>
      <div className={styles.consultationLayout}>
        <div className={styles.toolbar}>
          {showTitle ? (
            <h4 className={styles.title}>{title}</h4>
          ) : (
            <h5 className={styles.sectionTitle}>Queue overview</h5>
          )}
          <div className={styles.toolbarActions}>
            <LiveStatus
              lastUpdated={lastUpdated}
              failed={refreshFailed}
              refreshing={loading || refreshing}
              onRefresh={handleRefresh}
              refreshLabel="Refresh queue"
              autoRefresh={autoRefresh}
            />
          </div>
        </div>

        {queueEntries && (
          <StatDetails
            queueEntries={queueEntries}
            report={queueEntryDailyReport}
            onStatDetailsRequest={getStatsPatientList}
            loading={firstLoad || !reportSettled}
          />
        )}

        <div className={`${styles.contentSection} ${fullBleed ? styles.fullBleed : ''}`}>
          {firstLoad && (
            <div className={styles.queueSkeleton} aria-busy="true" aria-label="Loading queue">
              <div className={styles.tabSkeleton}>
                <SkeletonText className={styles.tabSkeletonText} />
              </div>
              <DataTableSkeleton columnCount={6} rowCount={5} showHeader={false} showToolbar={false} />
            </div>
          )}
          {/* No rooms with patients yet: the same room structure as Triage (tab, filters, table
              headings), with the message inside the table instead of a free-floating box. */}
          {!firstLoad && !hasRooms && (
            <Tabs>
              <TabList contained aria-label="Rooms">
                <Tab>All rooms {!refreshFailed && <span className={styles.tabCount}>0</span>}</Tab>
              </TabList>
              <TabPanels>
                <TabPanel>
                  <QueueList
                    queueRoom=""
                    queueEntries={[]}
                    handleMovePatient={handleMovePatient}
                    handleTransitionPatient={handleTransitionPatient}
                    handleServePatient={handleServePatient}
                    handleSignOff={handleSignOff}
                    handleRemovePatient={handleRemovePatient}
                    showComingFromCol={serviceTypeUuid !== QUEUE_SERVICE_UUIDS.TRIAGE_SERVICE_UUID}
                    handleClearQueue={handleClearQueue}
                    readOnly
                    emptyState={
                      <div
                        className={`${styles.emptyQueue} ${refreshFailed ? styles.emptyQueueError : ''}`}
                        role="status"
                      >
                        <span className={styles.emptyQueueIcon} aria-hidden>
                          {refreshFailed ? <WarningAltFilled size={20} /> : <UserMultiple size={20} />}
                        </span>
                        <p className={styles.emptyQueueTitle}>
                          {refreshFailed ? "Couldn't load the queue" : 'No patients waiting'}
                        </p>
                        <p className={styles.emptyQueueText}>
                          {refreshFailed
                            ? 'Check your connection, then use Refresh above to try again.'
                            : 'Patients appear here as soon as they are checked in to this service.'}
                        </p>
                      </div>
                    }
                  />
                </TabPanel>
              </TabPanels>
            </Tabs>
          )}
          {hasRooms && (
            <Tabs>
              <TabList contained>
                {groupedByRoom &&
                  Object.keys(groupedByRoom).map((key) => {
                    return (
                      <Tab key={key}>
                        {key} <span className={styles.tabCount}>{groupedByRoom[key].length}</span>
                      </Tab>
                    );
                  })}
              </TabList>
              <TabPanels>
                {groupedByRoom &&
                  Object.keys(groupedByRoom).map((key) => {
                    return (
                      <TabPanel key={key}>
                        {
                          <QueueList
                            queueRoom={key}
                            queueEntries={groupedByRoom[key]}
                            handleMovePatient={handleMovePatient}
                            handleTransitionPatient={handleTransitionPatient}
                            handleServePatient={handleServePatient}
                            handleSignOff={handleSignOff}
                            handleRemovePatient={handleRemovePatient}
                            showComingFromCol={serviceTypeUuid !== QUEUE_SERVICE_UUIDS.TRIAGE_SERVICE_UUID}
                            handleClearQueue={handleClearQueue}
                          />
                        }
                      </TabPanel>
                    );
                  })}
              </TabPanels>
            </Tabs>
          )}
        </div>
      </div>
      {displayMoveModal && selectedQueueEntry ? (
        <>
          <MovePatientModal
            open={displayMoveModal}
            locationUuid={locationUuid}
            onModalClose={handleModalCloes}
            currentQueueEntryUuid={selectedQueueEntry.queue_entry_uuid}
            onTransferSuccess={handleModalCloes}
          />
        </>
      ) : (
        <></>
      )}

      {displayTransitionModal ? (
        <>
          <TransitionPatientModal
            open={displayTransitionModal}
            onModalClose={handleModalCloes}
            currentQueueEntry={selectedQueueEntry}
          />
        </>
      ) : (
        <></>
      )}

      {displayServeModal ? (
        <>
          <ServePatientModal
            open={displayServeModal}
            onModalClose={handleModalCloes}
            currentQueueEntry={selectedQueueEntry}
            onSuccessfullServe={handleSuccessfullServe}
          />
        </>
      ) : (
        <></>
      )}

      {displaySignOffModal ? (
        <>
          <SignOffEntryModal
            open={displaySignOffModal}
            onModalClose={handleModalCloes}
            currentQueueEntry={selectedQueueEntry}
            onSuccessfullSignOff={onSuccessfullSignOff}
          />
        </>
      ) : (
        <></>
      )}

      {displayConfirmClearQueueModal ? (
        <>
          <ConfirmModal
            open={displayConfirmClearQueueModal}
            onConfirm={handleConfirmClearQueue}
            onModalClose={handleCloseConfirmClearQueueModal}
            title="Clear Queue"
            subtitle="You are about to clear the patient queue and their respective visits. Are you sure?"
          />
        </>
      ) : (
        <></>
      )}
    </>
  );
};

export default ServiceQueueComponent;
