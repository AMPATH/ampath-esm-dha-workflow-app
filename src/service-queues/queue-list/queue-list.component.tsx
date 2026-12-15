import {
  Button,
  Dropdown,
  InlineLoading,
  Link,
  OverflowMenu,
  OverflowMenuItem,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Search,
  Tag,
  Tooltip,
} from '@carbon/react';
import { ArrowRight, Bullhorn, CheckmarkOutline, Location, Time, TrashCan, WarningAlt } from '@carbon/react/icons';
import { type QueueEntryResult } from '../../registry/types';
import React, { useEffect, useMemo, useState } from 'react';
import styles from './queue-list.component.scss';
import { QueueEntryPriority, QueueEntryStatus, type TagColor } from '../../types/types';
import { getTagClassByPriority } from '../../shared/utils/get-tag-type';
import { useSession } from '@openmrs/esm-framework';
import { CHECKIN_CHANGED_EVENT, CHECKIN_KEY, checkInRoom, checkOutRoom, isCheckedIn } from './check-in.service';
import { userHasAccess } from '@openmrs/esm-framework';
import {
  getConsultationClearances,
  type ConsultationClearance,
} from '../../shared/services/consultation-clearance.resource';
import { usePatientBill } from '../service-queues.resource';

interface QueueListProps {
  queueRoom: string;
  queueEntries: QueueEntryResult[];
  handleMovePatient: (queueEntryResult: QueueEntryResult) => void;
  handleTransitionPatient: (queueEntryResult: QueueEntryResult) => void;
  handleServePatient: (queueEntryResult: QueueEntryResult) => void;
  handleSignOff: (queueEntryResult: QueueEntryResult) => void;
  handleRemovePatient: (queueEntryResult: QueueEntryResult) => void;
  showComingFromCol: boolean;
  handleClearQueue: (queueEntryResults: QueueEntryResult[]) => void;
  /** Structure only (no room yet): no filters and no Check in / Check out, just the table. */
  readOnly?: boolean;
  /** Shown inside the table when the room has no patients (instead of the plain line). */
  emptyState?: React.ReactNode;
}

interface QueueActionCellProps {
  queueEntry: QueueEntryResult;
  checkIn: boolean;
  handleMovePatient: (queueEntryResult: QueueEntryResult) => void;
  handleTransitionPatient: (queueEntryResult: QueueEntryResult) => void;
  handleServePatient: (queueEntryResult: QueueEntryResult) => void;
  handleSignOff: (queueEntryResult: QueueEntryResult) => void;
  handleRemovePatient: (queueEntryResult: QueueEntryResult) => void;
}

/** "32 min", "2 h 05 min", "1 d 3 h" */
export function formatWaitTime(totalMinutes: number) {
  if (totalMinutes === null || totalMinutes === undefined || isNaN(totalMinutes)) return '—';
  const m = Math.max(0, Math.floor(totalMinutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${String(m % 60).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

/**
 * The server computes wait time once, when the queue is fetched. Add the minutes that have
 * passed since then so the column stays correct without pressing Refresh.
 */
function useLiveMinutes(queueEntries: QueueEntryResult[]) {
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  // New data from the server: its minutes are current as of now.
  useEffect(() => {
    const t = Date.now();
    setFetchedAt(t);
    setNow(t);
  }, [queueEntries]);

  // Tick every 30 s so the column keeps counting.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const elapsed = Math.max(0, Math.floor((now - fetchedAt) / 60_000));
  return (serverMinutes: number) =>
    serverMinutes === null || serverMinutes === undefined ? NaN : Number(serverMinutes) + elapsed;
}

const PAGE_SIZES = [10, 20, 50];

const waitClass = (minutes: number) => (minutes >= 120 ? 'waitLong' : minutes >= 60 ? 'waitMedium' : 'waitShort');

const cleanIdentifiers = (value?: string) =>
  (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v && v.toUpperCase() !== 'NULL');

const QueueActionCell: React.FC<QueueActionCellProps> = ({
  queueEntry,
  checkIn,
  handleMovePatient,
  handleTransitionPatient,
  handleServePatient,
  handleSignOff,
  handleRemovePatient,
}) => {
  const { message: actionMessage, showQueueActions, isLoading, error } = usePatientBill(queueEntry.patient_uuid);

  if (isLoading && !actionMessage) {
    return (
      <TableCell>
        <InlineLoading description="Checking payment…" />
      </TableCell>
    );
  }

  if (actionMessage) {
    const hint = PAYMENT_HINTS[actionMessage];
    return (
      <TableCell>
        <span className={styles.actionStatus} title={hint ? `${actionMessage}. ${hint}` : actionMessage}>
          <Time size={16} aria-hidden />
          <span className={styles.actionStatusText}>{actionMessage}</span>
        </span>
      </TableCell>
    );
  }

  if (error) {
    return (
      <TableCell>
        <span
          className={`${styles.actionStatus} ${styles.actionStatusMuted}`}
          title="The payment status could not be loaded. Refresh the queue to try again."
        >
          <WarningAlt size={16} aria-hidden />
          <span className={styles.actionStatusText}>Payment check failed</span>
        </span>
      </TableCell>
    );
  }

  if (queueEntry.status === QueueEntryStatus.Waiting) {
    const callButton = (
      <Button
        kind="primary"
        size="sm"
        className={styles.callButton}
        renderIcon={Bullhorn}
        disabled={!checkIn || !showQueueActions}
        onClick={() => handleServePatient(queueEntry)}
      >
        Call
      </Button>
    );

    return (
      <TableCell>
        {checkIn ? (
          callButton
        ) : (
          // Disabled buttons swallow hover, so the tooltip sits on a focusable wrapper.
          <Tooltip align="left" label="Check in to call patients">
            <span className={styles.callTooltipTrigger} tabIndex={0} aria-label="Call — check in to call patients">
              {callButton}
            </span>
          </Tooltip>
        )}
      </TableCell>
    );
  }

  return (
    <TableCell>
      {checkIn && showQueueActions ? (
        // flipped: Action is the last column, so the menu opens leftwards (lined up with the
        // button's right edge) and upwards, instead of running off the right side or the bottom.
        <OverflowMenu
          aria-label="Patient actions"
          iconDescription="Patient actions"
          size="sm"
          flipped
          direction="top"
          className={styles.actionMenu}
          menuOptionsClass={styles.actionMenuOptions}
        >
          <OverflowMenuItem
            itemText={<MenuLabel icon={<Location size={16} />} text="Assign to" />}
            onClick={() => handleMovePatient(queueEntry)}
          />
          <OverflowMenuItem
            itemText={<MenuLabel icon={<ArrowRight size={16} />} text="Transition" />}
            onClick={() => handleTransitionPatient(queueEntry)}
          />
          <OverflowMenuItem
            itemText={<MenuLabel icon={<CheckmarkOutline size={16} />} text="Sign off" />}
            onClick={() => handleSignOff(queueEntry)}
          />
          {/* Destructive: set apart and in red */}
          <OverflowMenuItem
            hasDivider
            isDelete
            itemText={<MenuLabel icon={<TrashCan size={16} />} text="Remove patient" />}
            onClick={() => handleRemovePatient(queueEntry)}
          />
        </OverflowMenu>
      ) : null}
    </TableCell>
  );
};

/** Icon + label for the ⋮ menu items, so every item lines up the same way. */
const MenuLabel: React.FC<{ icon: React.ReactNode; text: string }> = ({ icon, text }) => (
  <span className={styles.menuLabel}>
    {icon}
    {text}
  </span>
);

/** What to do, shown on hover next to the payment message. */
const PAYMENT_HINTS: Record<string, string> = {
  'Awaiting Start of SHA Visit': "Start the patient's SHA visit before calling them.",
  'Awaiting Cash Payment': 'The consultation must be paid before the patient is called.',
  'Awaiting Mobile-Money Payment': 'The consultation must be paid before the patient is called.',
};

const QueueList: React.FC<QueueListProps> = ({
  queueRoom,
  queueEntries,
  handleMovePatient,
  handleTransitionPatient,
  handleServePatient,
  handleSignOff,
  handleRemovePatient,
  showComingFromCol,
  handleClearQueue,
  readOnly = false,
  emptyState,
}) => {
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid ?? '';

  const [clearances, setClearances] = useState<ConsultationClearance[]>([]);
  useEffect(() => {
    getConsultationClearances(undefined, locationUuid).then(setClearances);
  }, [locationUuid, queueEntries]);

  // Match a queue entry to its consultation-clearance record (by CR number in the
  // identifiers, else by name overlap).
  const clearanceFor = (qe: QueueEntryResult): ConsultationClearance | undefined => {
    const nameTokens = `${qe.family_name} ${qe.middle_name} ${qe.given_name}`
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t && t !== 'null');
    return clearances.find((c) => {
      if (qe.identifiers && c.crNumber && qe.identifiers.includes(c.crNumber)) {
        return true;
      }
      const cTokens = c.patientName.toLowerCase().split(/\s+/).filter(Boolean);
      return cTokens.filter((t) => nameTokens.includes(t)).length >= 2;
    });
  };

  const provider = session?.currentProvider ?? null;
  const providerUuid = provider?.uuid;
  const [checkIn, setCheckin] = useState<boolean>(isProviderCheckedIn());

  // Keep check-in in sync: when the session's provider loads, when another room's list checks
  // in/out (only one room can be checked in at a time), or when another browser tab changes it.
  useEffect(() => {
    const sync = () => setCheckin(providerUuid ? isCheckedIn(providerUuid, queueRoom) : false);
    sync();
    const onStorage = (e: StorageEvent) => e.key === CHECKIN_KEY && sync();
    window.addEventListener(CHECKIN_CHANGED_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHECKIN_CHANGED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, [providerUuid, queueRoom]);
  const [selectedStatus, setSelectedStatus] = useState<string>('');

  const [searchString, setSearchString] = useState<string>();
  const liveMinutes = useLiveMinutes(queueEntries);
  const urgentEntries = useMemo(
    () => sortQueueByPriorityAndWaitTime(queueEntries, QueueEntryPriority.Emergency),
    [queueEntries],
  );
  const priorityEntries = useMemo(
    () => sortQueueByPriorityAndWaitTime(queueEntries, QueueEntryPriority.Priority),
    [queueEntries],
  );

  const nonUrgentEntries = useMemo(
    () => sortQueueByPriorityAndWaitTime(queueEntries, QueueEntryPriority.NonUrgent),
    [queueEntries],
  );
  const routineEntries = useMemo(
    () => sortQueueByPriorityAndWaitTime(queueEntries, QueueEntryPriority.Routine),
    [queueEntries],
  );
  const urgent2Entries = useMemo(
    () => sortQueueByPriorityAndWaitTime(queueEntries, QueueEntryPriority.Urgent),
    [queueEntries],
  );
  const veryUrgentEntries = useMemo(
    () => sortQueueByPriorityAndWaitTime(queueEntries, QueueEntryPriority.VeryUrgent),
    [queueEntries],
  );
  const nullEntries = useMemo(() => sortQueueByPriorityAndWaitTime(queueEntries, null), [queueEntries]);
  const sortedQueueEntries = useMemo(() => generatePatientWaitingList(), [queueEntries, selectedStatus]);
  const filteredQueueEntries = useMemo(() => filterQueueBySearchString(), [queueEntries, searchString, selectedStatus]);

  // ---------- Pagination ----------
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const totalEntries = filteredQueueEntries.length;
  const lastPage = Math.max(1, Math.ceil(totalEntries / pageSize));
  const currentPage = Math.min(page, lastPage); // stay valid when the queue shrinks after a refresh
  const pageOffset = (currentPage - 1) * pageSize;
  const pagedQueueEntries = filteredQueueEntries.slice(pageOffset, pageOffset + pageSize);

  // New search or status filter: back to the first page.
  useEffect(() => setPage(1), [searchString, selectedStatus]);
  const canClearQueue = userHasAccess('O3 Clear Triage Queue', {
    privileges: session.user?.privileges ?? [],
    roles: session.user?.roles ?? [],
  });
  const statusOptions = [
    {
      text: 'ALL',
      id: '',
    },
    {
      text: 'IN SERVICE',
      id: 'IN SERVICE',
    },
    {
      text: 'WAITING',
      id: 'WAITING',
    },
  ];
  function generatePatientWaitingList() {
    return [
      ...veryUrgentEntries,
      ...urgentEntries,
      ...urgent2Entries,
      ...priorityEntries,
      ...nonUrgentEntries,
      ...routineEntries,
      ...nullEntries,
    ].filter((qe) => {
      if (!selectedStatus) {
        return true;
      }
      return qe.status === selectedStatus;
    });
  }

  function sortQueueByPriorityAndWaitTime(queueEntries: QueueEntryResult[], priority: QueueEntryPriority | null) {
    return queueEntries
      .filter((q) => {
        return q.priority === priority;
      })
      .sort((a, b) => {
        return b.wait_time_in_min - a.wait_time_in_min;
      });
  }
  function isProviderCheckedIn() {
    if (!provider) {
      return false;
    }
    return isCheckedIn(provider.uuid, queueRoom);
  }
  const handleCheckin = () => {
    if (!provider) {
      return;
    }
    checkInRoom(provider.uuid, queueRoom); // the sync effect updates every room's list
  };
  const handleCheckout = () => {
    checkOutRoom();
  };
  const getTagTypeByStatus = (status: string): TagColor => {
    let type: TagColor;
    switch (status) {
      case QueueEntryStatus.Completed:
        type = 'green';
        break;
      case QueueEntryStatus.Waiting:
        type = 'gray';
        break;
      case QueueEntryStatus.InService:
        type = 'blue';
        break;
      default:
        type = 'gray';
    }
    return type;
  };
  const clearQueue = () => {
    handleClearQueue(sortedQueueEntries);
  };
  const handlQueueSearch = (searchTerm: string) => {
    setSearchString(searchTerm);
  };
  function filterQueueBySearchString(): QueueEntryResult[] {
    if (!searchString) {
      return sortedQueueEntries;
    }
    return sortedQueueEntries.filter((qe) => {
      const fullName = `${qe.family_name} ${qe.middle_name} ${qe.given_name}`;
      return fullName.trim().toLowerCase().includes(searchString.trim().toLowerCase());
    });
  }
  function formatPatientName(qe: QueueEntryResult) {
    return `${formatName(qe.family_name)} ${formatName(qe.middle_name)} ${formatName(qe.given_name)}`;
  }
  function formatName(name: string) {
    if (name === 'NULL' || !name) {
      return '';
    } else {
      return name;
    }
  }
  function statusChangeHandler(selectedStatus: { selectedItem: { id: string; text: string } | null }) {
    let status = '';
    if (selectedStatus && selectedStatus.selectedItem) {
      status = selectedStatus.selectedItem.id;
    }

    setSelectedStatus(status);
  }
  const columnCount = showComingFromCol ? 10 : 9;

  return (
    <div className={styles.queueListLayout}>
      {/* ---------- Toolbar: filters left, room actions right ---------- */}
      {/* Empty placeholder (no room yet): no filters or room actions, just the table */}
      {!readOnly && (
        <div className={styles.actionHeader}>
          <div className={styles.filters}>
            <Search
              size="md"
              labelText="Filter by patient name"
              placeholder="Filter by patient name"
              onChange={(e) => handlQueueSearch(e.target.value)}
              className={styles.search}
            />
            <Dropdown
              id={`queue-status-${queueRoom}`}
              size="md"
              titleText="Status"
              hideLabel
              label="All statuses"
              items={statusOptions}
              itemToString={(item) => (item ? (item.id ? item.text : 'All statuses') : '')}
              onChange={statusChangeHandler}
              className={styles.statusFilter}
            />
          </div>
          <div className={styles.actionBtns}>
            {checkIn ? (
              <>
                <span className={styles.checkedIn}>
                  <span className={styles.checkedInDot} aria-hidden /> Checked in
                </span>
                {sortedQueueEntries.length > 0 && (
                  <Button kind="danger--tertiary" size="sm" onClick={clearQueue} disabled={!canClearQueue}>
                    Clear queue
                  </Button>
                )}
                <Button kind="secondary" size="sm" onClick={handleCheckout}>
                  Check out
                </Button>
              </>
            ) : (
              <>
                <span className={styles.checkInHint}>
                  {provider
                    ? 'Check in to call patients'
                    : 'Your account is not linked to a provider — cannot check in'}
                </span>
                <Button kind="primary" size="sm" onClick={handleCheckin} disabled={!provider}>
                  Check in
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ---------- Table ---------- */}
      <div className={styles.tableSection}>
        <Table size="md" useZebraStyles={false} className={styles.table}>
          <TableHead>
            <TableRow>
              <TableHeader className={styles.indexCol}>No.</TableHeader>
              <TableHeader>Name</TableHeader>
              <TableHeader className={`${styles.numCol} ${styles.wideOnly}`}>Age</TableHeader>
              <TableHeader className={styles.wideOnly}>Waiting</TableHeader>
              <TableHeader className={styles.wideOnly}>Priority</TableHeader>
              <TableHeader className={styles.wideOnly}>Status</TableHeader>
              <TableHeader className={styles.wideOnly}>Phone</TableHeader>
              <TableHeader className={styles.wideOnly}>IDs</TableHeader>
              {showComingFromCol && <TableHeader className={styles.wideOnly}>From</TableHeader>}
              <TableHeader>Action</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredQueueEntries.length === 0 && (
              <TableRow>
                <TableCell colSpan={columnCount} className={styles.emptyCell}>
                  {searchString || selectedStatus
                    ? 'No patients match these filters.'
                    : (emptyState ?? 'No patients in this room.')}
                </TableCell>
              </TableRow>
            )}
            {pagedQueueEntries.map((val, index) => {
              const minutes = liveMinutes(val.wait_time_in_min);
              const ids = cleanIdentifiers(val.identifiers);
              return (
                <TableRow id={val.queue_entry_uuid} key={val.queue_entry_uuid}>
                  <TableCell className={styles.indexCol}>{pageOffset + index + 1}</TableCell>
                  <TableCell className={styles.nameCell}>
                    <span className={val.hide_in_queue === 1 ? styles.flaggedPatient : styles.unflaggedPatient}>
                      {checkIn && val.status !== QueueEntryStatus.Waiting ? (
                        <Link href={`${window.spaBase}/patient/${val.patient_uuid}/chart/`}>
                          {formatPatientName(val)}
                        </Link>
                      ) : (
                        formatPatientName(val)
                      )}
                    </span>
                    {/* Phones: the hidden columns that matter, as one line under the name */}
                    <span className={styles.phoneMeta}>
                      <span className={`${styles.wait} ${styles[waitClass(minutes)]}`}>
                        <Time size={12} aria-hidden />
                        {formatWaitTime(minutes)}
                      </span>
                      <Tag size="sm" type={getTagTypeByStatus(val.status)}>
                        {val.status}
                      </Tag>
                      {val.priority && (
                        <Tag size="sm" className={styles[getTagClassByPriority(val.priority)]}>
                          {val.priority}
                        </Tag>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className={`${styles.numCol} ${styles.wideOnly}`}>
                    {val.age === null || val.age === undefined ? '—' : Number(val.age) < 1 ? '< 1' : val.age}
                  </TableCell>
                  <TableCell className={styles.wideOnly}>
                    <span
                      className={`${styles.wait} ${styles[waitClass(minutes)]}`}
                      title={`${Math.max(0, minutes)} minutes`}
                    >
                      <Time size={14} aria-hidden />
                      {formatWaitTime(minutes)}
                    </span>
                  </TableCell>
                  <TableCell className={styles.wideOnly}>
                    {val.priority ? (
                      <Tag size="sm" className={styles[getTagClassByPriority(val.priority)]}>
                        {val.priority}
                      </Tag>
                    ) : (
                      <span className={styles.muted}>—</span>
                    )}
                  </TableCell>
                  <TableCell className={styles.wideOnly}>
                    <Tag size="sm" type={getTagTypeByStatus(val.status)}>
                      {val.status}
                    </Tag>
                  </TableCell>
                  <TableCell className={`${styles.muted} ${styles.wideOnly}`}>{val.phone_number || '—'}</TableCell>
                  <TableCell className={styles.wideOnly}>
                    {ids.length ? (
                      <div className={styles.identifiers}>
                        {ids.map((id) => (
                          <span key={id} className={styles.identifier}>
                            {id}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className={styles.muted}>—</span>
                    )}
                  </TableCell>
                  {showComingFromCol && (
                    <TableCell className={`${styles.muted} ${styles.wideOnly}`}>
                      {val.queue_coming_from || '—'}
                    </TableCell>
                  )}
                  {val.hide_in_queue === 0 ? (
                    <QueueActionCell
                      queueEntry={val}
                      checkIn={checkIn}
                      handleMovePatient={handleMovePatient}
                      handleTransitionPatient={handleTransitionPatient}
                      handleServePatient={handleServePatient}
                      handleSignOff={handleSignOff}
                      handleRemovePatient={handleRemovePatient}
                    />
                  ) : (
                    <TableCell />
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {totalEntries > 0 && (
          <Pagination
            className={styles.pagination}
            size="md"
            page={currentPage}
            pageSize={pageSize}
            pageSizes={PAGE_SIZES}
            totalItems={totalEntries}
            itemsPerPageText="Patients per page:"
            onChange={({ page: nextPage, pageSize: nextSize }) => {
              if (nextSize !== pageSize) {
                setPageSize(nextSize);
                setPage(1);
              } else {
                setPage(nextPage);
              }
            }}
          />
        )}
      </div>
    </div>
  );
};

export default QueueList;
