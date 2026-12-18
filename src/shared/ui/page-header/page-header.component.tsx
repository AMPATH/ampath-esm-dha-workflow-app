import React from 'react';
import {
  ExtensionSlot,
  PageHeader as O3PageHeader,
  PageHeaderContent,
  ServiceQueuesPictogram,
} from '@openmrs/esm-framework';
import { ArrowRight, Stethoscope } from '@carbon/react/icons';
import { HEALTH_WORKER_WORKSPACE } from '../health-worker/health-worker.workspace';
import { FacilityStatusLine } from './facility-status.component';
import styles from './page-header.scss';
import { launchMaximizedWorkspace } from '../../utils/workspace-window';

/** Compact header: 48px pictogram instead of the framework's 92px. */
const PICTOGRAM_SIZE = 48;
/** Pictograms are drawn on an 80×80 canvas and stay within ~8–72; this frames that area. */
const PICTOGRAM_VIEWBOX = '8 8 64 64';

const fitPictogram = (svg: SVGSVGElement | null) => {
  if (!svg) return;
  svg.setAttribute('viewBox', PICTOGRAM_VIEWBOX);
  // The referenced drawing is clipped to the <use> box; keep that box the full 80×80 canvas.
  const use = svg.querySelector('use');
  use?.setAttribute('width', '80');
  use?.setAttribute('height', '80');
};

export interface PageHeaderProps {
  /** Page heading, e.g. "Registration". Omit to show only the facility / worker line. */
  title?: string;
  /** Pictogram shown left of the title (e.g. <TriagePictogram />). Defaults to the service queues pictogram. */
  illustration?: React.ReactElement;
  /** Extra class on the header band (e.g. the patient chart, which has no page gutter). */
  className?: string;
}

/**
 * Shared header for workflow pages, built on the O3 framework PageHeader so it matches other
 * O3 dashboards (e.g. Nutrition / Medical supply):
 *
 *   [pictogram] Implementation name          [facility │ level │ license ⓘ]  [health worker]
 *               Page title
 *   ───────────────────────────────────────────────────────────────────────────────────────
 *   [HIE health-event alerts — the row only exists while there is an alert]
 */
const PageHeader: React.FC<PageHeaderProps> = ({ title, illustration, className }) => {
  // Framework pictograms have no viewBox, so a smaller `size` only crops them (the drawing keeps its
  // 80×80 coordinates and you see its top-left corner). Giving the svg a viewBox scales the whole
  // drawing into PICTOGRAM_SIZE, centred, trimmed to the area every pictogram actually uses.
  const pictogram = React.cloneElement(illustration ?? <ServiceQueuesPictogram />, {
    size: PICTOGRAM_SIZE,
    ref: fitPictogram,
  } as React.Attributes & { size: number });
  const context = (
    <div className={styles.contextBlock}>
      <FacilityStatusLine />
      {/* HIE health worker banner (another module), restyled in page-header.scss: PUID on top,
          license expiry under it. Its own View (a modal) is hidden; ours opens the side drawer.
          The whole block only shows when the banner renders. */}
      <div className={styles.workerSlot}>
        <span className={styles.workerIcon} aria-hidden>
          <Stethoscope size={16} />
        </span>
        <ExtensionSlot name="health-worker-hie-header-slot" />
        {/* Same link style as "View patients →" / "View list →" on the page tiles */}
        <button
          type="button"
          className={styles.workerView}
          onClick={() => void launchMaximizedWorkspace(HEALTH_WORKER_WORKSPACE)}
          aria-label="View your health worker registry details"
        >
          {/* Two short lines ("View" / "profile") keep the header narrow */}
          <span className={styles.workerViewText}>View profile</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );

  return (
    <header className={className ? `${styles.pageHeader} ${className}` : styles.pageHeader}>
      {title ? (
        <O3PageHeader className={styles.o3Header}>
          <PageHeaderContent title={title} illustration={pictogram} />
          {context}
        </O3PageHeader>
      ) : (
        <div className={styles.headerRow}>{context}</div>
      )}
      <div className={styles.eventSlot}>
        <ExtensionSlot name="hie-health-event-slot" />
      </div>
    </header>
  );
};

export default PageHeader;
