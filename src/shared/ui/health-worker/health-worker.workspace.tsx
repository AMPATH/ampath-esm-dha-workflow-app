import React, { useEffect } from 'react';
import {
  Button,
  InlineNotification,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { Renew, Stethoscope } from '@carbon/react/icons';
import { Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { WorkspaceFrame } from '../workspace-footer/workspace-footer.component';
import { useMaximizedWorkspace } from '../../utils/workspace-window';
import { toTitleCase, formatDate } from '../page-header/facility-status.resource';
import {
  getLicenseState,
  sortLicenses,
  useHealthWorker,
  type LicenseState,
  type PractitionerLicense,
} from './health-worker.resource';
import { getReadableErrorMessage } from '../../../registry/utils/error-handler';
import styles from './health-worker.scss';

export const HEALTH_WORKER_WORKSPACE = 'health-worker-workspace';

const LICENSE_TAG: Record<LicenseState, { type: 'green' | 'warm-gray' | 'red' | 'gray'; text: (d: number) => string }> =
  {
    active: { type: 'green', text: () => 'Active' },
    expiring: { type: 'warm-gray', text: (d) => `Expires in ${d} day${d === 1 ? '' : 's'}` },
    expired: { type: 'red', text: () => 'Expired' },
    unknown: { type: 'gray', text: () => 'Unknown' },
  };

function LicenseTag({ license }: { license?: PractitionerLicense }) {
  const { state, daysLeft } = getLicenseState(license?.license_end);
  const tag = LICENSE_TAG[state];
  return (
    <Tag type={tag.type} size="sm" className={styles.tag}>
      {tag.text(daysLeft ?? 0)}
    </Tag>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Current license, plain: label, time left (coloured only when it needs action), expiry date.
 */
function CurrentLicense({ license }: { license?: PractitionerLicense }) {
  const { state, daysLeft } = getLicenseState(license?.license_end);

  const headline = !license
    ? 'No license on record'
    : daysLeft === null
      ? 'Expiry date not recorded'
      : daysLeft < 0
        ? `Expired ${plural(-daysLeft, 'day')} ago`
        : daysLeft === 0
          ? 'Expires today'
          : `${plural(daysLeft, 'day')} left`;

  return (
    <section className={`${styles.currentLicense} ${styles[`license_${state}`]}`} aria-label="Current license">
      <span className={styles.currentLabel}>Current license</span>
      <p className={styles.currentValue}>{headline}</p>
      {license?.license_end && (
        <span className={styles.currentDates}>
          {daysLeft !== null && daysLeft < 0 ? 'Expired' : 'Expires'} {formatDate(license.license_end)}
        </span>
      )}
    </section>
  );
}

function Fact({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      <dd>{value || <span className={styles.missing}>Not recorded</span>}</dd>
    </div>
  );
}

const FACT_LABELS = ['Speciality', 'Registration no.', 'Licensing body', 'Phone', 'Email', 'Licenses on record'];

/**
 * Loading: the same two cards with the real labels and headings, and grey bars where the values go,
 * so nothing jumps when the registry answers.
 */
function HealthWorkerSkeleton() {
  return (
    <>
      <section className={styles.section}>
        <div className={styles.profile} aria-busy="true" aria-label="Loading your registry details">
          <span className={styles.avatar} aria-hidden>
            <Stethoscope size={24} />
          </span>
          <div className={styles.identity} aria-hidden>
            <SkeletonText heading className={styles.nameSkeleton} />
            <SkeletonText className={styles.puidSkeleton} />
          </div>
          <section className={styles.currentLicense} aria-hidden>
            <span className={styles.currentLabel}>Current license</span>
            <SkeletonText heading className={styles.currentSkeleton} />
            <SkeletonText className={styles.datesSkeleton} />
          </section>
        </div>
        <dl className={styles.facts} aria-hidden>
          {FACT_LABELS.map((label) => (
            <div key={label} className={styles.fact}>
              <dt>{label}</dt>
              <dd>
                <SkeletonText className={styles.factSkeleton} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={`${styles.section} ${styles.ruled}`}>
        <h4 className={styles.sectionTitle}>Licenses</h4>
        <TableContainer className={styles.tableContainer}>
          <Table size="md" useZebraStyles={false} aria-label="Licenses" aria-hidden>
            <TableHead>
              <TableRow>
                <TableHeader>License no.</TableHeader>
                <TableHeader className={styles.secondaryCol}>Type</TableHeader>
                <TableHeader className={styles.secondaryCol}>Valid from</TableHeader>
                <TableHeader>Valid until</TableHeader>
                <TableHeader>Status</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {[0, 1].map((row) => (
                <TableRow key={row}>
                  {['', styles.secondaryCol, styles.secondaryCol, '', ''].map((cls, i) => (
                    <TableCell key={i} className={cls}>
                      <SkeletonText className={styles.cellSkeleton} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </section>
    </>
  );
}

/** Side drawer with the logged-in health worker's HIE registry details (opened from the header). */
const HealthWorkerWorkspace: React.FC<Workspace2DefinitionProps> = ({ closeWorkspace, windowName }) => {
  const { practitioner, error, isLoading, retry, hasProvider } = useHealthWorker();

  // Open maximised, like the checked-in and registered patients drawers.
  useMaximizedWorkspace(windowName);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && void closeWorkspace({ closeWindow: true });
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeWorkspace]);

  const m = practitioner?.membership ?? {};
  const specialty = m.specialty || (practitioner?.professional_details?.specialty as string | undefined);
  const licenses = sortLicenses(practitioner?.licenses);
  const current = licenses[0];

  const body = isLoading ? (
    <HealthWorkerSkeleton />
  ) : error ? (
    <InlineNotification
      kind="error"
      lowContrast
      hideCloseButton
      className={styles.notice}
      title="Couldn't load your registry details"
      subtitle={getReadableErrorMessage(
        error,
        "The Health Worker Registry couldn't look up your record right now. Try again in a few minutes; if it keeps failing, report it to support.",
      )}
    >
      <Button kind="ghost" size="sm" renderIcon={Renew} onClick={() => void retry()}>
        Try again
      </Button>
    </InlineNotification>
  ) : !practitioner ? (
    <InlineNotification
      kind="info"
      lowContrast
      hideCloseButton
      className={styles.notice}
      title="No registry record"
      subtitle={
        hasProvider
          ? 'Your provider account has no National ID or licence number to look up in the Health Worker Registry.'
          : 'You are not logged in as a provider.'
      }
    />
  ) : (
    <>
      <section className={styles.section}>
        {/* Who · registry status | current license at a glance */}
        <div className={styles.profile}>
          <span className={styles.avatar} aria-hidden>
            <Stethoscope size={24} />
          </span>
          <div className={styles.identity}>
            <div className={styles.nameRow}>
              <h4 className={styles.name}>{toTitleCase(m.full_name) || 'Health worker'}</h4>
              {m.status && (
                <Tag type={m.status.toLowerCase() === 'active' ? 'green' : 'gray'} size="sm" className={styles.tag}>
                  {toTitleCase(m.status)}
                </Tag>
              )}
            </div>
            <p className={styles.puid}>{m.id}</p>
          </div>
          <CurrentLicense license={current} />
        </div>

        <dl className={styles.facts}>
          <Fact label="Speciality" value={toTitleCase(specialty)} />
          <Fact label="Registration no." value={m.registration_id} />
          <Fact label="Licensing body" value={m.licensing_body} />
          <Fact label="Phone" value={practitioner.contacts?.phone} />
          <Fact label="Email" value={practitioner.contacts?.email} />
          <Fact label="Licenses on record" value={String(licenses.length)} />
        </dl>
      </section>

      <section className={`${styles.section} ${styles.ruled}`}>
        <div className={styles.sectionHeader}>
          <h4 className={styles.sectionTitle}>Licenses</h4>
          <span className={styles.source}>Latest first</span>
        </div>
        {licenses.length === 0 ? (
          <p className={styles.empty}>No licenses on record.</p>
        ) : (
          <TableContainer className={styles.tableContainer}>
            <Table size="md" useZebraStyles={false} aria-label="Licenses">
              <TableHead>
                <TableRow>
                  <TableHeader>License no.</TableHeader>
                  <TableHeader className={styles.secondaryCol}>Type</TableHeader>
                  <TableHeader className={styles.secondaryCol}>Valid from</TableHeader>
                  <TableHeader>Valid until</TableHeader>
                  <TableHeader>Status</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {licenses.map((l, i) => (
                  <TableRow key={l.id ?? i}>
                    <TableCell className={styles.licenseNo}>{l.id || '—'}</TableCell>
                    <TableCell className={styles.secondaryCol}>{toTitleCase(l.license_type) || '—'}</TableCell>
                    <TableCell className={styles.secondaryCol}>{formatDate(l.license_start) || '—'}</TableCell>
                    <TableCell className={styles.nowrap}>{formatDate(l.license_end) || '—'}</TableCell>
                    <TableCell>
                      <LicenseTag license={l} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </section>

      <p className={styles.source}>Source: HIE Health Worker Registry</p>
    </>
  );

  return (
    <Workspace2 title="Health worker">
      <WorkspaceFrame onClose={() => void closeWorkspace({ closeWindow: true })}>
        <div className={styles.layout}>{body}</div>
      </WorkspaceFrame>
    </Workspace2>
  );
};

export default HealthWorkerWorkspace;
