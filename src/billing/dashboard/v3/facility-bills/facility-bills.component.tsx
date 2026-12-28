import React, { useEffect, useMemo } from 'react';
import { useState } from 'react';
import { type FacilityBillsDto, ClaimProviderStatus } from '../types';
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
import { formatDate, parseDate, showSnackbar } from '@openmrs/esm-framework';
import { fetchFacilityBills } from '../../../billing-claims.resource';
import styles from './facility-bills.component.scss';
import EmptyState, { DATE_HINT } from '../shared/empty-state.component';
import { type PatientBill } from '../../v2/types';
import { type TagColor } from 'src/types/types';
import TableSkeleton from '../../v2/shared/table-skeleton.component';
import { ArrowRight, Renew, Reset } from '@carbon/react/icons';
import { humanize, payerTagType } from '../../v2/shared/table-format';
import {
  PATIENT_BILL_WORKSPACE,
  type PatientBillWorkspaceProps,
} from './patient-bill-workspace/patient-bill.workspace';
import Paginated from '../../../../shared/ui/paginated/paginated.component';
import { launchMaximizedWorkspace } from '../../../../shared/utils/workspace-window';

/** The "ALL" choice at the top of each filter: one shared object so the box can show it as selected. */
const ALL_OPTION = { text: 'ALL', id: 'ALL' };
/** The option a filter box shows for a filter value; nothing (an empty box) once the filters are reset. */
const optionFor = (options: { text: string; id: string }[], id: string) =>
  id === ALL_OPTION.id ? ALL_OPTION : (options.find((o) => o.id === id) ?? null);

interface facilityBillsProps {
  billingDate: string;
  locationUuid: string;
  onDateChange?: (value: string) => void;
}
const FacilityBillsV3: React.FC<facilityBillsProps> = ({ billingDate, locationUuid, onDateChange }) => {
  const [facilityBills, setFacilityBills] = useState<PatientBill[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [searchString, setSearchString] = useState<string>();
  const [loading, setLoading] = useState<boolean>(false);
  const statusOptions = Object.values(ClaimProviderStatus).map((s) => {
    return {
      text: s,
      id: s,
    };
  });
  const filtedFacilityBills = useMemo(
    () => filterFacilityBills(facilityBills),
    [facilityBills, selectedStatus, searchString],
  );
  useEffect(() => {
    if (locationUuid && billingDate) {
      getFacilityBills();
    }
  }, [billingDate, locationUuid]);
  async function getFacilityBills() {
    setLoading(true);
    const facilityBillsPayload = generateFacilityBillsPayload();
    try {
      const data = await fetchFacilityBills(facilityBillsPayload);
      if (data) {
        setFacilityBills(data);
      } else {
        setFacilityBills([]);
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
  function generateFacilityBillsPayload(): FacilityBillsDto {
    return {
      locationUuid: locationUuid ?? '',
      billingDate: billingDate,
    };
  }

  // The patient's visits, bill and claim open in a side drawer, so the list stays underneath
  function openPatientBill(bill: PatientBill) {
    void launchMaximizedWorkspace<PatientBillWorkspaceProps>(PATIENT_BILL_WORKSPACE, {
      patientUuid: bill.patient_uuid,
      locationUuid,
      billingDate,
      patientName: bill.patient_name,
      visitUuid: bill.visit_uuid,
      visitStartDate: bill.visit_start_date,
    });
  }
  function formatStatusColumn(status: string | null | undefined) {
    if (status == null || status === '') {
      return '—';
    }
    const statusArr = String(status)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (statusArr.length > 0) {
      const hasPostedBill = statusArr.some((s) => {
        return s === 'POSTED';
      });
      if (hasPostedBill) {
        return 'PARTIALLY PAID';
      }
      const hasPendingBill = statusArr.some((s) => s === 'PENDING');
      if (hasPendingBill) {
        return 'PENDING';
      }

      return 'PAID';
    }
    return String(status);
  }

  // Same short form as the SHA claims table: "Today, 07:23 AM"
  const visitDate = (date?: string | null) => (date ? formatDate(parseDate(date)) : '—');

  function statusChangeHandler(selectedStatus: { selectedItem: { id: string; text: string } }) {
    let status = '';
    if (selectedStatus && selectedStatus.selectedItem) {
      status = selectedStatus.selectedItem.id;
    }

    setSelectedStatus(status);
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

  const handlBillsSearch = (searchTerm: string) => {
    setSearchString(searchTerm);
  };

  function filterFacilityBills(facilityBills: PatientBill[]) {
    return facilityBills
      .filter((b) => {
        if (!selectedStatus || selectedStatus === 'ALL') {
          return true;
        }
        return b.claim_status === selectedStatus;
      })
      .filter((b) => {
        if (!searchString) {
          return true;
        }
        const searchVal = searchString ? searchString.toLowerCase() : '';
        return (
          b?.patient_name.trim().toLowerCase().includes(searchVal) || b.cr_id?.trim().toLowerCase().includes(searchVal)
        );
      });
  }
  // Filters only once there's something to filter; Refresh stays either way
  const hasData = (facilityBills ?? []).length > 0;
  // First load (or a new date): only the skeleton. The toolbar returns once there is data,
  // or with just Refresh when the date has nothing.
  const firstLoad = loading && !hasData;
  const filtersActive = Boolean(searchString) || (Boolean(selectedStatus) && selectedStatus !== 'ALL');
  function handleResetFilters() {
    setSearchString('');
    setSelectedStatus('');
  }
  function handleRefresh() {
    getFacilityBills();
  }

  return (
    <>
      {!firstLoad && (
        <div className={styles.filterRow}>
          {hasData && (
            <>
              <div className={styles.filter}>
                <ComboBox
                  size="sm"
                  onChange={statusChangeHandler}
                  id="queue-status-combobox"
                  items={[ALL_OPTION, ...statusOptions]}
                  itemToString={(item) => (item ? item.text : '')}
                  titleText="Claim Status"
                  selectedItem={optionFor(statusOptions, selectedStatus)}
                />
              </div>
              <div className={styles.filter}>
                <TextInput
                  size="sm"
                  id="queue-search"
                  labelText="Name/Identifier"
                  onChange={(e) => handlBillsSearch(e.target.value)}
                  placeholder="Enter patient name or identifier to filter"
                  value={searchString}
                />
              </div>
            </>
          )}
          <div className={styles.actionCol}>
            {hasData && (
              <Button kind="ghost" size="sm" renderIcon={Reset} disabled={!filtersActive} onClick={handleResetFilters}>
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
      ) : (facilityBills ?? []).length === 0 ? (
        <EmptyState message="No bills for this date" hint={DATE_HINT} />
      ) : (
        <>
          {filtedFacilityBills.length === 0 ? (
            <EmptyState message="No bills match these filters" hint="Use Reset filters to see every bill." />
          ) : (
            <Paginated items={filtedFacilityBills} itemsPerPageText="Bills per page:">
              {(pageRows, offset) => (
                <div className={styles.tableCard}>
                  <Table aria-label="Facility bills" size="sm" useZebraStyles>
                    <TableHead>
                      <TableRow>
                        <TableHeader className={styles.numCol}>#</TableHeader>
                        <TableHeader>Visit date</TableHeader>
                        <TableHeader>Patient</TableHeader>
                        <TableHeader>CR number</TableHeader>
                        <TableHeader>Service type</TableHeader>
                        <TableHeader>Provider status</TableHeader>
                        <TableHeader>Payer status</TableHeader>
                        <TableHeader>Cash status</TableHeader>
                        <TableHeader className={styles.rowAction}>
                          <span className={styles.srOnly}>Actions</span>
                        </TableHeader>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {pageRows.map((fb, index) => {
                        const cash = formatStatusColumn(fb.paid_status);
                        return (
                          <TableRow key={fb.patient_uuid}>
                            <TableCell className={styles.numCol}>{offset + index + 1}</TableCell>
                            <TableCell className={styles.nowrap}>{visitDate(fb.visit_start_date)}</TableCell>
                            <TableCell>
                              <button type="button" className={styles.patientLink} onClick={() => openPatientBill(fb)}>
                                {fb.patient_name}
                              </button>
                            </TableCell>
                            <TableCell className={styles.nowrap}>{fb.cr_id || '—'}</TableCell>
                            <TableCell>{humanize(fb.service_type)}</TableCell>
                            <TableCell>
                              {fb.claim_status ? (
                                <Tag size="sm" type={getTagTypeByStatus(fb.claim_status)}>
                                  {humanize(fb.claim_status)}
                                </Tag>
                              ) : (
                                <span className={styles.none}>—</span>
                              )}
                            </TableCell>
                            <TableCell className={styles.payerCell}>
                              {fb.payer_status ? (
                                <Tag
                                  size="sm"
                                  type={payerTagType(fb.payer_status)}
                                  className={styles.statusTag}
                                  title={humanize(fb.payer_status)}
                                >
                                  {humanize(fb.payer_status)}
                                </Tag>
                              ) : (
                                <span className={styles.none}>—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {cash === '—' ? (
                                <span className={styles.none}>—</span>
                              ) : (
                                <Tag size="sm" type={cash === 'PAID' ? 'green' : cash === 'PENDING' ? 'gray' : 'blue'}>
                                  {humanize(cash)}
                                </Tag>
                              )}
                            </TableCell>
                            <TableCell className={styles.rowAction}>
                              <Button
                                kind="ghost"
                                size="sm"
                                renderIcon={ArrowRight}
                                onClick={() => openPatientBill(fb)}
                              >
                                View
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Paginated>
          )}
        </>
      )}
    </>
  );
};

export default FacilityBillsV3;
