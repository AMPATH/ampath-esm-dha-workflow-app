import React, { useMemo, useState } from 'react';
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableExpandedRow,
  TableExpandHeader,
  TableExpandRow,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import { formatDate, parseDate, showSnackbar } from '@openmrs/esm-framework';
import { type ClaimVisit, type ClaimsReportSummaryListDto, type ClaimSummary } from '../../../../billing/types';
import { fethClaimSummaryReportList } from '../../../../billing/billing-claims.resource';
import ClaimDetailsModal from '../../../../billing/dashboard/v3/patient-bill-details/modals/claim-details/claim-details.modal';
import Paginated from '../../../../shared/ui/paginated/paginated.component';
import SectionHeading from '../../../dashboard/v3/shared/section-heading.component';
import EmptyState from '../../../dashboard/v2/shared/empty-state.component';
import TableSkeleton from '../../../dashboard/v2/shared/table-skeleton.component';
import { formatKes, humanize, payerTagType, providerTagType } from '../../../dashboard/v2/shared/table-format';
import { type TagColor } from 'src/types/types';
import styles from './summary-data.scss';

interface claimSummaryProps {
  claimSummary: ClaimSummary[];
  locationUuid: string;
  startDate: string;
  endDate: string;
}

const StatusTag: React.FC<{ status?: string; type: (s: string) => TagColor }> = ({ status, type }) =>
  status ? (
    <Tag size="sm" type={type(status)}>
      {humanize(status)}
    </Tag>
  ) : (
    <span className={styles.none}>—</span>
  );

const rowKey = (cs: ClaimSummary) => `${cs.provider_status ?? ''}|${cs.payer_status ?? ''}`;

const SUMMARY_COLUMNS = 6; // expand toggle, #, provider, payer, count, amount

/** One status's claims, shown inside its expanded summary row. */
const ClaimsLineList: React.FC<{
  claims?: ClaimVisit[];
  loading: boolean;
  failed: boolean;
  label: string;
  onView: (cv: ClaimVisit) => void;
  onRetry: () => void;
}> = ({ claims, loading, failed, label, onView, onRetry }) => {
  if (loading) return <TableSkeleton columns={7} rows={3} />;
  if (failed) {
    return (
      <div className={styles.lineListMessage}>
        Could not load these claims.{' '}
        <Button kind="ghost" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  if (!claims || claims.length === 0) {
    return <EmptyState message="No claims found" hint="These claims may have moved to another status." />;
  }
  return (
    <Paginated items={claims} itemsPerPageText="Claims per page:">
      {(pageRows, offset) => (
        <div className={styles.lineListCard}>
          <Table aria-label={`Claims: ${label}`} size="sm">
            <TableHead>
              <TableRow>
                <TableHeader className={styles.numCol}>#</TableHeader>
                <TableHeader>Visit date</TableHeader>
                <TableHeader>Patient (CR)</TableHeader>
                <TableHeader>Service type</TableHeader>
                <TableHeader className={styles.amountCol}>Claim amount</TableHeader>
                <TableHeader>Provider status</TableHeader>
                <TableHeader>Payer status</TableHeader>
                <TableHeader className={styles.rowAction}>
                  <span className={styles.srOnly}>Actions</span>
                </TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {pageRows.map((cv, index) => (
                <TableRow key={cv.id ?? offset + index}>
                  <TableCell className={styles.numCol}>{offset + index + 1}</TableCell>
                  <TableCell className={styles.nowrap}>{formatDate(parseDate(cv.visitStart))}</TableCell>
                  <TableCell className={styles.nowrap}>{cv.patientId}</TableCell>
                  <TableCell>{humanize(cv.serviceType)}</TableCell>
                  <TableCell className={styles.amountCol}>{formatKes(cv.totalClaimAmount)}</TableCell>
                  <TableCell>
                    <StatusTag status={cv.providerStatus} type={providerTagType} />
                  </TableCell>
                  <TableCell>
                    <StatusTag status={cv.payerStatus} type={payerTagType} />
                  </TableCell>
                  <TableCell className={styles.rowAction}>
                    <Button kind="ghost" size="sm" renderIcon={ArrowRight} onClick={() => onView(cv)}>
                      View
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

/** The report: one row per status. Opening a row shows its claims right under it. */
const ClaimSummaryData: React.FC<claimSummaryProps> = ({ claimSummary, locationUuid, startDate, endDate }) => {
  const [openKey, setOpenKey] = useState<string | null>(null);
  /** Claims already fetched, per status row, so reopening a row is instant. */
  const [claimsByRow, setClaimsByRow] = useState<Record<string, ClaimVisit[]>>({});
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [selectedClaimVisit, setSelectedClaimVisit] = useState<ClaimVisit | null>(null);
  const totalNoOfClaims = useMemo(
    () => claimSummary.reduce((sum, item) => sum + (Number(item.total) || 0), 0),
    [claimSummary],
  );
  const totalClaimAmount = useMemo(
    () => claimSummary.reduce((sum, item) => sum + (Number(item.total_claim_amount) || 0), 0),
    [claimSummary],
  );

  async function loadClaims(cs: ClaimSummary) {
    const key = rowKey(cs);
    setLoadingKey(key);
    setFailedKey(null);
    const payload: ClaimsReportSummaryListDto = { startDate, endDate, locationUuid };
    if (cs.provider_status) payload['providerStatus'] = cs.provider_status;
    if (cs.payer_status) payload['payerStatus'] = cs.payer_status;
    try {
      const resp = await fethClaimSummaryReportList(payload);
      setClaimsByRow((current) => ({ ...current, [key]: resp ?? [] }));
    } catch (error) {
      setFailedKey(key);
      showSnackbar({
        kind: 'error',
        title: 'Error fetching claim summary list',
        subtitle: 'Error fetching claim summary list',
      });
    } finally {
      setLoadingKey((current) => (current === key ? null : current));
    }
  }

  function toggleRow(cs: ClaimSummary, index: number) {
    const key = rowKey(cs);
    if (openKey === key) {
      setOpenKey(null);
      return;
    }
    setOpenKey(key);
    if (!claimsByRow[key]) void loadClaims(cs);
    // Keep the opened row in view (the one above may have just closed).
    requestAnimationFrame(() => {
      const rows = document.querySelectorAll(`.${styles.statusRow}`);
      rows[index]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  if (claimSummary.length === 0) {
    return <EmptyState message="No claims in this date range" hint="Pick other dates and generate the report again." />;
  }

  return (
    <div className={styles.claimSummaryLayout}>
      <section className={styles.section}>
        <SectionHeading title="Claims by status" count={claimSummary.length} />
        <p className={styles.hint}>Open a row to see its claims.</p>
        <div className={styles.tableCard}>
          <Table aria-label="Claims by status" size="sm">
            <TableHead>
              <TableRow>
                <TableExpandHeader aria-label="Show claims" />
                <TableHeader className={styles.numCol}>#</TableHeader>
                <TableHeader>Provider status</TableHeader>
                <TableHeader>Payer status</TableHeader>
                <TableHeader className={styles.amountCol}>No. of claims</TableHeader>
                <TableHeader className={styles.amountCol}>Total claim amount</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {claimSummary.map((cs, index) => {
                const key = rowKey(cs);
                const isOpen = openKey === key;
                const label = [cs.provider_status, cs.payer_status].filter(Boolean).map(humanize).join(' · ');
                return (
                  <React.Fragment key={key || index}>
                    <TableExpandRow
                      isExpanded={isOpen}
                      onExpand={() => toggleRow(cs, index)}
                      aria-label={isOpen ? `Hide ${label} claims` : `Show ${label} claims`}
                      className={`${styles.statusRow} ${isOpen ? styles.openRow : ''}`}
                      // The whole row opens it, not just the chevron (Carbon passes extra props to the <tr>).
                      {...{
                        onClick: (e: React.MouseEvent) => {
                          if (!(e.target as HTMLElement).closest('button')) toggleRow(cs, index);
                        },
                      }}
                    >
                      <TableCell className={styles.numCol}>{index + 1}</TableCell>
                      <TableCell>
                        <StatusTag status={cs.provider_status} type={providerTagType} />
                      </TableCell>
                      <TableCell>
                        <StatusTag status={cs.payer_status} type={payerTagType} />
                      </TableCell>
                      <TableCell className={styles.amountCol}>{cs?.total ?? 0}</TableCell>
                      <TableCell className={styles.amountCol}>{formatKes(cs?.total_claim_amount)}</TableCell>
                    </TableExpandRow>
                    {isOpen && (
                      <TableExpandedRow colSpan={SUMMARY_COLUMNS} className={styles.expanded}>
                        <div className={styles.expandedInner}>
                          <ClaimsLineList
                            claims={claimsByRow[key]}
                            loading={loadingKey === key}
                            failed={failedKey === key}
                            label={label}
                            onView={setSelectedClaimVisit}
                            onRetry={() => loadClaims(cs)}
                          />
                        </div>
                      </TableExpandedRow>
                    )}
                  </React.Fragment>
                );
              })}
              <TableRow className={styles.totalsRow}>
                <TableCell />
                <TableCell />
                <TableCell>Totals</TableCell>
                <TableCell />
                <TableCell className={styles.amountCol}>{totalNoOfClaims}</TableCell>
                <TableCell className={styles.amountCol}>{formatKes(totalClaimAmount)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </section>

      {selectedClaimVisit && (
        <ClaimDetailsModal
          open
          consentToken={selectedClaimVisit.authorizationCode ?? ''}
          onClose={() => setSelectedClaimVisit(null)}
          locationUuid={locationUuid}
        />
      )}
    </div>
  );
};

export default ClaimSummaryData;
