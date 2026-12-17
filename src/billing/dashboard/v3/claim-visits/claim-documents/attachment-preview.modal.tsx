import React, { useCallback, useEffect } from 'react';
import { Button } from '@carbon/react';
import { ChevronLeft, ChevronRight, Launch } from '@carbon/react/icons';
import { type ClaimAttachment } from '../../types';
import { humanizeDocType } from '../claim-intervention-details/required-documents';
import DetailsModal from '../../shared/details-modal.component';
import styles from './attachment-preview.modal.scss';

const IMAGE_FILE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;

/** Images show as a picture; everything else (PDFs) in the browser's own viewer. */
const isImage = (attachment: ClaimAttachment) =>
  IMAGE_FILE.test(attachment.title ?? '') ||
  IMAGE_FILE.test((attachment.data ?? '').split('?')[0]) ||
  (attachment.data ?? '').startsWith('data:image/');

interface AttachmentPreviewModalProps {
  /** The documents to step through, in the order shown on the page. */
  attachments: ClaimAttachment[];
  /** Which one is open; null keeps the modal closed. */
  index: number | null;
  onIndexChange: (index: number | null) => void;
}

/**
 * A claim attachment in a popup: PDFs in the browser's viewer, images as a picture, with
 * Previous / Next (and the arrow keys) across the given documents. The file is shown straight
 * from its URL.
 */
const AttachmentPreviewModal: React.FC<AttachmentPreviewModalProps> = ({ attachments, index, onIndexChange }) => {
  const current = index === null ? null : attachments[index];
  const hasMany = attachments.length > 1;

  const step = useCallback(
    (by: number) => {
      if (index !== null && attachments.length) {
        onIndexChange((index + by + attachments.length) % attachments.length);
      }
    },
    [index, attachments.length, onIndexChange],
  );

  useEffect(() => {
    if (!current || !hasMany) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, hasMany, step]);

  if (!current) {
    return null;
  }

  return (
    <DetailsModal
      open
      label={`${current.intervention_code}${hasMany ? ` · ${index + 1} of ${attachments.length}` : ''}`}
      title={humanizeDocType(current.attachment_type ?? '')}
      bodyClassName={styles.previewBody}
      documentPreview
      onClose={() => onIndexChange(null)}
      footerNote={
        <span className={styles.previewFile} title={current.title}>
          {current.title}
        </span>
      }
      actions={
        <>
          {hasMany ? (
            <>
              <Button kind="ghost" size="sm" renderIcon={ChevronLeft} onClick={() => step(-1)}>
                Previous
              </Button>
              <Button kind="ghost" size="sm" renderIcon={ChevronRight} onClick={() => step(1)}>
                Next
              </Button>
            </>
          ) : null}
          <Button
            kind="tertiary"
            size="sm"
            renderIcon={Launch}
            href={current.data}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open in new tab
          </Button>
        </>
      }
    >
      <div className={styles.previewFrame}>
        {isImage(current) ? (
          <img key={current.id} src={current.data} alt={current.title} className={styles.previewImage} />
        ) : (
          <iframe key={current.id} src={current.data} title={current.title} className={styles.previewPdf} />
        )}
      </div>
    </DetailsModal>
  );
};

export default AttachmentPreviewModal;
