import React from 'react';
import { SkeletonText, Toggletip, ToggletipButton, ToggletipContent } from '@carbon/react';
import { Hospital, Information } from '@carbon/react/icons';
import {
  formatDate,
  getLicenseHealth,
  toTitleCase,
  useFacilityStatus,
  type FacilityLookupState,
  type FacilityStatus,
} from './facility-status.resource';
import styles from './page-header.scss';

function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Toggletip align="bottom-right" autoAlign className={styles.detailsToggle}>
      <ToggletipButton label={label}>
        <Information size={16} />
      </ToggletipButton>
      <ToggletipContent>
        <div className={styles.details}>{children}</div>
      </ToggletipContent>
    </Toggletip>
  );
}

function DetailRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className={styles.detailRow}>
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}

/** What to tell the user (short) and the admin (in the info tip) when there is no registry record. */
const SETUP_MESSAGES: Record<Exclude<FacilityLookupState, 'loading' | 'ok'>, { short: string; help: string }> = {
  'not-linked': {
    short: 'Not linked to facility registry',
    help: 'This location has no facility registry code. An administrator needs to add the facility registry code location attribute to this location.',
  },
  'no-hie-url': {
    short: 'Facility registry not configured',
    help: "The HIE address (hieBaseUrl) is not set in this module's configuration.",
  },
  'not-found': {
    short: 'Not found in facility registry',
    help: "The facility registry has no facility for this location's registry code. Check that the code on the location is correct.",
  },
  unavailable: {
    short: 'Facility registry unavailable',
    help: 'The facility registry could not be reached. Details will show again once it responds.',
  },
};

/**
 * One quiet line: facility name │ Keph level │ license.
 * Problems (expiring / expired license, missing setup) are shown in this same line,
 * never as an extra row, so the page stays uncluttered.
 */
export function FacilityStatusLine() {
  const { state, facility, sessionLocationName, attributeTypeUuid } = useFacilityStatus();

  if (state === 'loading') {
    return <SkeletonText className={styles.facilitySkeleton} />;
  }

  if (state !== 'ok' || !facility) {
    if (!sessionLocationName) return null;
    const msg = SETUP_MESSAGES[state];
    return (
      <div className={styles.facilityLine}>
        <span className={styles.facilityIcon} aria-hidden>
          <Hospital size={16} />
        </span>
        <div className={styles.facilityText}>
          <span className={styles.facilityNameRow}>
            <span className={styles.facilityName}>{sessionLocationName}</span>
            <InfoTip label="Why are facility details missing?">
              <p className={styles.detailsTitle}>{msg.short}</p>
              <p className={styles.detailsText}>{msg.help}</p>
              {state === 'not-linked' && attributeTypeUuid && (
                <p className={styles.detailsCode}>Attribute type: {attributeTypeUuid}</p>
              )}
            </InfoTip>
          </span>
          <span className={styles.facilityMetaRow}>
            <span className={styles.setupHint}>{msg.short}</span>
          </span>
        </div>
      </div>
    );
  }

  const { health, daysLeft } = getLicenseHealth(facility);
  let licenseText = toTitleCase(facility.facilityLicenseStatus) || 'License unknown';
  if (health === 'ok' && facility.facilityLicenseEndDate) {
    licenseText = `License valid until ${formatDate(facility.facilityLicenseEndDate)}`;
  } else if (health === 'expiring') {
    licenseText = `License expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
  } else if (health === 'bad' && daysLeft !== null && daysLeft < 0) {
    licenseText = 'License expired';
  }

  return (
    <div className={styles.facilityLine}>
      <span className={styles.facilityIcon} aria-hidden>
        <Hospital size={16} />
      </span>
      <div className={styles.facilityText}>
        <span className={styles.facilityNameRow}>
          <span className={styles.facilityName}>{toTitleCase(facility.officialName) || sessionLocationName}</span>
          <InfoTip label="Facility registry details">
            <FacilityDetails facility={facility} />
            {health !== 'ok' && (
              <p className={styles.detailsWarning}>SHA claims may be rejected if the facility license is not active.</p>
            )}
          </InfoTip>
        </span>
        {/* License expiry is always visible; level, FR code etc. are in the ⓘ details. */}
        <span className={styles.facilityMetaRow}>
          <span className={`${styles.licenseStatus} ${styles[`license_${health}`]}`}>
            <span className={styles.statusDot} aria-hidden />
            {licenseText}
          </span>
        </span>
      </div>
    </div>
  );
}

function FacilityDetails({ facility }: { facility: FacilityStatus }) {
  return (
    <>
      <p className={styles.detailsTitle}>{toTitleCase(facility.officialName)}</p>
      {/* The header shows only the name and license state; everything else lives here. */}
      <dl className={styles.detailsList}>
        <DetailRow label="Level" value={toTitleCase(facility.kephLevel)} />
        <DetailRow label="FR code" value={facility.frCode} />
        <DetailRow label="Registration no." value={facility.registrationNumber} />
        <DetailRow label="License status" value={toTitleCase(facility.facilityLicenseStatus)} />
        <DetailRow label="License expires" value={formatDate(facility.facilityLicenseEndDate)} />
      </dl>
    </>
  );
}
