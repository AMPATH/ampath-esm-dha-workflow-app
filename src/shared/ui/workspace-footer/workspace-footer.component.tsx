import React from 'react';
import { Button } from '@carbon/react';
import styles from './workspace-footer.scss';

interface WorkspaceFooterProps {
  onClose: () => void;
  closeLabel?: string;
}

/**
 * Bottom bar of a read-only side drawer: a Close button, so it can be closed from where the
 * list ends as well as from the header's ✕. Use it through WorkspaceFrame, which keeps it at the
 * bottom of the drawer however short the content is.
 */
const WorkspaceFooter: React.FC<WorkspaceFooterProps> = ({ onClose, closeLabel = 'Close' }) => (
  <div className={styles.footer}>
    <Button kind="secondary" size="sm" className={styles.close} onClick={onClose}>
      {closeLabel}
    </Button>
  </div>
);

interface WorkspaceFrameProps extends WorkspaceFooterProps {
  children: React.ReactNode;
}

/**
 * A drawer's content with the Close bar under it. The frame fills the drawer's height, so with a
 * short list the bar still sits at the drawer's bottom edge; with a long one it stays pinned
 * there while the content scrolls.
 */
export const WorkspaceFrame: React.FC<WorkspaceFrameProps> = ({ children, ...footer }) => (
  <div className={styles.frame}>
    <div className={styles.frameBody}>{children}</div>
    <WorkspaceFooter {...footer} />
  </div>
);

export default WorkspaceFooter;
