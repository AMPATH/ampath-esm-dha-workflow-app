import React, { useEffect, useMemo, useState } from 'react';
import styles from './claim-visits.component.scss';
import { fetchFacilityClaimVisits } from '../../../../billing-claims.resource';
import { type ClaimVisitReponse, type ClaimVisitsDto } from '../../types';
import { formatDate, parseDate, showSnackbar } from '@openmrs/esm-framework';
import {
  Button,
  ComboBox,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  TextInput,
} from '@carbon/react';
import {
  CLAIM_DETAILS_WORKSPACE,
  type ClaimDetailsWorkspaceProps,
} from '../claim-details-workspace/claim-details.workspace';
import { ClaimPayerStatus, ClaimProviderStatus, ClaimServiceType } from '../../../../../billing/dashboard/v3/types';
import { type TagColor } from 'src/types/types';
import TableSkeleton from '../../shared/table-skeleton.component';
import { formatKes, humanize, payerTagType } from '../../shared/table-format';
import EmptyState, { DATE_HINT } from '../../shared/empty-state.component';
import { ArrowRight, Renew, Reset } from '@carbon/react/icons';
import Paginated from '../../../../../shared/ui/paginated/paginated.component';
import { launchMaximizedWorkspace } from '../../../../../shared/utils/workspace-window';
/** The "ALL" choice at the top of each filter: one shared object so the box can show it as selected. */
const ALL_OPTION = { text: 'ALL', id: 'ALL' };
/** The option a filter box shows for a filter value; nothing (an empty box) once the filters are reset. */
const optionFor = (options: { text: string; id: string }[], id: string) =>
  id === ALL_OPTION.id ? ALL_OPTION : (options.find((o) => o.id === id) ?? null);

interface claimVisitsProps {
  locationUuid: string;
  billingDate: string;
  onDateChange?: (value: string) => void;
}
const ClaimVisits: React.FC<claimVisitsProps> = ({ locationUuid, billingDate, onDateChange }) => {
  const [claimVisits, setClaimVisits] = useState<ClaimVisitReponse[]>();
  const [loading, setLoading] = useState<boolean>(false);
  const [selectedProviderStatus, setSelectedProviderStatus] = useState<string>('');
  const [selectedPayerStatus, setSelectedPayerStatus] = useState<string>('');
  const [searchString, setSearchString] = useState<string>();
  const [selectedServiceType, setSelectedServiceType] = useState<string>('');
  const providerStatusOptions = Object.values(ClaimProviderStatus).map((s) => {
    return {
      text: s,
      id: s,
    };
  });
  const payerStatusOptions = Object.values(ClaimPayerStatus).map((s) => {
    return {
      text: s,
      id: s,
    };
  });
  const serviceTypeOptions = Object.values(ClaimServiceType).map((s) => {
    return {
      text: s,
      id: s,
    };
  });
  const filteredClaimVisits = useMemo(
    () => filterClaimsVisits(claimVisits ?? []),
    [claimVisits, selectedProviderStatus, selectedPayerStatus, searchString, selectedServiceType],
  );
  useEffect(() => {
    if (locationUuid && billingDate) {
      getFacilityClaimVisits();
    }
  }, [locationUuid, billingDate]);
  if (!locationUuid || !billingDate) {
    return <></>;
  }
  function generateClaimsVisitPayload(): ClaimVisitsDto {
    return {
      locationUuid: locationUuid ?? '',
      visitDate: billingDate,
    };
  }
  async function getFacilityClaimVisits() {
    setLoading(true);
    const facilityClaimsVisitsPayload = generateClaimsVisitPayload();
    try {
      const data = await fetchFacilityClaimVisits(facilityClaimsVisitsPayload);
      if (data) {
        setClaimVisits(data);
      }
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'Error fetching facility bills',
        subtitle: 'An error occurred while fetehcing facility bills, please reload or contact support',
      });
    } finally {
      setLoading(false);
    }
  }
  // The claim's details open in a side drawer, so the list stays where it was underneath
  function handleSelectedClaimsVisit(selectedVisit: ClaimVisitReponse) {
    void launchMaximizedWorkspace<ClaimDetailsWorkspaceProps>(CLAIM_DETAILS_WORKSPACE, {
      consentToken: selectedVisit.authorizationCode,
      locationUuid,
      title: selectedVisit.patientId,
    });
  }
  function providerStatusChangeHandler(selectedStatus: { selectedItem: { id: string; text: string } }) {
    let status = '';
    if (selectedStatus && selectedStatus.selectedItem) {
      status = selectedStatus.selectedItem.id;
    }

    setSelectedProviderStatus(status);
  }
  function payerStatusChangeHandler(selectedStatus: { selectedItem: { id: string; text: string } }) {
    let status = '';
    if (selectedStatus && selectedStatus.selectedItem) {
      status = selectedStatus.selectedItem.id;
    }

    setSelectedPayerStatus(status);
  }
  function serviceTypeChangeHandler(selectedStatus: { selectedItem: { id: string; text: string } }) {
    let serviceType = '';
    if (selectedStatus && selectedStatus.selectedItem) {
      serviceType = selectedStatus.selectedItem.id;
    }
    setSelectedServiceType(serviceType);
  }
  const getTagTypeByStatus = (status: string): TagColor => {
    let type: TagColor;
    switch (status) {
      case ClaimProviderStatus.Submitted:
        type = 'green';
        break;
      case ClaimProviderStatus.SubmissionReady:
        type = 'gray';
        break;
      case ClaimProviderStatus.FailedToSubmit:
        type = 'blue';
        break;
      case ClaimProviderStatus.Draft:
        type = 'gray';
        break;
      case ClaimProviderStatus.Closed:
        type = 'gray';
        break;
      case ClaimProviderStatus.TimeBarred:
        type = 'red';
        break;
      default:
        type = 'gray';
    }
    return type;
  };

  const handleVisitsSearch = (searchTerm: string) => {
    setSearchString(searchTerm);
  };

  function filterClaimsVisits(claimVisits: ClaimVisitReponse[]) {
    return claimVisits
      .filter((b) => {
        if (!selectedProviderStatus || selectedProviderStatus === 'ALL') {
          return true;
        }
        return b.providerStatus === selectedProviderStatus;
      })
      .filter((b) => {
        if (!searchString) {
          return true;
        }
        const searchVal = searchString ? searchString.toLowerCase() : '';
        return b.patientId?.trim().toLowerCase().includes(searchVal);
      })
      .filter((b) => {
        if (!selectedPayerStatus || selectedPayerStatus === 'ALL') {
          return true;
        }
        return b.payerStatus === selectedPayerStatus;
      })
      .filter((b) => {
        if (!selectedServiceType || selectedServiceType === 'ALL') {
          return true;
        }
        return b.serviceType === selectedServiceType;
      });
  }
  // Filters only once there's something to filter; Refresh stays either way
  const hasData = (claimVisits ?? []).length > 0;
  // First load (or a new date): only the skeleton. The toolbar returns once there is data,
  // or with just Refresh when the date has nothing.
  const firstLoad = loading && !hasData;
  const filtersActive =
    Boolean(searchString) ||
    [selectedProviderStatus, selectedPayerStatus, selectedServiceType].some((v) => v && v !== 'ALL');
  function handleResetFilters() {
    setSearchString('');
    setSelectedProviderStatus('');
    setSelectedPayerStatus('');
    setSelectedServiceType('');
  }
  function handleRefresh() {
    getFacilityClaimVisits();
  }
  return (
    <>
      <div className={styles.claimVisitsLayout}>
        {!firstLoad && (
          <div className={styles.filterRow}>
            {hasData && (
              <>
                <div className={styles.filter}>
                  <ComboBox
                    size="sm"
                    onChange={providerStatusChangeHandler}
                    id="provider-status-combobox"
                    items={[ALL_OPTION, ...providerStatusOptions]}
                    itemToString={(item) => (item ? item.text : '')}
                    titleText="Claim Provider Status"
                    selectedItem={optionFor(providerStatusOptions, selectedProviderStatus)}
                  />
                </div>
                <div className={styles.filter}>
                  <ComboBox
                    size="sm"
                    onChange={serviceTypeChangeHandler}
                    id="service-type-combobox"
                    items={[ALL_OPTION, ...serviceTypeOptions]}
                    itemToString={(item) => (item ? item.text : '')}
                    titleText="Service Type"
                    selectedItem={optionFor(serviceTypeOptions, selectedServiceType)}
                  />
                </div>
                <div className={styles.filter}>
                  <ComboBox
                    size="sm"
                    onChange={payerStatusChangeHandler}
                    id="payer-status-combobox"
                    items={[ALL_OPTION, ...payerStatusOptions]}
                    itemToString={(item) => (item ? item.text : '')}
                    titleText="Claim Payer Status"
                    selectedItem={optionFor(payerStatusOptions, selectedPayerStatus)}
                  />
                </div>
                <div className={styles.filter}>
                  <TextInput
                    size="sm"
                    id="queue-search"
                    labelText="Identifier"
                    onChange={(e) => handleVisitsSearch(e.target.value)}
                    placeholder="Enter patient identifier to filter"
                    value={searchString}
                  />
                </div>
              </>
            )}
            <div className={styles.actionCol}>
              {hasData && (
                <Button
                  kind="ghost"
                  size="sm"
                  renderIcon={Reset}
                  disabled={!filtersActive}
                  onClick={handleResetFilters}
                >
                  Reset filters
                </Button>
              )}
              <Button kind="tertiary" size="sm" renderIcon={Renew} disabled={loading} onClick={handleRefresh}>
                {loading ? 'Refreshing…' : 'Refresh'}
              </Button>
            </div>
          </div>
        )}
        {loading ? (
          <TableSkeleton columns={8} />
        ) : (filteredClaimVisits ?? []).length === 0 ? (
          <>
            {(claimVisits ?? []).length === 0 ? (
              <EmptyState message="No claims for this date" hint={DATE_HINT} />
            ) : (
              <EmptyState message="No claims match these filters" hint="Use Reset filters to see every claim." />
            )}
          </>
        ) : (
          <Paginated items={filteredClaimVisits} itemsPerPageText="Claims per page:">
            {(pageRows, offset) => (
              <div className={styles.tableCard}>
                <Table aria-label="SHA claims" size="sm" useZebraStyles>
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
                      <TableRow key={cv.id}>
                        <TableCell className={styles.numCol}>{offset + index + 1}</TableCell>
                        <TableCell className={styles.nowrap}>{formatDate(parseDate(cv.visitStart))}</TableCell>
                        <TableCell className={styles.nowrap}>{cv.patientId}</TableCell>
                        <TableCell>{humanize(cv.serviceType)}</TableCell>
                        <TableCell className={styles.amountCol}>{formatKes(cv.totalClaimAmount)}</TableCell>
                        <TableCell>
                          {cv.providerStatus ? (
                            <Tag size="sm" type={getTagTypeByStatus(cv.providerStatus)}>
                              {humanize(cv.providerStatus)}
                            </Tag>
                          ) : (
                            <span className={styles.none}>—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {cv.payerStatus ? (
                            <Tag size="sm" type={payerTagType(cv.payerStatus)}>
                              {humanize(cv.payerStatus)}
                            </Tag>
                          ) : (
                            <span className={styles.none}>—</span>
                          )}
                        </TableCell>
                        <TableCell className={styles.rowAction}>
                          <Button
                            kind="ghost"
                            size="sm"
                            renderIcon={ArrowRight}
                            onClick={() => handleSelectedClaimsVisit(cv)}
                          >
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
        )}
      </div>
    </>
  );
};

export default ClaimVisits;
