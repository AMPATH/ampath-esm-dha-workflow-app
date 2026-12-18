import React, { useState } from 'react';
import { ChartColumn } from '@carbon/react/icons';
import { showSnackbar } from '@openmrs/esm-framework';
import { type ClaimSummary, type ClaimsReportSummaryListDto } from '../../../../billing/types';
import { fethClaimSummaryReportList } from '../../../../billing/billing-claims.resource';
import { ClaimPayerStatus, ClaimProviderStatus } from '../../../dashboard/v3/types';
import {
  CLAIMS_LIST_WORKSPACE,
  type ClaimsListWorkspaceProps,
} from '../../../dashboard/v3/claims-stats-dashboard/claims-list/claims-list.workspace';
import AgregateStatCard from '../../../../shared/ui/aggregate-stat-card/aggregate-stat-card';
import SummaryPanel, { type SummaryItem } from '../../../../shared/ui/summary-panel/summary-panel.component';
import OverviewCard from '../../../../shared/ui/overview-card/overview-card.component';
import statsStyles from '../../../dashboard/v3/claims-stats-dashboard/claims-stats-dashboard.component.scss';
import { launchMaximizedWorkspace } from '../../../../shared/utils/workspace-window';

const KES = new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "1 Dec – 15 Dec 2026" */
export function rangeLabel(startDate: string, endDate: string) {
  const fmt = (ymd: string, withYear: boolean) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      ...(withYear ? { year: 'numeric' } : {}),
    });
  };
  if (startDate === endDate) return fmt(startDate, true);
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  return `${fmt(startDate, !sameYear)} – ${fmt(endDate, true)}`;
}

/** A status tile: which report rows it adds up, and how to fetch its claims. */
interface Indicator {
  label: string;
  match: (row: ClaimSummary) => boolean;
  query: Pick<ClaimsReportSummaryListDto, 'providerStatus' | 'payerStatus'>;
  attention?: boolean;
}

const is = (provider?: string, payer?: string) => (row: ClaimSummary) =>
  (!provider || row.provider_status === provider) && (!payer || row.payer_status === payer);

// Same tiles, in the same order, as the Accounting page's "Claim statistics":
// before submission · after it.
const INDICATORS: Indicator[] = [
  { label: 'Draft', match: is(ClaimProviderStatus.Draft), query: { providerStatus: ClaimProviderStatus.Draft } },
  {
    label: 'Submission ready',
    match: is(ClaimProviderStatus.SubmissionReady),
    query: { providerStatus: ClaimProviderStatus.SubmissionReady },
  },
  {
    label: 'Failed to submit',
    match: is(ClaimProviderStatus.FailedToSubmit),
    query: { providerStatus: ClaimProviderStatus.FailedToSubmit },
    attention: true,
  },
  { label: 'Closed', match: is(ClaimProviderStatus.Closed), query: { providerStatus: ClaimProviderStatus.Closed } },
  {
    label: 'Submitted',
    match: is(ClaimProviderStatus.Submitted),
    query: { providerStatus: ClaimProviderStatus.Submitted },
  },
  {
    label: 'Approved',
    match: is(undefined, ClaimPayerStatus.Approved),
    query: { payerStatus: ClaimPayerStatus.Approved },
  },
  {
    label: 'Rejected',
    match: is(ClaimProviderStatus.Submitted, ClaimPayerStatus.Rejected),
    query: { providerStatus: ClaimProviderStatus.Submitted, payerStatus: ClaimPayerStatus.Rejected },
    attention: true,
  },
  {
    label: 'Paid',
    match: is(ClaimProviderStatus.Submitted, ClaimPayerStatus.Paid),
    query: { providerStatus: ClaimProviderStatus.Submitted, payerStatus: ClaimPayerStatus.Paid },
  },
];

const count = (rows: ClaimSummary[]) => rows.reduce((sum, r) => sum + (Number(r.total) || 0), 0);
const amount = (rows: ClaimSummary[]) =>
  `KES ${KES.format(rows.reduce((sum, r) => sum + (Number(r.total_claim_amount) || 0), 0))}`;

interface ReportStatisticsProps {
  /** Undefined until a report has been generated. */
  claimSummary?: ClaimSummary[];
  startDate: string;
  endDate: string;
  locationUuid: string;
  loading?: boolean;
  /** Right side of the card header: the date range and its buttons. */
  actions?: React.ReactNode;
}

/** The report's totals as the Accounting page's "Claim statistics" tiles. A tile opens its claims. */
const ReportStatistics: React.FC<ReportStatisticsProps> = ({
  claimSummary,
  startDate,
  endDate,
  locationUuid,
  loading = false,
  actions,
}) => {
  const hasData = Boolean(claimSummary) && !loading;
  const rows = claimSummary ?? [];
  const [opening, setOpening] = useState<string | null>(null);
  const period = startDate && endDate ? rangeLabel(startDate, endDate) : 'No range selected';
  const rowsFor = (indicator: Indicator) => rows.filter(indicator.match);
  const countOf = (label: string) => count(rowsFor(INDICATORS.find((i) => i.label === label)));

  async function openClaims(title: string, query: Indicator['query']) {
    if (opening) return;
    setOpening(title);
    try {
      const claims = await fethClaimSummaryReportList({ startDate, endDate, locationUuid, ...query });
      void launchMaximizedWorkspace<ClaimsListWorkspaceProps>(CLAIMS_LIST_WORKSPACE, {
        title,
        subtitle: period,
        claimVisits: claims ?? [],
      });
    } catch (error) {
      showSnackbar({ kind: 'error', title: 'Error fetching claims', subtitle: 'Please retry or contact support' });
    } finally {
      setOpening(null);
    }
  }

  const items: SummaryItem[] = INDICATORS.map((indicator) => {
    const matched = rowsFor(indicator);
    const total = count(matched);
    return {
      label: indicator.label,
      value: hasData ? total : '—',
      note: !hasData ? '\u00a0' : opening === `${indicator.label} claims` ? 'Opening…' : amount(matched),
      attention: hasData && Boolean(indicator.attention) && total > 0,
      onClick: hasData && total > 0 ? () => openClaims(`${indicator.label} claims`, indicator.query) : undefined,
      actionLabel: `Show ${indicator.label.toLowerCase()} claims`,
    };
  });

  return (
    <OverviewCard
      title="Claim statistics"
      icon={<ChartColumn size={20} />}
      actions={actions}
      className={statsStyles.card}
    >
      <div className={statsStyles.tiles} aria-live="polite">
        <AgregateStatCard
          className={statsStyles.mainTile}
          title="Claims"
          label={period}
          loading={loading}
          totalCount={hasData ? count(rows) : '—'}
          footnote={<span className={statsStyles.mainValue}>{hasData ? amount(rows) : '\u00a0'}</span>}
          stats={[
            { title: 'Submitted', count: countOf('Submitted') },
            { title: 'Approved', count: countOf('Approved') },
            { title: 'Paid', count: countOf('Paid') },
          ]}
        />
        <SummaryPanel items={items} loading={loading} ariaLabel="Claims by status" columns={4} inline />
      </div>
    </OverviewCard>
  );
};

export default ReportStatistics;
