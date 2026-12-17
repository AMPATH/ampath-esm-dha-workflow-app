import React, { useEffect, useRef, useState } from 'react';
import {
  showSnackbar,
  useConfig,
  useSession,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { ApplicableDocumentType, type ClaimAttachment, type VisitIntervention } from '../../types';
import { latestClaimAttachment } from '../../../v3/claim-visits/claim-intervention-details/required-documents';
import { useDeathNotification } from './death-notification.resource';

import styles from './generate-attachments.scss';
import { Button, Tag } from '@carbon/react';
import { Launch } from '@carbon/react/icons';
import { useTranslation } from 'react-i18next';
import { type GeneratedDocument } from './type';
import { type VisitSummaryResponse } from '../../../v3/patient-bill-details/attachments/type';
import {
  CheckmarkFilled,
  CloudUpload,
  DocumentPdf,
  Renew,
  TrashCan,
  View,
  WarningAltFilled,
} from '@carbon/react/icons';
import DetailsModal from '../../../v3/shared/details-modal.component';
import InvoiceComponent from './invoice.component';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { sendClaimAttachment } from '../../../../../registry/hie.resource';
import FinalBillComponent from './final-bill.component';
import CaseSummary from '../../../v3/patient-bill-details/attachments/case-summary/case-summary';
import DialysisChart from '../../../v3/patient-bill-details/attachments/dialysis/dialysis-chart';
// The ward discharge summary (admissions) replaces the old general discharge summary attachment.
import GeneralDischargeSummary, {
  PAGED_PDF_LAYOUT,
} from '../../../../../admissions/ward-discharge/discharge-summary-attachment.component';
import { renderElementToPdf } from '../../../../../shared/utils/download-element-as-pdf';
import { dischargeSummaryEncounterTypes } from '../../../../../admissions/ward-discharge/ward-discharge.resource';
import { type ConfigObject } from '../../../../../config-schema';
import LabOrdersComponent from '../../../v3/patient-bill-details/attachments/lab-results/lab-orders.component';
import ProformaInvoiceComponent from '../../../v3/patient-bill-details/attachments/proforma-invoice/proforma-invoice.component';
import UltrasoundReport from '../../../v3/patient-bill-details/attachments/ultrasound-report/utlrasound-report.component';
import DeathNotification from './death-notification.component';
import { fetchCaseSummary } from '../../../../billing-claims.resource';
import { WorkspaceFrame } from '../../../../../shared/ui/workspace-footer/workspace-footer.component';
import { CASE_SUMMARY_SOURCED, checkDocumentReadiness } from './document-readiness';

// The parts of the case summary the documents are built from. Compared on their own,
// not the whole response, so a field that changes on every request (a timestamp, say)
// can't make every attempt look like an update.
const documentSourceOf = (summary: VisitSummaryResponse | null | undefined): string | null =>
  summary
    ? JSON.stringify([summary.soapNote, summary.clinicalNotes, summary.inpatientDetails, summary.labOrders])
    : null;

// "DIALYSIS_CHART" -> "Dialysis chart"
const humanizeDocName = (name: string): string => {
  const spaced = name.replace(/_/g, ' ').trim().toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

interface GenerateAttachmentsProps {
  claimInterventions: VisitIntervention;
  bill: any;
  consentToken: string;
  patientUuid: string;
  billingDate: string;
  /** Called after each document the claim accepts, so the caller can refresh. */
  onAttached?: () => void;
  /** What the claim already holds, so those documents show as attached and can be changed. */
  claimAttachments?: ClaimAttachment[];
}

const GenerateAttachments: React.FC<Workspace2DefinitionProps<GenerateAttachmentsProps>> = ({
  closeWorkspace,
  workspaceProps,
}) => {
  const { claimInterventions, bill, consentToken, patientUuid, billingDate, onAttached, claimAttachments } =
    workspaceProps ?? ({} as GenerateAttachmentsProps);
  const { t } = useTranslation();
  const {
    patient: deathNotificationPatient,
    encounter: deathNotificationEncounter,
    isLoading: isLoadingDeathNotification,
  } = useDeathNotification(patientUuid);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTitle, setPreviewTitle] = useState('');
  const [generatingDocumentId, setGeneratingDocumentId] = useState<string | null>(null);
  const [uploadingDocumentId, setUploadingDocumentId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<GeneratedDocument[]>(() => {
    const uploadOnlyDocumentTypes = new Set([
      ApplicableDocumentType.CLAIM_FORM,
      ApplicableDocumentType.BIRTH_NOTIFICATION,
    ]);
    const uniqueDocumentTypes = [
      ...new Set(
        (claimInterventions?.applicable_document_types ?? []).filter(
          (documentType) => !uploadOnlyDocumentTypes.has(documentType.trim().toUpperCase() as ApplicableDocumentType),
        ),
      ),
    ];

    return uniqueDocumentTypes.map((documentType) => ({
      id: crypto.randomUUID(),
      name: documentType,
      generated: false,
      uploaded: false,
    }));
  });
  const session = useSession();
  const { wardDischarge } = useConfig<ConfigObject>();
  const locationUuid = session?.sessionLocation?.uuid;

  // Documents sent from this drawer: on the claim now, though the claim data is from when it opened.
  const [sentHere, setSentHere] = useState<Set<string>>(() => new Set());
  /** The copy the claim holds now; uploading a new one changes (replaces) it. */
  const onClaim = (name: string) =>
    claimInterventions
      ? latestClaimAttachment(claimAttachments, claimInterventions.intervention_code, name)
      : undefined;
  const alreadyOnClaim = (name: string) => Boolean(onClaim(name)) || sentHere.has(name);

  // Why a document could not be generated, by document id, shown under its name.
  const [blockedReasons, setBlockedReasons] = useState<Record<string, string>>({});
  // Bumped to remount the hidden generators so they load the record again. They fetch
  // only when they mount, so after a form is filled in they still hold the empty copy.
  const [sourceKey, setSourceKey] = useState(0);
  // The case summary the mounted generators were loaded with, to tell when it has changed.
  const loadedCaseSummary = useRef<string | null>(null);
  // Documents whose last check failed: when one passes, its generator must reload first.
  const failedDocuments = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!locationUuid || !patientUuid) {
      return;
    }
    let cancelled = false;
    fetchCaseSummary(locationUuid, patientUuid)
      .then((summary) => {
        if (!cancelled) {
          loadedCaseSummary.current = documentSourceOf(summary);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [locationUuid, patientUuid, sourceKey]);

  const invoiceRef = useRef<HTMLDivElement>(null);
  const finalBillRef = useRef<HTMLDivElement>(null);
  const dialysisRef = useRef<HTMLDivElement>(null);
  const caseSummaryRef = useRef<HTMLDivElement>(null);
  const generalDischargeSummary = useRef<HTMLDivElement>(null);
  const labResultsRef = useRef<HTMLDivElement>(null);
  const proformaInvoiceRef = useRef<HTMLDivElement>(null);
  const ultrasoundReportRef = useRef<HTMLDivElement>(null);
  const deathNotificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!deathNotificationEncounter) {
      return;
    }

    setDocuments((previous) =>
      previous.some((document) => document.name.trim().toUpperCase() === ApplicableDocumentType.DEATH_NOTICE)
        ? previous
        : [
            ...previous,
            {
              id: crypto.randomUUID(),
              name: ApplicableDocumentType.DEATH_NOTICE,
              generated: false,
              uploaded: false,
            },
          ],
    );
  }, [deathNotificationEncounter]);

  if (!claimInterventions) return null;

  // The page is cut into A4 slices at fixed heights. A document can mark its sections with
  // data-pdf-block; a marked section that would straddle a cut is pushed down to start the next page.
  const keepBlocksOnOnePage = (element: HTMLElement): (() => void) => {
    const blocks = Array.from(element.querySelectorAll<HTMLElement>('[data-pdf-block]'));
    if (!blocks.length) return () => undefined;
    const pageHeightPx = (element.offsetWidth * 297) / 210;
    const original = blocks.map((b) => b.style.marginTop);
    for (const block of blocks) {
      const top = block.getBoundingClientRect().top - element.getBoundingClientRect().top;
      const height = block.offsetHeight;
      const offsetInPage = top % pageHeightPx;
      if (height < pageHeightPx && offsetInPage + height > pageHeightPx) {
        const push = pageHeightPx - offsetInPage + 24;
        block.style.marginTop = `${parseFloat(getComputedStyle(block).marginTop) + push}px`;
      }
    }
    return () => blocks.forEach((b, i) => (b.style.marginTop = original[i]));
  };

  const generatePdf = async (element: HTMLElement): Promise<Blob> => {
    const restore = keepBlocksOnOnePage(element);
    let canvas: HTMLCanvasElement;
    try {
      canvas = await html2canvas(element, {
        scale: 2,
        backgroundColor: '#ffffff',
      });
    } finally {
      restore();
    }

    const imgData = canvas.toDataURL('image/png');

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);

    let remainingHeight = imgHeight - pageHeight;
    let position = -pageHeight;

    while (remainingHeight > 0) {
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      remainingHeight -= pageHeight;
      position -= pageHeight;
    }

    return pdf.output('blob');
  };

  const handleSubmit = async (document: GeneratedDocument) => {
    if (!document.file) {
      return;
    }

    try {
      const response = await sendClaimAttachment(
        consentToken,
        document.name,
        claimInterventions.intervention_code,
        document.file,
        locationUuid!,
      );

      if (response.error) {
        showSnackbar({
          kind: 'error',
          title: 'Error Uploading Attachment',
          subtitle: response.message,
        });

        return;
      }

      const replaced = alreadyOnClaim(document.name);
      setSentHere((previous) => new Set(previous).add(document.name));
      showSnackbar({
        kind: 'success',
        title: `${humanizeDocName(document.name)} ${replaced ? 'changed' : 'uploaded'}`,
        subtitle: replaced ? 'The claim now has the new copy.' : 'It is now attached to the claim.',
      });
      onAttached?.();
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === document.id
            ? {
                ...d,
                uploaded: true,
                replaced,
              }
            : d,
        ),
      );
    } catch (err) {
      console.error(err);
    }
  };

  const handleDiscard = () => {
    closeWorkspace();
  };

  const deleteDocument = (id: string) => {
    setDocuments((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;

        if (d.url) {
          URL.revokeObjectURL(d.url);
        }

        return {
          ...d,
          generated: false,
          uploaded: false,
          file: undefined,
          url: undefined,
        };
      }),
    );
  };

  const elementFor = (name: string): HTMLDivElement | null | undefined => {
    switch (name) {
      case 'INVOICE':
        return invoiceRef.current;
      case 'FINAL_BILL':
        return finalBillRef.current;
      case 'DISCHARGE_SUMMARY':
        // Birth claims too: the summary covers the ward and maternity discharge forms.
        return generalDischargeSummary.current;
      case 'MEDICAL_REPORT':
      case 'CASE_SUMMARY':
        return caseSummaryRef.current;
      case 'DIALYSIS_CHART':
        return dialysisRef.current;
      case 'GENERAL_DISCHARGE_SUMMARY':
        return generalDischargeSummary.current;
      case 'LAB_RESULTS':
        return labResultsRef.current;
      case 'PROFORMA_INVOICE':
        return proformaInvoiceRef.current;
      case 'ULTRASOUND_REPORT':
        return ultrasoundReportRef.current;
      case ApplicableDocumentType.DEATH_NOTICE:
        return deathNotificationRef.current;
      default:
        return undefined; // no generator for this type
    }
  };

  const setBlocked = (id: string, reason?: string) =>
    setBlockedReasons((prev) => {
      const next = { ...prev };
      if (reason) {
        next[id] = reason;
      } else {
        delete next[id];
      }
      return next;
    });

  const generateDocument = async (document: GeneratedDocument) => {
    const name = document.name.trim().toUpperCase();
    const element = elementFor(name);
    if (element === undefined) {
      showSnackbar({
        kind: 'error',
        title: 'Error Generating Attachment',
        subtitle: `No generator implemented for ${document.name}. Kindly use the upload button to upload it instead`,
      });
      return;
    }

    setGeneratingDocumentId(document.id);
    try {
      // Refuse to make a blank document: check the record it is built from first, fresh
      // on every attempt so a form filled in meanwhile is seen.
      const usesCaseSummary = CASE_SUMMARY_SOURCED.has(name);
      const freshSummary =
        usesCaseSummary && locationUuid && patientUuid
          ? await fetchCaseSummary(locationUuid, patientUuid).catch(() => null)
          : null;
      const readiness = await checkDocumentReadiness(
        name,
        {
          locationUuid,
          patientUuid,
          bill,
          wardDischarge: { encounterTypeUuids: dischargeSummaryEncounterTypes(wardDischarge), visitDate: billingDate },
        },
        async () => freshSummary,
      );
      if (readiness.ready === false) {
        failedDocuments.current.add(name);
        setBlocked(document.id, readiness.reason);
        showSnackbar({
          kind: 'warning',
          title: `${humanizeDocName(document.name)} has not been filled`,
          subtitle: readiness.reason,
        });
        return;
      }
      setBlocked(document.id);

      // The record has changed since the generators loaded it (or this document was
      // empty last time): reload them before capturing, or the PDF shows the old copy.
      const freshJson = documentSourceOf(freshSummary);
      const summaryChanged =
        freshJson !== null && loadedCaseSummary.current !== null && freshJson !== loadedCaseSummary.current;
      if (failedDocuments.current.has(name) || summaryChanged) {
        failedDocuments.current.delete(name);
        loadedCaseSummary.current = freshJson;
        setSourceKey((key) => key + 1);
        showSnackbar({
          kind: 'info',
          title: `${humanizeDocName(document.name)} is now filled`,
          subtitle: 'Loading the latest record. Click Generate again in a moment.',
        });
        return;
      }

      if (!element) {
        console.error('PDF element not found');
        return;
      }

      // The record is there but the hidden document has not loaded it yet (still loading, or
      // loaded before the form was filled in): reload it rather than attach an empty page.
      if (element.dataset.pdfUnavailable) {
        failedDocuments.current.delete(name);
        setSourceKey((key) => key + 1);
        showSnackbar({
          kind: 'info',
          title: `Loading ${humanizeDocName(document.name).toLowerCase()}`,
          subtitle: 'Loading the latest record. Click Generate again in a moment.',
        });
        return;
      }

      // Documents marked for it get page breaks between sections, a repeated patient strip and page numbers.
      const pdfBlob =
        element.dataset.pdfLayout === PAGED_PDF_LAYOUT
          ? (await renderElementToPdf(element)).output('blob')
          : await generatePdf(element);
      const url = URL.createObjectURL(pdfBlob);
      const file = new File([pdfBlob], `${document.name}.pdf`, {
        type: 'application/pdf',
      });

      setDocuments((prev) =>
        prev.map((d) =>
          d.id === document.id
            ? {
                ...d,
                generated: true,
                uploaded: false,
                file,
                url,
              }
            : d,
        ),
      );
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: `Could not generate ${humanizeDocName(document.name)}`,
        subtitle: error instanceof Error ? error.message : 'Please try again or contact support.',
      });
    } finally {
      setGeneratingDocumentId(null);
    }
  };

  const uploadDocument = async (document: GeneratedDocument) => {
    setUploadingDocumentId(document.id);
    try {
      await handleSubmit(document);
    } finally {
      setUploadingDocumentId(null);
    }
  };

  const uploadedCount = documents.filter((d) => d.uploaded || alreadyOnClaim(d.name)).length;
  const isDeathNoticeUnavailable = (document: GeneratedDocument) =>
    document.name === ApplicableDocumentType.DEATH_NOTICE &&
    (isLoadingDeathNotification || !deathNotificationPatient || !deathNotificationEncounter);

  type Tone = 'neutral' | 'error' | 'ready' | 'done';
  /**
   * Where a document stands: a one- or two-word tag beside its name, and a plain sentence
   * under it saying what that means or what to do next.
   */
  const statusOf = (document: GeneratedDocument): { tone: Tone; tag: string; hint: string } => {
    if (document.uploaded) {
      return document.replaced
        ? { tone: 'done', tag: 'Changed', hint: 'The new copy replaced the earlier one on the claim.' }
        : { tone: 'done', tag: 'Uploaded', hint: 'Attached to the claim.' };
    }
    if (document.generated) {
      return alreadyOnClaim(document.name)
        ? {
            tone: 'ready',
            tag: 'Ready',
            hint: 'Check it with Preview, then click Replace to swap it for the copy on the claim.',
          }
        : { tone: 'ready', tag: 'Ready', hint: 'Check it with Preview, then upload it to the claim.' };
    }
    if (blockedReasons[document.id]) {
      return { tone: 'error', tag: 'Not filled', hint: blockedReasons[document.id] };
    }
    if (alreadyOnClaim(document.name)) {
      return elementFor(document.name.trim().toUpperCase()) === undefined
        ? { tone: 'done', tag: 'Attached', hint: 'Uploaded file. To change it, use Change uploaded file.' }
        : { tone: 'done', tag: 'Attached', hint: 'On the claim. Wrong or outdated? Regenerate it to replace it.' };
    }
    if (elementFor(document.name.trim().toUpperCase()) === undefined) {
      return { tone: 'neutral', tag: 'Upload only', hint: 'This one is not made from the EMR. Upload a copy instead.' };
    }
    if (isDeathNoticeUnavailable(document) && !isLoadingDeathNotification) {
      return { tone: 'neutral', tag: 'Not available', hint: 'The death notification form was not found.' };
    }
    return { tone: 'neutral', tag: 'To do', hint: 'Made from the patient record when you click Generate.' };
  };

  const TAG_TYPE: Record<Tone, 'gray' | 'red' | 'blue' | 'green'> = {
    neutral: 'gray',
    error: 'red',
    ready: 'blue',
    done: 'green',
  };

  return (
    <Workspace2 title={t('generateAttachments', 'Generate Attachments')}>
      <>
        <WorkspaceFrame onClose={handleDiscard} closeLabel={t('close', 'Close')}>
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
              <span className={styles.eyebrow}>Documents from the EMR</span>
              <Tag size="sm" type={documents.length > 0 && uploadedCount === documents.length ? 'green' : 'gray'}>
                {uploadedCount}/{documents.length} attached
              </Tag>
            </div>

            {documents.length === 0 ? (
              <p className={styles.empty}>No documents for this intervention can be generated from the EMR.</p>
            ) : (
              <ul className={styles.docs}>
                {documents.map((document) => {
                  const status = statusOf(document);
                  const generating = generatingDocumentId === document.id;
                  const uploading = uploadingDocumentId === document.id;
                  const canGenerate = elementFor(document.name.trim().toUpperCase()) !== undefined;
                  return (
                    <li key={document.id} className={`${styles.docRow} ${styles[`row-${status.tone}`]}`}>
                      <span className={`${styles.docIcon} ${styles[`icon-${status.tone}`]}`}>
                        {status.tone === 'done' ? (
                          <CheckmarkFilled size={18} />
                        ) : status.tone === 'error' ? (
                          <WarningAltFilled size={18} />
                        ) : (
                          <DocumentPdf size={18} />
                        )}
                      </span>

                      <div className={styles.docText}>
                        <span className={styles.docTitle}>
                          <span className={styles.docName}>{humanizeDocName(document.name)}</span>
                          <Tag size="sm" type={TAG_TYPE[status.tone]} className={styles.docTag}>
                            {status.tag}
                          </Tag>
                        </span>
                        <span className={`${styles.docHint} ${status.tone === 'error' ? styles.hintError : ''}`}>
                          {status.hint}
                        </span>
                      </div>

                      {/* Small, worded buttons on the right: one filled button for the next
                          step, the rest as plain text so the row stays light. */}
                      <div className={styles.docActions}>
                        {document.generated ? (
                          <Button
                            kind="ghost"
                            size="xs"
                            renderIcon={View}
                            className={`${styles.btnCompact} ${styles.btnPreview}`}
                            onClick={() => {
                              setPreviewUrl(document.url);
                              setPreviewTitle(humanizeDocName(document.name));
                              setPreviewOpen(true);
                            }}
                          >
                            Preview
                          </Button>
                        ) : null}
                        {document.generated && !document.uploaded ? (
                          <>
                            <Button
                              kind="danger--ghost"
                              size="xs"
                              renderIcon={TrashCan}
                              className={styles.btnCompact}
                              disabled={uploading}
                              onClick={() => deleteDocument(document.id)}
                            >
                              Remove
                            </Button>
                            <Button
                              kind="primary"
                              size="xs"
                              renderIcon={CloudUpload}
                              className={styles.btnUpload}
                              disabled={uploading}
                              onClick={() => uploadDocument(document)}
                            >
                              {uploading ? 'Uploading…' : alreadyOnClaim(document.name) ? 'Replace' : 'Upload'}
                            </Button>
                          </>
                        ) : null}
                        {!document.generated && !document.uploaded && onClaim(document.name)?.data ? (
                          <Button
                            kind="ghost"
                            size="xs"
                            renderIcon={View}
                            className={`${styles.btnCompact} ${styles.btnPreview}`}
                            onClick={() => {
                              setPreviewUrl(onClaim(document.name)?.data);
                              setPreviewTitle(`${humanizeDocName(document.name)} (on the claim)`);
                              setPreviewOpen(true);
                            }}
                          >
                            View
                          </Button>
                        ) : null}
                        {!document.generated && canGenerate ? (
                          <Button
                            kind="tertiary"
                            size="xs"
                            renderIcon={Renew}
                            onClick={() => generateDocument(document)}
                            disabled={generatingDocumentId !== null || isDeathNoticeUnavailable(document)}
                          >
                            {isLoadingDeathNotification && document.name === ApplicableDocumentType.DEATH_NOTICE
                              ? 'Loading…'
                              : generating
                                ? 'Checking…'
                                : status.tone === 'error'
                                  ? 'Try again'
                                  : alreadyOnClaim(document.name)
                                    ? 'Regenerate'
                                    : 'Generate'}
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </WorkspaceFrame>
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
          {previewUrl && <iframe src={previewUrl} title="Document preview" className={styles.previewFrame} />}
        </DetailsModal>
        <div
          key={sourceKey}
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            opacity: 0,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <InvoiceComponent ref={invoiceRef} bill={bill} patientUuid={patientUuid} />

          <FinalBillComponent ref={finalBillRef} bill={bill} />
          <CaseSummary ref={caseSummaryRef} patientUuid={patientUuid} billingDate={billingDate} />
          <DialysisChart ref={dialysisRef} patientUuid={patientUuid} />
          <GeneralDischargeSummary ref={generalDischargeSummary} patientUuid={patientUuid} visitDate={billingDate} />
          <LabOrdersComponent ref={labResultsRef} patientUuid={patientUuid} billingDate={billingDate} />
          <ProformaInvoiceComponent ref={proformaInvoiceRef} patientUuid={patientUuid} />
          <UltrasoundReport ref={ultrasoundReportRef} patientUuid={patientUuid} />
          {deathNotificationPatient && deathNotificationEncounter && (
            <DeathNotification
              ref={deathNotificationRef}
              patient={deathNotificationPatient}
              encounter={deathNotificationEncounter}
            />
          )}
        </div>
      </>
    </Workspace2>
  );
};

export default GenerateAttachments;
