import React, { useEffect, useState } from 'react';
import {
  Button,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { CheckmarkOutline } from '@carbon/react/icons';
import { showSnackbar, useSession } from '@openmrs/esm-framework';
import styles from './clearance.component.scss';

import {
  clearConsultation,
  getClearanceCounts,
  getConsultationClearances,
  type ClearanceStatus,
  type ConsultationClearance,
} from '../../../../shared/services/consultation-clearance.resource';
import TableToolbar from '../shared/table-toolbar.component';
import EmptyState from '../shared/empty-state.component';
import { usePendingClearanceVisits } from '../active-visits/active-visits.resource';
import CashPatients from './cash.component';
import TableSkeleton from '../shared/table-skeleton.component';

const money = (n: number) => (n > 0 ? `KES ${n.toLocaleString('en-KE')}` : 'Waived');

const ClearanceTable: React.FC<{
  status: ClearanceStatus;
  locationUuid: string;
  reloadKey: number;
  onCleared: () => void;
  date?: string;
}> = ({ status, locationUuid, reloadKey, onCleared, date }) => {
  const [rows, setRows] = useState<ConsultationClearance[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearingId, setClearingId] = useState<string>('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getConsultationClearances(status, locationUuid)
      .then((data) => active && setRows(data))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [status, locationUuid, reloadKey]);

  const clear = async (id: string) => {
    setClearingId(id);
    try {
      await clearConsultation(id);
      showSnackbar({ kind: 'success', title: 'Cleared', subtitle: 'Patient can now be seen at the queue.' });
      onCleared();
    } finally {
      setClearingId('');
    }
  };

  if (loading) {
    return <TableSkeleton columns={6} />;
  }
  const dateMatched = rows
    .filter((r) => !date || new Date(r.createdAt).toLocaleDateString('en-CA') === date)
    // Awaiting payment is the CASH queue — SHA patients are cleared via their SHA
    // claim under "Pending clearance", never here. Defensive net for any legacy record.
    .filter((r) => status !== 'AWAITING_PAYMENT' || !/sha|shif/i.test(r.payer));
  if (dateMatched.length === 0) {
    return (
      <EmptyState
        message={status === 'AWAITING_PAYMENT' ? 'No patients awaiting clearance.' : 'No cleared patients yet.'}
      />
    );
  }

  const term = search.trim().toLowerCase();
  const filtered = dateMatched.filter(
    (r) => !term || `${r.patientName} ${r.queue} ${r.payer}`.toLowerCase().includes(term),
  );

  return (
    <>
      <TableToolbar
        id={`clearance-${status}`}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search patient, queue or payer…"
      />
      {filtered.length === 0 ? (
        <EmptyState message="No clearances match your search." />
      ) : (
        <div className={styles.tableCard}>
          <Table size="sm" aria-label="clearance" useZebraStyles>
            <TableHead>
              <TableRow>
                <TableHeader>Patient</TableHeader>
                <TableHeader>Queue</TableHeader>
                <TableHeader>Visit type</TableHeader>
                <TableHeader>Payer</TableHeader>
                <TableHeader className={styles.numCol}>Consultation fee</TableHeader>
                <TableHeader>{status === 'AWAITING_PAYMENT' ? 'Action' : 'Status'}</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.patientName}</TableCell>
                  <TableCell>{r.queue}</TableCell>
                  <TableCell>{r.visitType}</TableCell>
                  <TableCell>{r.payer}</TableCell>
                  <TableCell className={styles.numCol}>{money(r.amount)}</TableCell>
                  <TableCell>
                    {status === 'AWAITING_PAYMENT' ? (
                      <Button
                        kind="primary"
                        size="sm"
                        renderIcon={CheckmarkOutline}
                        disabled={clearingId === r.id}
                        onClick={() => clear(r.id)}
                      >
                        {clearingId === r.id ? 'Clearing…' : 'Mark paid & release'}
                      </Button>
                    ) : (
                      <Tag size="sm" type="green">
                        Cleared · at queue
                      </Tag>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
};

const Clearance: React.FC<{
  onChange?: () => void;
  pendingTab?: React.ReactNode;
  initialTab?: string;
  navNonce?: number;
  date?: string;
}> = ({ onChange, pendingTab, initialTab, navNonce, date }) => {
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid ?? '';
  const [reloadKey, setReloadKey] = useState(0);
  const [counts, setCounts] = useState<{ awaiting: number }>({ awaiting: 0 });
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [tabIndex, setTabIndex] = useState(0);
  const [cashPatientsCount, setCashPatientsCount] = useState(0);
  const [loadingCashPatientsCount, setLoadingCashPatientsCount] = useState(true);
  // SHA visits awaiting clearance — drives the Pending clearance tab count.
  const { count: pendingCount, isLoading: pendingLoading } = usePendingClearanceVisits(date);

  // Order of the sub-tabs (the "pending" tab only exists when pendingTab is passed).
  const tabKeys = [...(pendingTab ? ['pending'] : []), 'awaiting'];

  const refresh = () => {
    setReloadKey((k) => k + 1);
    onChange?.();
  };

  useEffect(() => {
    let active = true;
    setLoadingCounts(true);
    getClearanceCounts(locationUuid, date)
      .then((c) => active && setCounts(c))
      .finally(() => active && setLoadingCounts(false));
    return () => {
      active = false;
    };
  }, [locationUuid, reloadKey, date]);

  // A count pill that shows a small skeleton while loading, then the count
  // (defaulting to 0 when there are none).
  const countPill = (loading: boolean, value: number) => {
    if (loading) {
      return <span className={styles.pillSkeleton} aria-label="Loading count" />;
    }
    return <span className={styles.pill}>{value ?? 0}</span>;
  };

  // Jump to the sub-tab requested from the dashboard summary tiles.
  useEffect(() => {
    const i = tabKeys.indexOf(initialTab ?? '');
    if (i >= 0) {
      setTabIndex(i);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navNonce]);

  return (
    <div className={styles.clearance}>
      {/* No heading: the tabs name what this is, and the paragraph that explained it is
          on the tab that starts the work. */}
      <Tabs selectedIndex={tabIndex} onChange={({ selectedIndex }) => setTabIndex(selectedIndex)}>
        <TabList contained aria-label="Clearance" className={styles.subTabs}>
          {/* The explanation lives on the dashboard's own "Pending clearance" tab, which
              is the one you arrive through — see PENDING_HINT there. */}
          {pendingTab ? <Tab>Start SHA Visit{countPill(pendingLoading, pendingCount)}</Tab> : null}
          <Tab>Cash &amp; Mobile-Money Payments{countPill(loadingCashPatientsCount, cashPatientsCount)}</Tab>
        </TabList>
        <TabPanels>
          {pendingTab ? <TabPanel>{pendingTab}</TabPanel> : null}
          <TabPanel>
            <CashPatients
              billingDate={date}
              onCountChange={setCashPatientsCount}
              onLoadingChange={setLoadingCashPatientsCount}
            />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default Clearance;
