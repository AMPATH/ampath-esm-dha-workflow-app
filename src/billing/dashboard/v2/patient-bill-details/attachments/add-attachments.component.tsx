import React, { useEffect, useRef, useState } from 'react';
import { Button, Tag } from '@carbon/react';
import DetailsModal from '../../../v3/shared/details-modal.component';
import {
  CheckmarkFilled,
  CloudUpload,
  Document,
  DocumentAdd,
  Launch,
  Renew,
  TrashCan,
  View,
} from '@carbon/react/icons';
import { showSnackbar, useSession, Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import styles from './generate-attachments.scss';
import { type ClaimAttachment, type VisitIntervention } from '../../types';
import { sendClaimAttachment } from '../../../../../registry/hie.resource';
import {
  isGeneratedFromEmr,
  latestClaimAttachment,
} from '../../../v3/claim-visits/claim-intervention-details/required-documents';
import { WorkspaceFrame } from '../../../../../shared/ui/workspace-footer/workspace-footer.component';

interface AddInterventionAttachmentWorkspaceProps {
  consentToken: string;
  claimInterventions: VisitIntervention;
  /** What the claim already holds, so those documents show as attached. */
  claimAttachments?: ClaimAttachment[];
  /** Opens the Generate panel, to regenerate a system-made document instead of changing its file. */
  onRegenerate?: () => void;
  /** Called after each document the claim accepts, so the caller can refresh. */
  onAttached?: () => void;
}

type Tone = 'neutral' | 'ready' | 'done';

interface DocumentRow {
  docType: string;
  /** The file picked for this document, not yet sent. */
  file?: File;
  previewUrl?: string;
  /** Sent to the claim in this drawer. */
  uploaded?: boolean;
  /** That upload changed a copy the claim already had. */
  replaced?: boolean;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];
const TAG_TYPE: Record<Tone, 'gray' | 'blue' | 'green'> = { neutral: 'gray', ready: 'blue', done: 'green' };

const humanizeDocName = (name: string): string => {
  const spaced = name.replace(/_/g, ' ').trim().toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Upload a scanned or saved copy of each document the intervention needs: one row per document. */
const AddInterventionAttachmentsWorkspace: React.FC<
  Workspace2DefinitionProps<AddInterventionAttachmentWorkspaceProps>
> = ({ closeWorkspace, workspaceProps }) => {
  const { claimInterventions, consentToken, claimAttachments, onAttached, onRegenerate } =
    workspaceProps ?? ({} as AddInterventionAttachmentWorkspaceProps);
  const { t } = useTranslation();
  const session = useSession();
  const locationUuid = session.sessionLocation?.uuid;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pickingFor, setPickingFor] = useState<string | null>(null);
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [previewTitle, setPreviewTitle] = useState('');

  const [rows, setRows] = useState<DocumentRow[]>(() =>
    Array.from(
      new Set((claimInterventions?.applicable_document_types ?? []).map((type) => type.trim().toUpperCase())),
    ).map((docType) => ({ docType })),
  );

  // Free the in-memory copies of picked files when the drawer closes.
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  useEffect(
    () => () => {
      rowsRef.current.forEach((row) => row.previewUrl && URL.revokeObjectURL(row.previewUrl));
    },
    [],
  );

  if (!claimInterventions || !consentToken) {
    return null;
  }

  /** The copy the claim holds now; choosing a file for it changes (replaces) that copy. */
  const onClaim = (docType: string) =>
    latestClaimAttachment(claimAttachments, claimInterventions.intervention_code, docType);
  // The drawer's claim data is from when it opened, so count what was sent from here too.
  const alreadyOnClaim = (docType: string) =>
    Boolean(onClaim(docType)) || rows.some((row) => row.docType === docType && (row.uploaded || row.replaced));

  /** Made by the system and already on the claim: fixed by regenerating, not by another file. */
  const regenerateOnly = (row: DocumentRow) =>
    Boolean(onRegenerate) && isGeneratedFromEmr(row.docType) && alreadyOnClaim(row.docType) && !row.file;

  const regenerate = async () => {
    await closeWorkspace();
    onRegenerate?.();
  };

  const updateRow = (docType: string, change: Partial<DocumentRow>) =>
    setRows((previous) => previous.map((row) => (row.docType === docType ? { ...row, ...change } : row)));

  const chooseFile = (docType: string) => {
    setPickingFor(docType);
    fileInputRef.current?.click();
  };

  const onFilePicked = (file: File | undefined) => {
    const docType = pickingFor;
    setPickingFor(null);
    if (!file || !docType) {
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      showSnackbar({
        kind: 'error',
        title: 'This file type cannot be attached',
        subtitle: `${file.name} is not a PNG, JPG or PDF.`,
      });
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      showSnackbar({
        kind: 'error',
        title: 'This file is too large',
        subtitle: `${file.name} is ${fileSize(file.size)}. The limit is 10 MB.`,
      });
      return;
    }
    const previous = rows.find((row) => row.docType === docType);
    if (previous?.previewUrl) {
      URL.revokeObjectURL(previous.previewUrl);
    }
    updateRow(docType, {
      file,
      previewUrl: URL.createObjectURL(file),
      uploaded: false,
      // A file already sent from this drawer is on the claim now: the next one replaces it.
      replaced: Boolean(previous?.uploaded || previous?.replaced),
    });
  };

  const removeFile = (row: DocumentRow) => {
    if (row.previewUrl) {
      URL.revokeObjectURL(row.previewUrl);
    }
    updateRow(row.docType, { file: undefined, previewUrl: undefined });
  };

  const upload = async (row: DocumentRow) => {
    if (!row.file) {
      return;
    }
    setUploadingDocType(row.docType);
    try {
      const response = await sendClaimAttachment(
        consentToken,
        row.docType,
        claimInterventions.intervention_code,
        row.file,
        locationUuid!,
      );
      if (response.error) {
        showSnackbar({ kind: 'error', title: 'Error Uploading Attachment', subtitle: response.message });
        return;
      }
      const replaced = alreadyOnClaim(row.docType);
      updateRow(row.docType, { uploaded: true, replaced });
      showSnackbar({
        kind: 'success',
        title: `${humanizeDocName(row.docType)} ${replaced ? 'changed' : 'uploaded'}`,
        subtitle: replaced ? 'The claim now has the new file.' : 'It is now attached to the claim.',
      });
      onAttached?.();
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: 'Error Uploading Attachment',
        subtitle: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setUploadingDocType(null);
    }
  };

  const statusOf = (row: DocumentRow): { tone: Tone; tag: string; hint: string } => {
    if (row.uploaded) {
      return row.replaced
        ? { tone: 'done', tag: 'Changed', hint: `${row.file?.name ?? 'The new file'} replaced the earlier copy.` }
        : { tone: 'done', tag: 'Uploaded', hint: `${row.file?.name ?? 'File'} is attached to the claim.` };
    }
    if (row.file) {
      return alreadyOnClaim(row.docType)
        ? {
            tone: 'ready',
            tag: 'Ready',
            hint: `${row.file.name} · ${fileSize(row.file.size)} · replaces the copy on the claim when you click Replace.`,
          }
        : { tone: 'ready', tag: 'Ready', hint: `${row.file.name} · ${fileSize(row.file.size)}` };
    }
    if (regenerateOnly(row)) {
      return {
        tone: 'done',
        tag: 'Attached',
        hint: 'Made by the system. Wrong or outdated? Regenerate it from the EMR.',
      };
    }
    if (alreadyOnClaim(row.docType)) {
      return { tone: 'done', tag: 'Attached', hint: 'On the claim. Wrong or outdated? Use Change file.' };
    }
    return { tone: 'neutral', tag: 'To do', hint: 'PNG, JPG or PDF, up to 10 MB.' };
  };

  const doneCount = rows.filter((row) => statusOf(row).tone === 'done').length;

  return (
    <Workspace2 title={t('uploadAttachments', 'Upload Attachments')}>
      <>
        <WorkspaceFrame onClose={() => closeWorkspace()} closeLabel={t('close', 'Close')}>
          <div className={styles.body}>
            <section className={styles.intervention}>
              <div className={styles.interventionText}>
                <span className={styles.eyebrow}>Intervention</span>
                <span className={styles.interventionName}>{claimInterventions.intervention_name}</span>
              </div>
              <Tag size="sm" type="blue" className={styles.codeTag}>
                {claimInterventions.intervention_code}
              </Tag>
            </section>

            <div className={styles.listHeader}>
              <span className={styles.eyebrow}>Documents to upload</span>
              <Tag size="sm" type={rows.length > 0 && doneCount === rows.length ? 'green' : 'gray'}>
                {doneCount}/{rows.length} attached
              </Tag>
            </div>

            {rows.length === 0 ? (
              <p className={styles.empty}>This intervention does not list any required documents.</p>
            ) : (
              <ul className={styles.docs}>
                {rows.map((row) => {
                  const status = statusOf(row);
                  const uploading = uploadingDocType === row.docType;
                  const pending = Boolean(row.file) && !row.uploaded;
                  return (
                    <li key={row.docType} className={`${styles.docRow} ${styles[`row-${status.tone}`]}`}>
                      <span className={`${styles.docIcon} ${styles[`icon-${status.tone}`]}`}>
                        {status.tone === 'done' ? <CheckmarkFilled size={18} /> : <Document size={18} />}
                      </span>

                      <div className={styles.docText}>
                        <span className={styles.docTitle}>
                          <span className={styles.docName}>{humanizeDocName(row.docType)}</span>
                          <Tag size="sm" type={TAG_TYPE[status.tone]} className={styles.docTag}>
                            {status.tag}
                          </Tag>
                        </span>
                        <span className={styles.docHint}>{status.hint}</span>
                      </div>

                      <div className={styles.docActions}>
                        {pending ? (
                          <>
                            <Button
                              kind="ghost"
                              size="xs"
                              renderIcon={View}
                              className={`${styles.btnCompact} ${styles.btnPreview}`}
                              onClick={() => {
                                setPreviewTitle(humanizeDocName(row.docType));
                                setPreviewUrl(row.previewUrl);
                              }}
                            >
                              Preview
                            </Button>
                            <Button
                              kind="danger--ghost"
                              size="xs"
                              renderIcon={TrashCan}
                              className={styles.btnCompact}
                              disabled={uploading}
                              onClick={() => removeFile(row)}
                            >
                              Remove
                            </Button>
                            <Button
                              kind="primary"
                              size="xs"
                              renderIcon={CloudUpload}
                              className={styles.btnUpload}
                              disabled={uploadingDocType !== null}
                              onClick={() => void upload(row)}
                            >
                              {uploading ? 'Uploading…' : alreadyOnClaim(row.docType) ? 'Replace' : 'Upload'}
                            </Button>
                          </>
                        ) : (
                          <>
                            {!row.uploaded && onClaim(row.docType)?.data ? (
                              <Button
                                kind="ghost"
                                size="xs"
                                renderIcon={View}
                                className={`${styles.btnCompact} ${styles.btnPreview}`}
                                onClick={() => {
                                  setPreviewTitle(`${humanizeDocName(row.docType)} (on the claim)`);
                                  setPreviewUrl(onClaim(row.docType)?.data);
                                }}
                              >
                                View
                              </Button>
                            ) : null}
                            {regenerateOnly(row) ? (
                              <Button
                                kind="ghost"
                                size="xs"
                                renderIcon={Renew}
                                className={`${styles.btnCompact} ${styles.btnPreview}`}
                                disabled={uploadingDocType !== null}
                                onClick={() => void regenerate()}
                              >
                                Regenerate
                              </Button>
                            ) : (
                              <Button
                                kind={status.tone === 'done' ? 'ghost' : 'tertiary'}
                                size="xs"
                                renderIcon={status.tone === 'done' ? Renew : DocumentAdd}
                                className={
                                  status.tone === 'done' ? `${styles.btnCompact} ${styles.btnPreview}` : undefined
                                }
                                disabled={uploadingDocType !== null}
                                onClick={() => chooseFile(row.docType)}
                              >
                                {status.tone === 'done' ? 'Change file' : 'Choose file'}
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <input
              ref={fileInputRef}
              type="file"
              hidden
              accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
              onChange={(event) => {
                onFilePicked(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
        </WorkspaceFrame>
        <DetailsModal
          open={Boolean(previewUrl)}
          label="Document preview"
          title={previewTitle || 'Document'}
          documentPreview
          onClose={() => setPreviewUrl(undefined)}
          actions={
            previewUrl ? (
              <Button
                kind="tertiary"
                size="sm"
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                renderIcon={Launch}
              >
                Open in new tab
              </Button>
            ) : null
          }
        >
          {previewUrl && <iframe src={previewUrl} title="Document preview" className={styles.previewFrame} />}
        </DetailsModal>
      </>
    </Workspace2>
  );
};

export default AddInterventionAttachmentsWorkspace;
