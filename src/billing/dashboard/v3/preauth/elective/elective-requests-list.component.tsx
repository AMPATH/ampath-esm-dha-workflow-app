import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  OverflowMenu,
  OverflowMenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { Renew } from '@carbon/react/icons';
import { launchWorkspace2, showSnackbar, useConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import {
  extractHieErrorMessage,
  isAwaitingDoctorApproval,
  isPreauthFinalised,
  isPreauthResubmittable,
  patchPreAuthRequest,
  resendPreauthDoctorConsent,
} from '../../../../../claims/claims.resource';
import type { ConfigObject } from '../../../../../config-schema';
import EmptyState from '../../../v2/shared/empty-state.component';
import TableToolbar from '../../../v2/shared/table-toolbar.component';
import {
  enrichElectiveHolds,
  fetchElectiveHolds,
  syncElectiveHoldStatusesFromPreview,
  type ElectiveHoldRow,
} from './elective-preauth.resource';
import styles from '../preauth-list.component.scss';
import TableSkeleton from '../../../v2/shared/table-skeleton.component';
import Paginated from '../../../../../shared/ui/paginated/paginated.component';

interface ElectiveRequestsListProps {
  locationUuid: string;
}

type HoldActions = {
  raise: boolean;
  resubmit: boolean;
  resend: boolean;
};

function normalizeStatus(status: string | null | undefined): string {
  return String(status ?? '')
    .trim()
    .toUpperCase();
}

/** Doctor approved (ACTIVE) or SHA finalised — no re-raise / resend. */
function isPreauthApproved(status: string): boolean {
  const s = normalizeStatus(status);
  return s === 'ACTIVE' || s === 'APPROVED' || isPreauthFinalised(s);
}

function statusTagType(status: string): 'green' | 'blue' | 'teal' | 'red' | 'purple' | 'gray' | 'magenta' {
  const s = normalizeStatus(status);
  if (isPreauthApproved(s)) return 'green';
  if (isAwaitingDoctorApproval(s)) return 'magenta';
  if (s === 'PENDING' || !s) return 'blue';
  if (isPreauthResubmittable(s)) return s.includes('CLARIFICATION') ? 'purple' : 'red';
  return 'teal';
}

/** Display / action status: HIE preview only when the hold has a consent token. */
function displayStatusForRow(row: ElectiveHoldRow, hieStatus?: string): string {
  // Request-only (not raised) — never show a synced HIE status.
  if (!row.consentToken?.trim()) {
    return 'PENDING';
  }
  return normalizeStatus(hieStatus || row.status) || 'PENDING';
}

function actionsForHold(row: ElectiveHoldRow, hieStatus?: string): HoldActions {
  // Not raised yet — no consent token.
  if (!row.consentToken?.trim()) {
    return { raise: true, resubmit: false, resend: false };
  }

  const effective = displayStatusForRow(row, hieStatus);
  if (isPreauthApproved(effective)) {
    return { raise: false, resubmit: false, resend: false };
  }

  // Anything not yet approved: re-raise (pick doctor again) + optional SMS resend.
  return {
    raise: false,
    resubmit: true,
    resend: true,
  };
}

const ElectiveRequestsList: React.FC<ElectiveRequestsListProps> = ({ locationUuid }) => {
  const config = useConfig<ConfigObject>();
  const [items, setItems] = useState<ElectiveHoldRow[]>([]);
  const [hieStatusById, setHieStatusById] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [resendingId, setResendingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!locationUuid) return;
    setLoading(true);
    try {
      const rows = await fetchElectiveHolds({ locationUuid });
      const enriched = await enrichElectiveHolds(rows, config.electivePreauth?.clientRegistryIdentifierTypeUuid);

      // Status check / patch ONLY for holds that already have a consent token (raised).
      const raised = enriched.filter((row) => Boolean(row.consentToken?.trim()));
      const statusMap = raised.length > 0 ? await syncElectiveHoldStatusesFromPreview(raised, locationUuid) : {};

      setHieStatusById(statusMap);
      setItems(
        enriched.map((row) => {
          if (!row.consentToken?.trim()) return row;
          return statusMap[row.id] ? { ...row, status: statusMap[row.id] } : row;
        }),
      );
    } catch (e) {
      showSnackbar({
        title: 'Elective requests',
        subtitle: e instanceof Error ? e.message : 'Failed to load elective holds',
        kind: 'error',
      });
      setItems([]);
      setHieStatusById({});
    } finally {
      setLoading(false);
    }
  }, [locationUuid, config.electivePreauth?.clientRegistryIdentifierTypeUuid]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = items.filter((row) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      row.patientName.toLowerCase().includes(q) ||
      row.patientUuid.toLowerCase().includes(q) ||
      row.interventionCode.toLowerCase().includes(q) ||
      (row.orderNo ?? '').toLowerCase().includes(q) ||
      row.providerDisplay.toLowerCase().includes(q) ||
      row.crNo.toLowerCase().includes(q)
    );
  });

  const handleResendDoctorConsent = async (row: ElectiveHoldRow) => {
    const consentToken = String(row.consentToken ?? '').trim();
    const interventionCode = String(row.interventionCode ?? '').trim();
    const practitionerRegistrationNumber = String(row.providerNationalId ?? '').trim();
    const loc = String(row.locationUuid || locationUuid || '').trim();

    if (!consentToken || !interventionCode || !loc) {
      showSnackbar({
        kind: 'error',
        title: 'Cannot resend',
        subtitle: 'Missing consent token, intervention, or location on this elective hold.',
      });
      return;
    }
    if (!practitionerRegistrationNumber) {
      showSnackbar({
        kind: 'error',
        title: 'Missing doctor registration',
        subtitle: 'No provider national ID on this elective request. Re-raise with a doctor selected.',
      });
      return;
    }

    setResendingId(row.id);
    try {
      await resendPreauthDoctorConsent({
        practitionerRegistrationNumber,
        consentToken,
        interventionCode,
        locationUuid: loc,
      });
      showSnackbar({
        kind: 'success',
        title: 'Doctor consent resent',
        subtitle: 'The doctor should receive another SMS approval request.',
      });
      void load();
    } catch (e) {
      showSnackbar({
        kind: 'error',
        title: 'Resend failed',
        subtitle: extractHieErrorMessage(e, 'Could not resend doctor consent'),
      });
    } finally {
      setResendingId(null);
    }
  };

  const openRaiseWorkspace = (row: ElectiveHoldRow, mode: 'raise' | 'resubmit') => {
    // Open immediately — do not wait on SHA coverage (workspace enriches specialty in background).
    const requiredDocs = (row.requiredPreauthDocumentTypes || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const applicableDocs = (row.applicableDocumentTypes || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const intervention = {
      code: row.interventionCode,
      name: row.interventionCode,
      requiresSurgicalPreauth: false,
      requiresRenalPreauth: false,
      requiresOncologyPreauth: false,
      requiresRadiologyPreauth: false,
      requiresOpticalPreauth: false,
      requiredPreauthDocumentTypes: requiredDocs,
      applicableDocumentTypes: applicableDocs,
    };

    setBusyId(row.id);
    try {
      launchWorkspace2('preauth-form-workspace', {
        consentToken: row.consentToken || '',
        patientUuid: row.patientUuid,
        locationUuid: row.locationUuid || locationUuid,
        isElective: true,
        encounterUuid: row.encounterUuid || undefined,
        initialExpectedServiceStartDate: row.expectedServiceStartDate || undefined,
        initialDoctorNationalId: row.providerNationalId || undefined,
        initialProviderDisplay: row.providerDisplay || undefined,
        billItem: {
          intervention_code: row.interventionCode,
          patient_uuid: row.patientUuid,
          patient_name: row.patientName,
          cr_no: row.crNo,
          service_type: row.serviceType,
          order_no: row.orderNo,
          sub_benefit_code: row.subBenefitCode,
          billable_service: intervention.name,
        },
        intervention,
        onSuccess: async (result: { consentToken?: string; status: string }) => {
          try {
            await patchPreAuthRequest(row.id, {
              ...(result.consentToken?.trim() ? { consentToken: result.consentToken.trim() } : {}),
              status: result.status || 'PENDING_DOCTOR_APPROVAL',
            });
            showSnackbar({
              title: mode === 'resubmit' ? 'Elective preauth resubmitted' : 'Elective preauth raised',
              subtitle: result.consentToken?.trim()
                ? `Hold #${row.id} updated with consent token`
                : `Hold #${row.id} updated`,
              kind: 'success',
            });
            void load();
          } catch (e) {
            showSnackbar({
              title: 'Hold update failed',
              subtitle: e instanceof Error ? e.message : 'Preauth may have been submitted; refresh Status tab',
              kind: 'warning',
            });
          } finally {
            setBusyId(null);
          }
        },
      });
    } catch (e) {
      showSnackbar({
        title: mode === 'resubmit' ? 'Could not open Resubmit' : 'Could not open Raise',
        subtitle: e instanceof Error ? e.message : String(e),
        kind: 'error',
      });
    } finally {
      setTimeout(() => setBusyId(null), 500);
    }
  };

  if (loading && items.length === 0) {
    return <TableSkeleton columns={7} />;
  }

  return (
    <div className={styles.preauthList}>
      <TableToolbar
        id="elective-requests"
        hideSearch={items.length === 0}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search patient, provider, intervention…"
        actions={
          <Button kind="tertiary" size="sm" renderIcon={Renew} disabled={loading} onClick={() => void load()}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </Button>
        }
      />
      {filtered.length === 0 ? (
        <EmptyState
          message={search ? 'No requests match your search' : 'No elective preauth requests'}
          hint={
            search ? 'Clear the search to see every request.' : 'Requests captured from the patient chart appear here.'
          }
        />
      ) : (
        <Paginated items={filtered} itemsPerPageText="Requests per page:">
          {(pageRows) => (
            <Table size="sm" useZebraStyles>
              <TableHead>
                <TableRow>
                  <TableHeader>Patient</TableHeader>
                  <TableHeader>Provider</TableHeader>
                  <TableHeader>Intervention</TableHeader>
                  <TableHeader>Expected service</TableHeader>
                  <TableHeader>Encounter</TableHeader>
                  <TableHeader>Status</TableHeader>
                  <TableHeader />
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((row) => {
                  const hieStatus = hieStatusById[row.id];
                  const displayStatus = displayStatusForRow(row, hieStatus);
                  const actions = actionsForHold(row, hieStatus);
                  const hasActions = actions.raise || actions.resubmit || actions.resend;

                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div>{row.patientName || '—'}</div>
                        {row.crNo ? <div className={styles.muted}>CR {row.crNo}</div> : null}
                      </TableCell>
                      <TableCell>
                        <div>{row.providerDisplay || '—'}</div>
                        {row.providerNationalId ? (
                          <div className={styles.muted}>ID {row.providerNationalId}</div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div>{row.interventionCode}</div>
                        {row.clinicalIndications ? <div className={styles.notes}>{row.clinicalIndications}</div> : null}
                      </TableCell>
                      <TableCell>
                        {row.expectedServiceStartDate ? dayjs(row.expectedServiceStartDate).format('DD MMM YYYY') : '—'}
                      </TableCell>
                      <TableCell>
                        {row.encounterDatetime ? dayjs(row.encounterDatetime).format('DD MMM YYYY HH:mm') : '—'}
                      </TableCell>
                      <TableCell>
                        <Tag type={statusTagType(displayStatus)}>{displayStatus}</Tag>
                      </TableCell>
                      <TableCell>
                        {!hasActions ? (
                          <span className={styles.muted}>—</span>
                        ) : (
                          <OverflowMenu
                            ariaLabel={`Actions for ${row.interventionCode}`}
                            flipped
                            size="sm"
                            disabled={busyId === row.id || resendingId === row.id}
                          >
                            {actions.raise ? (
                              <OverflowMenuItem
                                itemText="Raise preauth"
                                onClick={() => void openRaiseWorkspace(row, 'raise')}
                              />
                            ) : null}
                            {actions.resubmit ? (
                              <OverflowMenuItem
                                itemText="Re-raise preauth"
                                onClick={() => void openRaiseWorkspace(row, 'resubmit')}
                              />
                            ) : null}
                            {actions.resend ? (
                              <OverflowMenuItem
                                itemText={
                                  resendingId === row.id ? 'Resending…' : 'Resend doctor consent'
                                }
                                disabled={resendingId === row.id}
                                onClick={() => void handleResendDoctorConsent(row)}
                              />
                            ) : null}
                          </OverflowMenu>
                        )}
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
  );
};

export default ElectiveRequestsList;
