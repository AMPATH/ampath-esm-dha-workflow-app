import React, { useRef, useState } from 'react';
import { Button, Dropdown, InlineLoading, Tag } from '@carbon/react';
import { CheckmarkFilled, Document, DocumentAdd, Launch, Renew, TrashCan, View } from '@carbon/react/icons';
import { showSnackbar } from '@openmrs/esm-framework';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import InvoiceComponent from '../patient-bill-details/attachments/invoice.component';
import FinalBillComponent from '../patient-bill-details/attachments/final-bill.component';
// The ward / maternity discharge summary (admissions), for every intervention including births.
import WardDischargeSummary, {
  PAGED_PDF_LAYOUT,
} from '../../../../admissions/ward-discharge/discharge-summary-attachment.component';
import { renderElementToPdf } from '../../../../shared/utils/download-element-as-pdf';
import { billingDateToVisitDate, GENERATABLE_DOC_TYPES, type PreauthInterventionProps } from './preauth.resource';
import styles from './preauth.workspace.scss';
// The claim's Upload attachments panel's row styles, so both upload lists look the same
import up from '../../v2/patient-bill-details/attachments/generate-attachments.scss';
import { humanizeDocType } from '../claim-visits/claim-intervention-details/required-documents';
import DetailsModal from '../shared/details-modal.component';

export type PreauthAttachmentRow = {
  id: string;
  document_type: string;
  document_title: string;
  file?: File;
  previewUrl?: string;
  source?: 'upload' | 'generate';
  required: boolean;
  generating?: boolean;
};

const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

type Tone = 'neutral' | 'error' | 'done';
const TAG_TYPE: Record<Tone, 'gray' | 'red' | 'green'> = { neutral: 'gray', error: 'red', done: 'green' };

/** A row's state in the same words as the claim upload panel: what it is, and what to do next. */
const statusOf = (row: PreauthAttachmentRow, showErrors: boolean): { tone: Tone; tag: string; hint: string } => {
  if (row.file) {
    return {
      tone: 'done',
      tag: row.source === 'generate' ? 'Generated' : 'Added',
      hint: `${row.file.name} · ${fileSize(row.file.size)} · sent with Submit preauth`,
    };
  }
  const canGenerate = GENERATABLE_DOC_TYPES.has(row.document_type);
  // A required document with no file turns red once Submit preauth has been tried without it
  const missing = row.required && showErrors;
  return {
    tone: missing ? 'error' : 'neutral',
    tag: row.required ? 'Required' : 'Optional',
    hint: missing
      ? 'Add this document to submit the preauth.'
      : canGenerate
        ? 'Generate it from the EMR, or choose a file.'
        : 'PNG, JPG or PDF, up to 10 MB.',
  };
};

const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];
const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.pdf'];
const MAX_FILE_SIZE = 10 * 1024 * 1024;

type Props = {
  attachments: PreauthAttachmentRow[];
  onChange: (updater: (prev: PreauthAttachmentRow[]) => PreauthAttachmentRow[]) => void;
  addableDocTypes: string[];
  billItem: Record<string, unknown>;
  intervention: PreauthInterventionProps;
  disabled?: boolean;
  /** After a Submit preauth try with required documents missing: outline those in red. */
  showErrors?: boolean;
};

async function generatePdfFromElement(element: HTMLElement): Promise<Blob> {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#ffffff',
  });
  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
  return pdf.output('blob');
}

function isAllowedFile(file: File): { ok: true } | { ok: false; reason: string } {
  const ext = `.${(file.name.split('.').pop() ?? '').toLowerCase()}`;
  const mimeOk = ALLOWED_MIME_TYPES.includes(file.type) || file.type === '';
  const extOk = ALLOWED_EXTENSIONS.includes(ext);
  if (!mimeOk && !extOk) {
    return { ok: false, reason: 'Only PNG, JPG, and PDF files are allowed.' };
  }
  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, reason: `${file.name} exceeds the maximum size of 10 MB.` };
  }
  return { ok: true };
}

const PreauthAttachments: React.FC<Props> = ({
  attachments,
  onChange,
  addableDocTypes,
  billItem,
  intervention,
  disabled,
  showErrors,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTitle, setPreviewTitle] = useState('');
  const [docTypeToAdd, setDocTypeToAdd] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const invoiceRef = useRef<HTMLDivElement>(null);
  const wardDischargeRef = useRef<HTMLDivElement>(null);
  const finalBillRef = useRef<HTMLDivElement>(null);

  // The discharge summary is the one from the admission covering the bill date (today if unknown).
  const patientUuid = typeof billItem.patient_uuid === 'string' ? billItem.patient_uuid : '';
  const visitDate = billingDateToVisitDate(typeof billItem.bill_date === 'string' ? billItem.bill_date : undefined);

  const updateRow = (id: string, patch: Partial<PreauthAttachmentRow>) => {
    onChange((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const clearRowFile = (id: string) => {
    onChange((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
        return {
          ...r,
          file: undefined,
          previewUrl: undefined,
          source: undefined,
          document_title: r.document_type.replace(/_/g, ' '),
          generating: false,
        };
      }),
    );
  };

  const handlePickFile = (id: string, file?: File) => {
    if (!file) return;
    const check = isAllowedFile(file);
    if (check.ok === false) {
      showSnackbar({ kind: 'error', title: 'Invalid file', subtitle: check.reason });
      return;
    }
    onChange((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
        return {
          ...r,
          file,
          previewUrl: URL.createObjectURL(file),
          source: 'upload' as const,
          document_title: file.name || r.document_title || 'Upload',
        };
      }),
    );
  };

  const handleGenerate = async (row: PreauthAttachmentRow) => {
    if (!GENERATABLE_DOC_TYPES.has(row.document_type)) {
      showSnackbar({
        kind: 'warning',
        title: 'Generate not available',
        subtitle: `No system generator for ${row.document_type}. Please add a file.`,
      });
      return;
    }

    let element: HTMLDivElement | null = null;
    switch (row.document_type) {
      case 'INVOICE':
        element = invoiceRef.current;
        break;
      case 'FINAL_BILL':
        element = finalBillRef.current;
        break;
      case 'DISCHARGE_SUMMARY':
        element = wardDischargeRef.current;
        break;
      case 'GENERAL_DISCHARGE_SUMMARY':
        element = wardDischargeRef.current;
        break;
      default:
        showSnackbar({
          kind: 'warning',
          title: 'Generate not available',
          subtitle: `No system generator for ${row.document_type}. Please add a file.`,
        });
        return;
    }

    if (!element) {
      showSnackbar({
        kind: 'error',
        title: 'Generate failed',
        subtitle: 'Document template is not ready. Try again in a moment.',
      });
      return;
    }

    // A document can say it has nothing to attach (no discharge summary saved for this admission).
    if (element.dataset.pdfUnavailable) {
      showSnackbar({ kind: 'warning', title: 'Generate not available', subtitle: element.dataset.pdfUnavailable });
      return;
    }

    updateRow(row.id, { generating: true });
    try {
      await new Promise((r) => setTimeout(r, 300));
      const pdfBlob =
        element.dataset.pdfLayout === PAGED_PDF_LAYOUT
          ? (await renderElementToPdf(element)).output('blob')
          : await generatePdfFromElement(element);
      const file = new File([pdfBlob], `${row.document_type.toLowerCase()}.pdf`, { type: 'application/pdf' });
      onChange((prev) =>
        prev.map((r) => {
          if (r.id !== row.id) return r;
          if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
          return {
            ...r,
            file,
            previewUrl: URL.createObjectURL(file),
            source: 'generate' as const,
            document_title: `${row.document_type} (generated)`,
            generating: false,
          };
        }),
      );
      showSnackbar({
        kind: 'success',
        title: `${row.document_type} generated`,
        subtitle: 'It will be sent with Submit preauth.',
      });
    } catch (e: any) {
      updateRow(row.id, { generating: false });
      showSnackbar({
        kind: 'error',
        title: 'Generate failed',
        subtitle: String(e?.message ?? e),
      });
    }
  };

  const addOptional = (document_type: string) => {
    onChange((prev) => {
      if (prev.some((a) => a.document_type === document_type)) {
        return prev;
      }
      return [
        ...prev,
        {
          id: crypto.randomUUID(),
          document_type,
          document_title: document_type.replace(/_/g, ' '),
          required: false,
        },
      ];
    });
    setDocTypeToAdd(null);
  };

  const removeOptional = (id: string) => {
    onChange((prev) => {
      const row = prev.find((r) => r.id === id);
      if (!row || row.required) return prev;
      if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
      return prev.filter((r) => r.id !== id);
    });
  };

  const readyCount = attachments.filter((a) => a.file).length;

  return (
    <>
      <section className={styles.section}>
        <div className={up.listHeader}>
          <h5>Attachments</h5>
          <Tag size="sm" type={attachments.length > 0 && readyCount === attachments.length ? 'green' : 'gray'}>
            {readyCount}/{attachments.length} ready
          </Tag>
        </div>
        <p className={styles.muted}>
          The documents SHA needs to review this preauth. They are sent with <strong>Submit preauth</strong>.
        </p>

        <ul className={up.docs}>
          {attachments.map((row) => {
            const status = statusOf(row, Boolean(showErrors));
            const canGenerate = GENERATABLE_DOC_TYPES.has(row.document_type);
            return (
              <li
                key={row.id}
                className={`${up.docRow} ${status.tone === 'error' ? styles.docRowError : ''}`}
                aria-invalid={status.tone === 'error' || undefined}
              >
                <span className={`${up.docIcon} ${up[`icon-${status.tone}`]}`}>
                  {status.tone === 'done' ? <CheckmarkFilled size={18} /> : <Document size={18} />}
                </span>

                <div className={up.docText}>
                  <span className={up.docTitle}>
                    <span className={up.docName}>{humanizeDocType(row.document_type)}</span>
                    <Tag size="sm" type={TAG_TYPE[status.tone]} className={up.docTag}>
                      {status.tag}
                    </Tag>
                  </span>
                  <span className={`${up.docHint} ${status.tone === 'error' ? up.hintError : ''}`}>{status.hint}</span>
                </div>

                <div className={up.docActions}>
                  {row.file && row.previewUrl ? (
                    <>
                      <Button
                        kind="ghost"
                        size="xs"
                        renderIcon={View}
                        className={`${up.btnCompact} ${up.btnPreview}`}
                        disabled={disabled}
                        onClick={() => {
                          setPreviewUrl(row.previewUrl);
                          setPreviewTitle(row.document_title || humanizeDocType(row.document_type));
                          setPreviewOpen(true);
                        }}
                      >
                        View
                      </Button>
                      <Button
                        kind="danger--ghost"
                        size="xs"
                        renderIcon={TrashCan}
                        className={up.btnCompact}
                        disabled={disabled}
                        onClick={() => clearRowFile(row.id)}
                      >
                        Remove
                      </Button>
                      {/* A generated document is made again; an uploaded one is swapped for another file */}
                      {row.source === 'generate' && canGenerate ? (
                        <Button
                          kind="ghost"
                          size="xs"
                          renderIcon={Renew}
                          className={`${up.btnCompact} ${up.btnPreview}`}
                          disabled={disabled || row.generating}
                          onClick={() => handleGenerate(row)}
                        >
                          {row.generating ? 'Generating…' : 'Regenerate'}
                        </Button>
                      ) : (
                        <Button
                          kind="ghost"
                          size="xs"
                          renderIcon={Renew}
                          className={`${up.btnCompact} ${up.btnPreview}`}
                          disabled={disabled}
                          onClick={() => fileInputRefs.current[row.id]?.click()}
                        >
                          Change file
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      {canGenerate ? (
                        <Button
                          kind="tertiary"
                          size="xs"
                          disabled={disabled || row.generating}
                          onClick={() => handleGenerate(row)}
                        >
                          {row.generating ? <InlineLoading description="Generating…" /> : 'Generate'}
                        </Button>
                      ) : null}
                      <Button
                        kind="tertiary"
                        size="xs"
                        renderIcon={DocumentAdd}
                        disabled={disabled || row.generating}
                        onClick={() => fileInputRefs.current[row.id]?.click()}
                      >
                        Choose file
                      </Button>
                    </>
                  )}
                  {!row.required ? (
                    <Button
                      kind="ghost"
                      size="xs"
                      hasIconOnly
                      renderIcon={TrashCan}
                      iconDescription="Remove this document type"
                      tooltipPosition="left"
                      disabled={disabled}
                      onClick={() => removeOptional(row.id)}
                    />
                  ) : null}

                  <input
                    ref={(el) => {
                      fileInputRefs.current[row.id] = el;
                    }}
                    type="file"
                    hidden
                    accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                    disabled={disabled}
                    onChange={(e) => {
                      handlePickFile(row.id, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>

        {addableDocTypes.length > 0 ? (
          <Dropdown
            size="sm"
            key={`add-doc-${attachments.length}-${addableDocTypes.join('|')}`}
            id="add-optional-doc"
            titleText="Add optional document type"
            label="Select"
            items={addableDocTypes}
            selectedItem={docTypeToAdd}
            disabled={disabled}
            onChange={({ selectedItem }) => {
              if (selectedItem) addOptional(selectedItem);
            }}
          />
        ) : (
          <p className={styles.muted}>All available document types have been added.</p>
        )}
      </section>

      <DetailsModal
        open={previewOpen}
        label="Document preview"
        title={previewTitle || 'Document'}
        documentPreview
        onClose={() => setPreviewOpen(false)}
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
        {previewUrl ? <iframe src={previewUrl} title="Document preview" className={styles.previewFrame} /> : null}
      </DetailsModal>

      <div className={styles.offscreenTemplates} aria-hidden>
        <InvoiceComponent ref={invoiceRef} bill={billItem} />
        <FinalBillComponent ref={finalBillRef} bill={billItem} />
        {patientUuid ? (
          <WardDischargeSummary ref={wardDischargeRef} patientUuid={patientUuid} visitDate={visitDate} />
        ) : null}
      </div>
    </>
  );
};

export default PreauthAttachments;
