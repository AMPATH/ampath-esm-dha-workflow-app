import React, { useMemo, useState } from 'react';
import { Document } from '@carbon/react/icons';
import { type ClaimAttachment } from '../../types';
import { humanizeDocType } from '../claim-intervention-details/required-documents';
import AttachmentPreviewModal from './attachment-preview.modal';
import styles from './claim-documents.scss';

interface ClaimDocumentsProps {
  claimAttachments?: ClaimAttachment[];
}

/** The claim's attachments: one compact line per intervention, each document a link to its preview. */
const ClaimDocuments: React.FC<ClaimDocumentsProps> = ({ claimAttachments }) => {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const sortedGroups = useMemo(() => {
    const groups = new Map<string, ClaimAttachment[]>();
    for (const attachment of claimAttachments ?? []) {
      const code = attachment.intervention_code || 'Other';
      groups.set(code, [...(groups.get(code) ?? []), attachment]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([code, attachments]) =>
          [
            code,
            [...attachments].sort((a, b) =>
              humanizeDocType(a.attachment_type ?? '').localeCompare(humanizeDocType(b.attachment_type ?? '')),
            ),
          ] as const,
      );
  }, [claimAttachments]);

  // Preview steps through the documents in the order they are listed.
  const ordered = useMemo(() => sortedGroups.flatMap(([, attachments]) => attachments), [sortedGroups]);

  if (!claimAttachments || claimAttachments.length === 0) {
    return <div className={`${styles.box} ${styles.empty}`}>No Attachments</div>;
  }

  return (
    <div className={styles.box}>
      <ul className={styles.groups}>
        {sortedGroups.map(([code, attachments]) => (
          <li key={code} className={styles.group}>
            <span className={styles.groupTitle}>
              {code}
              <span className={styles.groupCount}>{attachments.length}</span>
            </span>
            <span className={styles.docs}>
              {attachments.map((attachment) => (
                <button
                  key={attachment.id}
                  type="button"
                  className={styles.name}
                  title={attachment.title}
                  onClick={() => setPreviewIndex(ordered.indexOf(attachment))}
                >
                  <Document size={14} className={styles.icon} aria-hidden />
                  {humanizeDocType(attachment.attachment_type ?? '')}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>

      <AttachmentPreviewModal attachments={ordered} index={previewIndex} onIndexChange={setPreviewIndex} />
    </div>
  );
};

export default ClaimDocuments;
