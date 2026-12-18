import { Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tag } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import { launchWorkspace2, useSession } from '@openmrs/esm-framework';
import React, { useCallback, useEffect, useState } from 'react';
import { type PendingBillLineItems, type ActiveCashVisit } from '../types';
import { getActiveCashVisits } from '../../../billing-claims.resource';
import { SEND_TO_QUEUE_WORKSPACE } from '../../../../registry/modal/send-to-triage/send-to-queue.modal';
import styles from './cash-patients.scss';
import Paginated from '../../../../shared/ui/paginated/paginated.component';
import TableSkeleton from '../shared/table-skeleton.component';
import EmptyState, { DATE_HINT } from '../shared/empty-state.component';

interface CashPatientsProps {
  billingDate: string;
  onCountChange: (count: number) => void;
  onLoadingChange: (loading: boolean) => void;
}

const arrivalTime = (row: ActiveCashVisit | PendingBillLineItems): number => {
  const raw = ('date_started' in row && row.date_started) || row.line_item_date;
  const time = raw ? new Date(raw).getTime() : NaN;
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
};

const CashPatients: React.FC<CashPatientsProps> = ({ billingDate, onCountChange, onLoadingChange }) => {
  const [cashPatients, setCashPatients] = useState<ActiveCashVisit[]>([]);
  const [pendingBillItems] = useState<PendingBillLineItems[]>([]);
  const [loading, setLoading] = useState(true);

  const session = useSession();

  const locationUuid = session.sessionLocation?.uuid;

  const fetchAll = useCallback(async () => {
    if (!locationUuid) {
      setLoading(false);
      onLoadingChange(false);
      return;
    }
    setLoading(true);
    onLoadingChange(true);
    try {
      const data = await getActiveCashVisits(locationUuid, billingDate);
      // const [visitsRes, pendingRes] = await Promise.all([
      //   getActiveCashVisits(locationUuid, billingDate),
      //   // getFacilityBillLineItems(locationUuid, billingDate),
      // ]);
      const patients = data?.results ?? [];
      setCashPatients(patients);
      onCountChange(patients.length);
      // setPendingBillItems(pendingRes ?? []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      onLoadingChange(false);
    }
  }, [billingDate, locationUuid, onCountChange, onLoadingChange]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const mergedPatients: (ActiveCashVisit | PendingBillLineItems)[] = (() => {
    const pendingByVisitUuid = new Map(pendingBillItems.map((item) => [item.visit_uuid, item]));

    const result: (ActiveCashVisit | PendingBillLineItems)[] = [...pendingBillItems];

    cashPatients.forEach((visit) => {
      if (!pendingByVisitUuid.has(visit.visit_uuid)) {
        result.push(visit);
      }
    });

    return result.sort((a, b) => arrivalTime(a) - arrivalTime(b));
  })();

  const handleGenerateBill = (
    visit: ActiveCashVisit | PendingBillLineItems,
    patientUuid: string,
    visitTypeUuid: string,
    visitUuid: string,
    billUuid: string,
    paymentModeUuid: string,
  ) => {
    if ('cash_point' in visit) {
      launchWorkspace2('pay-cash-workspace', {
        lineItems: visit.pending_line_items,
        billUuid: billUuid,
        paymentModeUuid,
        paymentMethod: visit.payment_method,
        onPaymentSuccess: fetchAll,
        openMaximized: true,
      });
      return;
    }

    void launchWorkspace2(SEND_TO_QUEUE_WORKSPACE, {
      workspaceTitle: `${visit.payment_method} billing`,
      patientUuid,
      visitUuid,
      visitTypeUuid,
      isCash: /cash/i.test(visit.payment_method),
      isMobileMoney: /mobile[\s-]?money|m-?pesa/i.test(visit.payment_method),
      onModalClose,
    });
  };

  function onModalClose(result?: { success: boolean }): void {
    if (result?.success) {
      void fetchAll();
    }
  }
  if (loading && mergedPatients.length === 0) {
    return <TableSkeleton columns={5} />;
  }
  if (mergedPatients.length === 0) {
    return <EmptyState message="No cash or mobile-money patients" hint={DATE_HINT} />;
  }

  return (
    <Paginated items={mergedPatients}>
      {(pageRows, offset) => (
        <div className={styles.tableCard}>
          <Table aria-label="Cash and mobile-money patients" size="sm" useZebraStyles>
            <TableHead>
              <TableRow>
                <TableHeader className={styles.numCol}>#</TableHeader>
                <TableHeader>Patient</TableHeader>
                <TableHeader>Identifiers</TableHeader>
                <TableHeader>Payment method</TableHeader>
                <TableHeader>Visit type</TableHeader>
                <TableHeader className={styles.rowAction}>
                  <span className={styles.srOnly}>Actions</span>
                </TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {pageRows.map((visit, index) => (
                <TableRow key={visit.visit_uuid ?? index}>
                  <TableCell className={styles.numCol}>{offset + index + 1}</TableCell>
                  <TableCell>{visit.patient_name}</TableCell>
                  <TableCell className={styles.nowrap}>{visit.identifiers || '—'}</TableCell>
                  <TableCell>
                    {visit.payment_method ? (
                      <Tag size="sm" type={/mobile|m-?pesa/i.test(visit.payment_method) ? 'cyan' : 'teal'}>
                        {visit.payment_method}
                      </Tag>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>{visit.visit_type || '—'}</TableCell>
                  <TableCell className={styles.rowAction}>
                    <Button
                      size="sm"
                      kind="tertiary"
                      renderIcon={ArrowRight}
                      onClick={() =>
                        handleGenerateBill(
                          visit,
                          visit.patient_uuid,
                          visit.visit_type_uuid,
                          visit.visit_uuid,
                          visit.bill_uuid,
                          visit.cash_mode_uuid,
                        )
                      }
                    >
                      Open billing
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Paginated>
  );
};

export default CashPatients;
