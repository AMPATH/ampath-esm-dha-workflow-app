import React, { useCallback, useMemo, useState } from 'react';
import {
  Button,
  DataTable,
  InlineLoading,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { Renew } from '@carbon/react/icons';
import { showSnackbar, usePagination } from '@openmrs/esm-framework';
import {
  extractHieErrorMessage,
  isAwaitingDoctorApproval,
  isPreauthNeedsClarification,
  removePreauthDoctor,
  resendPreauthDoctorConsent,
  type PreauthPreviewRow,
} from '../../../../../claims/claims.resource';
import { enrichElectiveHolds, fetchElectiveHolds } from '../../../v3/preauth/elective/elective-preauth.resource';
import { statusMeta } from '../claim-status';
import TableSkeleton from '../../shared/table-skeleton.component';
import EmptyState from '../../shared/empty-state.component';
import styles from '../facility-bills.component.scss';

interface PreauthPreviewTableProps {
  rows: PreauthPreviewRow[];
  locationUuid: string;
  loading?: boolean;
  onRefresh: () => void;
}

export function normalizePreauthNotes(value: unknown): string {
  const messages = String(value ?? '')
    .split(/\r?\n/)
    .map((message) => message.trim())
    .filter(Boolean);

  return [...new Set(messages)].join('\n');
}

async function resolvePractitionerForResend(
  row: PreauthPreviewRow,
  locationUuid: string,
): Promise<{ registration: string; name: string }> {
  const fromRow = String(row.practitionerRegistrationNumber ?? '').trim();
  if (fromRow) {
    return { registration: fromRow, name: row.doctorName || '' };
  }

  try {
    const holds = await fetchElectiveHolds({ locationUuid });
    const enriched = await enrichElectiveHolds(holds);
    const token = String(row.consentToken ?? '').trim();
    const code = String(row.interventionCode ?? '')
      .trim()
      .toUpperCase();
    const hold = enriched.find(
      (h) =>
        String(h.consentToken ?? '').trim() === token &&
        String(h.interventionCode ?? '')
          .trim()
          .toUpperCase() === code,
    );
    const registration = String(hold?.providerNationalId ?? '').trim();
    if (registration) {
      return { registration, name: hold?.providerDisplay || '' };
    }
  } catch {
    // fall through
  }

  return { registration: '', name: '' };
}

const PreauthPreviewTable: React.FC<PreauthPreviewTableProps> = ({ rows, locationUuid, loading, onRefresh }) => {
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [currentPageSize, setPageSize] = useState(10);
  const pageSizes = [10, 20, 30];

  const tableRows = useMemo(
    () =>
      rows.map((r) => ({
        id: r.id,
        patient: r.memberName || '—',
        memberId: r.memberIdentifier || '—',
        intervention: r.interventionCode
          ? `${r.interventionCode}${r.interventionName ? ` · ${r.interventionName}` : ''}`
          : '—',
        preauthType: r.preauthType || '—',
        status: r.status || '—',
        doctor: r.doctorName || '—',
        consentToken: r.consentToken || '—',
        token: r.preauthToken || '—',
        serviceStart: r.serviceStart ? r.serviceStart.replace('T', ' ').slice(0, 19) : '—',
        notes: normalizePreauthNotes(r.notes),
        raw: r,
      })),
    [rows],
  );

  const { goTo, results: paginatedRows, currentPage } = usePagination(tableRows, currentPageSize);

  const headers = [
    { key: 'patient', header: 'Patient' },
    { key: 'memberId', header: 'Member ID' },
    { key: 'intervention', header: 'Intervention' },
    { key: 'preauthType', header: 'Type' },
    { key: 'status', header: 'Status' },
    { key: 'notes', header: 'Notes' },
    { key: 'doctor', header: 'Doctor' },
    { key: 'consentToken', header: 'Consent token' },
    { key: 'token', header: 'Preauth token' },
    { key: 'serviceStart', header: 'Service start' },
    { key: 'action', header: 'Action' },
  ];

  const handleResend = useCallback(
    async (row: PreauthPreviewRow) => {
      if (!row.interventionCode || !row.consentToken) {
        showSnackbar({
          kind: 'error',
          title: 'Missing intervention',
          subtitle: 'Cannot resend doctor consent without a consent token and intervention code.',
        });
        return;
      }
      setResendingId(row.id);
      try {
        const doctor = await resolvePractitionerForResend(row, locationUuid);
        if (!doctor.registration) {
          showSnackbar({
            kind: 'error',
            title: 'Missing doctor registration',
            subtitle:
              'No doctor on this preauth after removal. Resend from Elective requests, or re-raise with a doctor.',
          });
          return;
        }
        await resendPreauthDoctorConsent({
          practitionerRegistrationNumber: doctor.registration,
          consentToken: row.consentToken,
          interventionCode: row.interventionCode,
          locationUuid,
        });
        showSnackbar({
          kind: 'success',
          title: 'Doctor consent resent',
          subtitle: 'The doctor should receive another SMS approval request.',
        });
        onRefresh();
      } catch (e) {
        showSnackbar({
          kind: 'error',
          title: 'Resend failed',
          subtitle: extractHieErrorMessage(e, 'Could not resend doctor consent'),
        });
      } finally {
        setResendingId(null);
      }
    },
    [locationUuid, onRefresh],
  );

  const handleRemoveDoctor = useCallback(
    async (row: PreauthPreviewRow) => {
      const registration = String(row.practitionerRegistrationNumber ?? '').trim();
      if (!registration) {
        showSnackbar({
          kind: 'error',
          title: 'Missing doctor registration',
          subtitle: 'No practitioner registration number on this preauth doctor profile.',
        });
        return;
      }
      if (!row.interventionCode) {
        showSnackbar({
          kind: 'error',
          title: 'Missing intervention',
          subtitle: 'Cannot remove doctor without an intervention code.',
        });
        return;
      }
      setRemovingId(row.id);
      try {
        await removePreauthDoctor({
          practitionerRegistrationNumber: registration,
          consentToken: row.consentToken,
          interventionCode: row.interventionCode,
          locationUuid,
        });
        showSnackbar({
          kind: 'success',
          title: 'Doctor removed',
          subtitle: 'Use Resend doctor consent to send the SMS again to this doctor.',
        });
        onRefresh();
      } catch (e) {
        showSnackbar({
          kind: 'error',
          title: 'Remove doctor failed',
          subtitle: extractHieErrorMessage(e, 'Could not remove preauth doctor'),
        });
      } finally {
        setRemovingId(null);
      }
    },
    [locationUuid, onRefresh],
  );

  if (loading) {
    return <TableSkeleton columns={7} />;
  }

  if (!rows.length) {
    return <EmptyState message="No preauthorisations in this status" hint="Pick another status or date." />;
  }

  return (
    <>
      <div className={styles.listHeader}>
        <span className={styles.listCount}>
          {tableRows.length} {tableRows.length === 1 ? 'preauthorisation' : 'preauthorisations'}
        </span>
        <Button kind="tertiary" size="sm" renderIcon={Renew} onClick={onRefresh}>
          Refresh
        </Button>
      </div>
      <DataTable rows={paginatedRows} headers={headers}>
        {({ rows: dtRows, headers: dtHeaders, getTableProps, getHeaderProps, getRowProps, getCellProps }) => (
          <Table size="sm" useZebraStyles aria-label="preauthorisations" {...getTableProps()}>
            <TableHead>
              <TableRow>
                {dtHeaders.map((header) => (
                  <TableHeader key={header.key} {...getHeaderProps({ header })}>
                    {header.header}
                  </TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {dtRows.map((row) => {
                const source = tableRows.find((r) => r.id === row.id)?.raw;
                return (
                  <TableRow key={row.id} {...getRowProps({ row })}>
                    {row.cells.map((cell) => {
                      if (cell.info.header === 'status') {
                        const statusValue = String(cell.value);
                        const meta = statusMeta(statusValue);
                        return (
                          <TableCell key={cell.id} {...getCellProps({ cell })}>
                            <Tag
                              size="sm"
                              type={
                                isAwaitingDoctorApproval(source)
                                  ? 'magenta'
                                  : isPreauthNeedsClarification(statusValue)
                                    ? 'magenta'
                                    : String(cell.value).includes('FINAL')
                                      ? 'green'
                                      : meta.tag
                              }
                              title={statusValue}
                            >
                              {isPreauthNeedsClarification(statusValue) ? 'Needs clarification' : statusValue}
                            </Tag>
                          </TableCell>
                        );
                      }
                      if (cell.info.header === 'notes') {
                        const note = normalizePreauthNotes(cell.value);
                        return (
                          <TableCell key={cell.id} {...getCellProps({ cell })}>
                            {note ? (
                              <span
                                style={{
                                  display: 'block',
                                  maxWidth: '22rem',
                                  whiteSpace: 'pre-wrap',
                                  wordBreak: 'break-word',
                                  fontSize: '0.75rem',
                                  lineHeight: 1.3,
                                }}
                                title={note}
                              >
                                {note}
                              </span>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                        );
                      }
                      if (cell.info.header === 'preauthType') {
                        return (
                          <TableCell key={cell.id} {...getCellProps({ cell })}>
                            <Tag size="sm" type="purple">
                              {String(cell.value)}
                            </Tag>
                          </TableCell>
                        );
                      }
                      if (cell.info.header === 'action') {
                        const awaiting = Boolean(source && isAwaitingDoctorApproval(source));
                        const hasDoctor = Boolean(source?.practitionerRegistrationNumber?.trim());
                        const busy = source && (resendingId === source.id || removingId === source.id);
                        return (
                          <TableCell key={cell.id} {...getCellProps({ cell })}>
                            {awaiting ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                                <Button
                                  kind="tertiary"
                                  size="sm"
                                  disabled={Boolean(busy)}
                                  onClick={() => handleResend(source)}
                                >
                                  {resendingId === source.id ? (
                                    <InlineLoading description="Resending…" />
                                  ) : (
                                    'Resend doctor consent'
                                  )}
                                </Button>
                                {hasDoctor ? (
                                  <Button
                                    kind="danger--tertiary"
                                    size="sm"
                                    disabled={Boolean(busy)}
                                    onClick={() => handleRemoveDoctor(source)}
                                  >
                                    {removingId === source.id ? (
                                      <InlineLoading description="Removing…" />
                                    ) : (
                                      'Remove doctor'
                                    )}
                                  </Button>
                                ) : null}
                              </div>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                        );
                      }
                      return (
                        <TableCell key={cell.id} {...getCellProps({ cell })}>
                          {cell.value}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </DataTable>
      <Pagination
        backwardText="Previous page"
        forwardText="Next page"
        page={currentPage}
        pageSize={currentPageSize}
        pageSizes={pageSizes}
        totalItems={tableRows.length}
        onChange={({ page, pageSize }) => {
          if (pageSize !== currentPageSize) setPageSize(pageSize);
          if (page !== currentPage) goTo(page);
        }}
      />
    </>
  );
};

export default PreauthPreviewTable;
