import React, { useEffect, useMemo, useState } from 'react';
import styles from './claims-stats-dashboard.component.scss';
import { fethClaimVisits } from '../../../billing-claims.resource';
import { ClaimPayerStatus, ClaimProviderStatus } from '../types';
import ClaimStatsListModal from './modal/claim-stats-list/claim-stats-list.modal';
import AgregateStatCard from '../../../../shared/ui/aggregate-stat-card/aggregate-stat-card';
import SummaryPanel, { type SummaryItem } from '../../../../shared/ui/summary-panel/summary-panel.component';
import { type ClaimVisit, type FetchClaimVisitDto } from '../../../types';
import { showSnackbar } from '@openmrs/esm-framework';
import OverviewCard from '../../../../shared/ui/overview-card/overview-card.component';
import { ChartColumn } from '@carbon/react/icons';

const KES = new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "Today" for today's date, otherwise e.g. "14 Dec 2026". */
function dayLabel(ymd: string) {
  const today = new Date().toLocaleDateString('en-CA');
  if (!ymd || ymd === today) {
    return 'Today';
  }
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface ClaimsStatsDashboardProps {
  reportDate: string;
  locationUuid: string;
  /** Right side of the card header, e.g. the page's date picker. */
  actions?: React.ReactNode;
}
const ClaimsStatsDashboard: React.FC<ClaimsStatsDashboardProps> = ({ locationUuid, reportDate, actions }) => {
  const [claimVisits, setClaimVisits] = useState<ClaimVisit[]>([]);
  const [showClaimsListModal, setShowClaimsListModal] = useState<boolean>(false);
  const [selectedIndicator, setSelectedIndicator] = useState<string>('');
  const [selectedClaims, setSelectedClaims] = useState<ClaimVisit[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const draftClaims: ClaimVisit[] = useMemo(() => getClaimByType(ClaimProviderStatus.Draft), [claimVisits]);
  const closedClaims: ClaimVisit[] = useMemo(() => getClaimByType(ClaimProviderStatus.Closed), [claimVisits]);
  const submissionReadyClaims: ClaimVisit[] = useMemo(
    () => getClaimByType(ClaimProviderStatus.SubmissionReady),
    [claimVisits],
  );
  const submittedClaims: ClaimVisit[] = useMemo(() => getClaimByType(ClaimProviderStatus.Submitted), [claimVisits]);
  const failedToSubmit: ClaimVisit[] = useMemo(() => getClaimByType(ClaimProviderStatus.FailedToSubmit), [claimVisits]);
  const rejectedClaims: ClaimVisit[] = useMemo(
    () => getClaimByType(ClaimProviderStatus.Submitted, ClaimPayerStatus.Rejected),
    [claimVisits],
  );
  const approvedClaims: ClaimVisit[] = useMemo(
    () => [
      ...getClaimByType(ClaimProviderStatus.Submitted, ClaimPayerStatus.Approved),
      ...getClaimByType(ClaimProviderStatus.SubmissionReady, ClaimPayerStatus.Approved),
      ...getClaimByType(ClaimProviderStatus.FailedToSubmit, ClaimPayerStatus.Approved),
    ],
    [claimVisits],
  );
  const paidClaims: ClaimVisit[] = useMemo(
    () => getClaimByType(ClaimProviderStatus.Submitted, ClaimPayerStatus.Paid),
    [claimVisits],
  );
  useEffect(() => {
    if (locationUuid && reportDate) {
      getClaimVisits();
    }
  }, [locationUuid, reportDate]);
  function handleIndicatorSelection(indicator: ClaimProviderStatus | ClaimPayerStatus | 'Total' | string) {
    setSelectedIndicator(indicator);
    let claims: ClaimVisit[] = [];
    switch (indicator) {
      case 'Total':
        claims = claimVisits;
        break;
      case ClaimProviderStatus.Closed:
        claims = closedClaims;
        break;
      case ClaimProviderStatus.Draft:
        claims = draftClaims;
        break;
      case ClaimProviderStatus.SubmissionReady:
        claims = submissionReadyClaims;
        break;
      case ClaimProviderStatus.FailedToSubmit:
        claims = failedToSubmit;
        break;
      case ClaimProviderStatus.Submitted:
        claims = submittedClaims;
        break;
      case ClaimPayerStatus.Approved:
        claims = approvedClaims;
        break;
      case ClaimPayerStatus.Rejected:
        claims = rejectedClaims;
        break;
      case ClaimPayerStatus.Paid:
        claims = paidClaims;
        break;
      default:
        claims = [];
    }
    setSelectedClaims(claims);
    setShowClaimsListModal(true);
  }
  function handleCloseClaimStatsListModal() {
    setShowClaimsListModal(false);
  }
  async function getClaimVisits() {
    const claimVisitsPayload = getClaimVisitsPayload();
    setIsLoading(true);
    try {
      const resp = await fethClaimVisits(claimVisitsPayload);
      if (resp) {
        setClaimVisits(resp);
      } else {
        setClaimVisits([]);
      }
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'A fetching claim data',
        subtitle: 'An error occurred while fetching claim data, please reload or contact support',
      });
    } finally {
      setIsLoading(false);
    }
  }
  function getClaimVisitsPayload(): FetchClaimVisitDto {
    return {
      locationUuid: locationUuid,
      visitDate: reportDate,
    };
  }

  function getClaimByType(providerStatus: string, payerStatus?: string) {
    return claimVisits.filter((v) => {
      if (providerStatus && !payerStatus) {
        return v.providerStatus === providerStatus;
      } else if (providerStatus && payerStatus) {
        return v.providerStatus === providerStatus && v.payerStatus === payerStatus;
      } else {
        return true;
      }
    });
  }

  const kes = (claims: ClaimVisit[]) =>
    `KES ${KES.format(claims.reduce((sum, c) => sum + (Number(c?.totalClaimAmount) || 0), 0))}`;

  const item = (label: string, indicator: string, claims: ClaimVisit[], attention = false): SummaryItem => ({
    label,
    value: claims.length,
    note: kes(claims),
    attention: attention && claims.length > 0,
    onClick: () => handleIndicatorSelection(indicator),
    actionLabel: `Show ${label.toLowerCase()} claims`,
  });

  // Two rows following the claim's path: before submission · after it
  const summaries: SummaryItem[] = [
    item('Draft', ClaimProviderStatus.Draft, draftClaims),
    item('Submission ready', ClaimProviderStatus.SubmissionReady, submissionReadyClaims),
    item('Failed to submit', ClaimProviderStatus.FailedToSubmit, failedToSubmit, true),
    item('Closed', ClaimProviderStatus.Closed, closedClaims),
    item('Submitted', ClaimProviderStatus.Submitted, submittedClaims),
    item('Approved', ClaimPayerStatus.Approved, approvedClaims),
    item('Rejected', ClaimPayerStatus.Rejected, rejectedClaims, true),
    item('Paid', ClaimPayerStatus.Paid, paidClaims),
  ];

  return (
    <>
      <OverviewCard title="Claim statistics" icon={<ChartColumn size={20} />} actions={actions} className={styles.card}>
        <div className={styles.tiles} aria-live="polite">
          <AgregateStatCard
            className={styles.mainTile}
            title="Claims"
            label={dayLabel(reportDate)}
            loading={isLoading}
            totalCount={claimVisits.length}
            footnote={<span className={styles.mainValue}>{kes(claimVisits)}</span>}
            stats={[
              { title: 'Submitted', count: submittedClaims.length },
              { title: 'Approved', count: approvedClaims.length },
              { title: 'Paid', count: paidClaims.length },
            ]}
            onStatDetailsRequest={claimVisits.length ? () => handleIndicatorSelection('Total') : undefined}
            detailsLabel="View claims"
          />
          <SummaryPanel items={summaries} loading={isLoading} ariaLabel="Claims by status" columns={4} inline />
        </div>
      </OverviewCard>
      {showClaimsListModal && selectedIndicator && (
        <ClaimStatsListModal
          open={showClaimsListModal}
          indicator={selectedIndicator}
          onCloseClaimStatsListModal={handleCloseClaimStatsListModal}
          claimVisits={selectedClaims}
        />
      )}
    </>
  );
};

export default ClaimsStatsDashboard;
