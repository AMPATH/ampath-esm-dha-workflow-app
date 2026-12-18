import React, { useMemo, useState } from 'react';
import { Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tag } from '@carbon/react';
import { ChevronDown, ChevronUp, WarningAltFilled, InformationFilled } from '@carbon/react/icons';
import { formatDate, parseDate } from '@openmrs/esm-framework';
import { type PayerClaimNote, type PayerPreviewResult } from '../../../../types';
import SectionHeading from '../../shared/section-heading.component';
import styles from './payer-preview-content.scss';

type TagType = 'red' | 'blue' | 'purple' | 'cyan' | 'gray' | 'green' | 'teal';

const STATE_TAG: Record<string, TagType> = {
  SENT_BACK: 'red',
  REJECTED: 'red',
  AUTOMATIC_CHECKS_DONE: 'blue',
  SUBMITTED_PAYER: 'purple',
  SUBMITTED_PROVIDER: 'cyan',
  DRAFT_PROVIDER: 'gray',
  DRAFT_PROVIDER_RESUBMITTED: 'gray',
  PROVIDER_RESUBMISSION_FINALISED: 'teal',
  APPROVED: 'green',
  PAID: 'green',
};

/** SENT_BACK → "Sent back" */
const readableState = (state?: string) => {
  const text = (state ?? '').replace(/_/g, ' ').toLowerCase().trim();
  return text ? text[0].toUpperCase() + text.slice(1) : '—';
};

const money = (value?: string | number) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `KES ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : (value ?? '—');
};

const dateOnly = (value?: string) => (value ? formatDate(parseDate(value)) : '—');
const dateTime = (value?: string) => (value ? formatDate(parseDate(value), { time: true }) : '—');

const DEADLINE = /Resubmission deadline:\s*([0-9T:\-.]+)/gi;

/** One note is a chain of " ; "-separated remarks; each send-back repeats the earlier ones. */
const remarksOf = (note: string) =>
  note
    .split(/\s+;\s*/)
    .map((part) => part.replace(/^Adjudication Summary:\s*/i, '').trim())
    .filter((part) => part && !/^Resubmission deadline:/i.test(part));

/**
 * What the payer is asking for, without the repetition: every distinct remark across the notes,
 * and the latest resubmission deadline.
 */
const summariseNotes = (notes: PayerClaimNote[]) => {
  const remarks: string[] = [];
  let deadline: string | null = null;
  for (const note of notes) {
    for (const remark of remarksOf(note.note ?? '')) {
      if (!remarks.includes(remark)) {
        remarks.push(remark);
      }
    }
    for (const match of (note.note ?? '').matchAll(DEADLINE)) {
      if (!deadline || match[1] > deadline) {
        deadline = match[1];
      }
    }
  }
  return { remarks, deadline };
};

const Box: React.FC<{ children: React.ReactNode; flush?: boolean }> = ({ children, flush }) => (
  <div className={`${styles.box} ${flush ? styles.flush : ''}`}>{children}</div>
);

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className={styles.empty}>{children}</p>;

/** The payer's view of a claim. Shown in the payer preview popup (and the registered drawer). */
export const PayerPreviewContent: React.FC<{ payerPreviewResult: PayerPreviewResult }> = ({ payerPreviewResult }) => {
  const [showNoteHistory, setShowNoteHistory] = useState(false);
  const claim = payerPreviewResult;

  const notes = useMemo(() => [...(claim.claimNotes ?? [])].sort((a, b) => b.id - a.id), [claim.claimNotes]);
  const needsAction = ['SENT_BACK', 'REJECTED'].includes(claim.workflowState);
  // When SHA wants changes, list only what came with a send-back/rejection; earlier
  // notes such as "Loaded to payer" are history, not something to fix.
  const { remarks, deadline } = useMemo(
    () => summariseNotes(needsAction ? notes.filter((note) => note.workflowState === claim.workflowState) : notes),
    [notes, needsAction, claim.workflowState],
  );
  const transitions = useMemo(
    () =>
      [...(claim.claimTransitions ?? [])].sort(
        (a, b) => new Date(b.transitionDate).getTime() - new Date(a.transitionDate).getTime(),
      ),
    [claim.claimTransitions],
  );
  const lines = claim.claimLines ?? [];
  const linesTotal = lines.reduce((sum, line) => sum + (Number(line.claimLineTotal) || 0), 0);
  const interventions = claim.authorization?.interventions ?? [];
  const diagnoses = claim.diagnoses ?? [];
  const doctors = claim.claimDoctors ?? [];

  const copay = Number(claim.totalCopayValue) || 0;

  return (
    <div className={styles.content}>
      {/* Who and where the claim stands */}
      <header className={styles.header}>
        <div>
          <p className={styles.memberName}>{claim.memberName}</p>
          <p className={styles.memberMeta}>
            Member No. {claim.memberNumber} · {claim.schemeName}
          </p>
        </div>
        <Tag type={STATE_TAG[claim.workflowState] ?? 'gray'} size="md">
          {readableState(claim.workflowState)}
        </Tag>
      </header>

      {claim.workflowDisplayName || remarks.length ? (
        <div className={`${styles.callout} ${needsAction ? styles.calloutWarning : styles.calloutInfo}`} role="status">
          {needsAction ? (
            <WarningAltFilled size={20} className={styles.calloutIcon} aria-hidden />
          ) : (
            <InformationFilled size={20} className={styles.calloutIcon} aria-hidden />
          )}
          <div className={styles.calloutBody}>
            <p className={styles.calloutTitle}>{claim.workflowDisplayName || readableState(claim.workflowState)}</p>
            {deadline && needsAction ? (
              <p className={styles.calloutDeadline}>
                Resubmit by <strong>{dateTime(deadline)}</strong>
              </p>
            ) : null}
            {remarks.length ? (
              <ul className={styles.calloutList}>
                {remarks.map((remark) => (
                  <li key={remark}>{remark}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}

      <dl className={styles.summary}>
        <div>
          <dt>Provider</dt>
          <dd>{claim.providerName || '—'}</dd>
        </div>
        <div>
          <dt>Claim type</dt>
          <dd>{readableState(claim.claimType)}</dd>
        </div>
        <div>
          <dt>Bill period</dt>
          <dd>
            {dateOnly(claim.billFrom)} – {dateOnly(claim.billTo)}
          </dd>
        </div>
        <div>
          <dt>Tracking No.</dt>
          <dd>{claim.trackingNumber || '—'}</dd>
        </div>
        <div>
          <dt>Provider claim No.</dt>
          <dd>{claim.providerClaimNo || '—'}</dd>
        </div>
        <div>
          <dt>Proposed value</dt>
          <dd className={styles.amount}>
            {money(claim.proposedValueLessCopays)}
            {copay > 0 ? <span className={styles.muted}> (co-pay {money(copay)})</span> : null}
          </dd>
        </div>
      </dl>

      {/* What is being claimed */}
      <section className={styles.section}>
        <SectionHeading title="Claim lines" count={lines.length} />
        <Box flush>
          {lines.length ? (
            <Table size="sm" useZebraStyles={false}>
              <TableHead>
                <TableRow>
                  <TableHeader>Item</TableHeader>
                  <TableHeader>Intervention</TableHeader>
                  <TableHeader className={styles.num}>Qty</TableHeader>
                  <TableHeader className={styles.num}>Unit price</TableHeader>
                  <TableHeader className={styles.num}>Total</TableHeader>
                  <TableHeader>State</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {lines.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell>{line.name}</TableCell>
                    <TableCell className={styles.muted}>{line.interventionCode || '—'}</TableCell>
                    <TableCell className={styles.num}>{line.quantity}</TableCell>
                    <TableCell className={styles.num}>{money(line.unitPrice)}</TableCell>
                    <TableCell className={styles.num}>{money(line.claimLineTotal)}</TableCell>
                    <TableCell>
                      <Tag size="sm" type={STATE_TAG[line.workflowState] ?? 'gray'}>
                        {readableState(line.workflowState)}
                      </Tag>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className={styles.totalRow}>
                  <TableCell colSpan={4}>Total</TableCell>
                  <TableCell className={styles.num}>{money(linesTotal)}</TableCell>
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          ) : (
            <Empty>No claim lines</Empty>
          )}
        </Box>
      </section>

      <div className={styles.twoColumns}>
        <section className={styles.section}>
          <SectionHeading title="Interventions" count={interventions.length} />
          <Box flush>
            {interventions.length ? (
              <Table size="sm">
                <TableHead>
                  <TableRow>
                    <TableHeader>Code</TableHeader>
                    <TableHeader>Name</TableHeader>
                    <TableHeader>Payment</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {interventions.map((intervention) => (
                    <TableRow key={intervention.id}>
                      <TableCell className={styles.nowrap}>{intervention.code}</TableCell>
                      <TableCell>{intervention.name}</TableCell>
                      <TableCell>{readableState(intervention.paymentMechanism)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <Empty>No interventions</Empty>
            )}
          </Box>
        </section>

        <section className={styles.section}>
          <SectionHeading title="Diagnosis" count={diagnoses.length} />
          <Box flush>
            {diagnoses.length ? (
              <Table size="sm">
                <TableHead>
                  <TableRow>
                    <TableHeader>Diagnosis</TableHeader>
                    <TableHeader>Code</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {diagnoses.map((diagnosis) => (
                    <TableRow key={diagnosis.guid}>
                      <TableCell>{diagnosis.name}</TableCell>
                      <TableCell className={styles.nowrap}>
                        {diagnosis.siteCode} <span className={styles.muted}>{diagnosis.siteCodeType}</span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <Empty>No diagnosis</Empty>
            )}
          </Box>
        </section>
      </div>

      <section className={styles.section}>
        <SectionHeading title="Doctors" count={doctors.length} />
        <Box flush>
          {doctors.length ? (
            <Table size="sm">
              <TableHead>
                <TableRow>
                  <TableHeader>Name</TableHeader>
                  <TableHeader>Registry ID</TableHeader>
                  <TableHeader>Registration No.</TableHeader>
                  <TableHeader>Licence No.</TableHeader>
                  <TableHeader>Licence valid to</TableHeader>
                  <TableHeader>Body</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {doctors.map((doctor) => (
                  <TableRow key={`${doctor.name}-${doctor.doctorProfile?.practitionerRegistryId}`}>
                    <TableCell>{doctor.name}</TableCell>
                    <TableCell>{doctor.doctorProfile?.practitionerRegistryId || '—'}</TableCell>
                    <TableCell>{doctor.doctorProfile?.practitionerRegistrationNumber || '—'}</TableCell>
                    <TableCell>{doctor.doctorProfile?.practitionerLicenceNumber || '—'}</TableCell>
                    <TableCell>{dateOnly(doctor.doctorProfile?.practitionerLicenceValidity)}</TableCell>
                    <TableCell>{doctor.doctorProfile?.practitionerLicenseBody || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Empty>No doctors</Empty>
          )}
        </Box>
      </section>

      {/* How the claim got here */}
      <div className={styles.twoColumns}>
        <section className={styles.section}>
          <SectionHeading
            title="Notes from SHA"
            count={notes.length}
            actions={
              notes.length ? (
                <Button
                  kind="ghost"
                  size="sm"
                  renderIcon={showNoteHistory ? ChevronUp : ChevronDown}
                  onClick={() => setShowNoteHistory((shown) => !shown)}
                >
                  {showNoteHistory ? 'Hide full notes' : 'Show full notes'}
                </Button>
              ) : null
            }
          />
          <Box>
            {notes.length ? (
              <ul className={styles.notes}>
                {notes.map((note) => (
                  <li key={note.id} className={styles.note}>
                    <div className={styles.noteMeta}>
                      <Tag size="sm" type={STATE_TAG[note.workflowState] ?? 'gray'}>
                        {readableState(note.workflowState)}
                      </Tag>
                      <span className={styles.muted}>
                        {note.author || 'SHA'}
                        {note.source ? ` · ${readableState(note.source)}` : ''}
                      </span>
                    </div>
                    <p className={`${styles.noteText} ${showNoteHistory ? '' : styles.clamped}`}>{note.note}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No notes</Empty>
            )}
          </Box>
        </section>

        <section className={styles.section}>
          <SectionHeading title="History" count={transitions.length} />
          <Box>
            {transitions.length ? (
              <ol className={styles.timeline}>
                {transitions.map((transition) => (
                  <li key={transition.guid} className={styles.timelineItem}>
                    <span className={styles.timelineDot} aria-hidden />
                    <span className={styles.timelineText}>
                      {readableState(transition.workflowStateFrom)} →{' '}
                      <strong>{readableState(transition.workflowStateTo)}</strong>
                    </span>
                    <span className={styles.timelineDate}>{dateTime(transition.transitionDate)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty>No history yet</Empty>
            )}
          </Box>
        </section>
      </div>
    </div>
  );
};

export default PayerPreviewContent;
