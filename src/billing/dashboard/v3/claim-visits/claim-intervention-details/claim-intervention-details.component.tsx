import React, { useState } from 'react';
import { type ClaimAttachment, type PatientFacilityBillDetails, type VisitIntervention } from '../../types';
import {
  MenuButton,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  InlineLoading,
  SkeletonPlaceholder,
  SkeletonText,
} from '@carbon/react';
import { CheckmarkFilled, ErrorFilled, Locked, Time, WarningAltFilled } from '@carbon/react/icons';
import { showSnackbar, useSession } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { launchWorkspaceReturningToCurrent } from '../../../../../shared/utils/workspace-window';
import { useInvalidateProviderClaimPreview } from '../../../../billing-claims.resource';
import { attachmentPreauthGate, requiredDocumentsFor } from './required-documents';
import AttachmentPreviewModal from '../claim-documents/attachment-preview.modal';
import styles from './claim-intervention-details.component.scss';
import RetireInterventionModal from '../modal/retire-intervention/retire-intervention.modal';
import { formatKes, humanize } from '../../../v2/shared/table-format';

import { invalidatePreauthPreview, parseDocTypes, readSpecialtyFlags } from '../../../v2/preauth/preauth.resource';
import { resolvePatientUuidFromCr } from '../../preauth/preauth.resource';
import {
  extractPreauthStatusForIntervention,
  interventionHasBlockingPreauth,
  interventionHasFailedPreauth,
  usePreauthPreview,
} from '../../../../../claims/claims.resource';

interface claimInterventionDetailsProps {
  claimInterventions: VisitIntervention[];
  patientBillDetails?: PatientFacilityBillDetails;
  memberNumber?: string;
  consentToken: string;
  visitUuid: string;
  canSwitchIntervention?: boolean;
  onSwitchSuccess?: () => void;
  billingDate: string;
  hasDeathReportingFormEncounter?: boolean;
  lineItems?: PatientFacilityBillDetails[];
  /** Attachments already on the claim, to tell attached documents from missing ones. */
  claimAttachments?: ClaimAttachment[];
  /** Whether the claim still takes documents (draft, or sent back for documents). */
  canEditDocuments?: boolean;
}

const isActiveIntervention = (iv: VisitIntervention) => (iv.workflow_state ?? '').toUpperCase() === 'ACTIVE';

const ClaimInterventionDetails: React.FC<claimInterventionDetailsProps> = ({
  claimInterventions,
  patientBillDetails,
  memberNumber,
  consentToken,
  visitUuid,
  canSwitchIntervention = false,
  onSwitchSuccess,
  billingDate,
  hasDeathReportingFormEncounter,
  lineItems,
  claimAttachments = [],
  canEditDocuments = false,
}) => {
  const { t } = useTranslation();
  const session = useSession();
  // The intervention whose preauth form is being opened: its button shows "Opening…" meanwhile
  const [openingPreauthFor, setOpeningPreauthFor] = useState<string | null>(null);

  const [preview, setPreview] = useState<{ attachments: ClaimAttachment[]; index: number } | null>(null);
  const [retiringIntervention, setRetiringIntervention] = useState<VisitIntervention | null>(null);
  const invalidateProviderClaimPreview = useInvalidateProviderClaimPreview();
  const locationUuid = session?.sessionLocation?.uuid;
  const {
    preview: preauthPreview,
    isLoading: preauthLoading,
    error: preauthError,
  } = usePreauthPreview(consentToken, locationUuid);

  /** An intervention needing a preauth takes documents only once that preauth is approved. */
  const preauthGateFor = (intervention: VisitIntervention) =>
    attachmentPreauthGate(
      intervention.needs_preauth,
      extractPreauthStatusForIntervention(preauthPreview, intervention.intervention_code),
      { loading: preauthLoading && !preauthPreview, checkFailed: Boolean(preauthError) },
    );

  if (!claimInterventions || claimInterventions.length === 0) {
    return <>No Intervention data</>;
  }

  const handleAddAttachment = (ci: any) => {
    launchWorkspaceReturningToCurrent('upload-intervention-attachments-workspace', {
      consentToken: consentToken,
      claimInterventions: ci,
      bill: lineItems,
      claimAttachments,
      onAttached: invalidateProviderClaimPreview,
      onRegenerate: () => handleGenerateAttachment(ci),
    });
  };

  const handleGenerateAttachment = (ci: any) => {
    launchWorkspaceReturningToCurrent('generate-intervention-attachments-workspace', {
      consentToken: consentToken,
      claimInterventions: ci,
      bill: lineItems,
      patientUuid: patientBillDetails?.patient_uuid,
      billingDate: billingDate,
      claimAttachments,
      onAttached: invalidateProviderClaimPreview,
    });
  };

  const canActOnIntervention = (intervention: VisitIntervention) =>
    canSwitchIntervention && isActiveIntervention(intervention);

  const hasBlockingPreauth = (intervention: VisitIntervention) =>
    interventionHasBlockingPreauth(preauthPreview, intervention.intervention_code);

  /** Switch stays locked while a non-resubmittable preauth is in flight / finalised. */
  const canSwitchFor = (intervention: VisitIntervention) =>
    canActOnIntervention(intervention) && !hasBlockingPreauth(intervention);

  const canRaisePreauthFor = (intervention: VisitIntervention) => {
    return (
      canActOnIntervention(intervention) && Boolean(intervention.needs_preauth) && !hasBlockingPreauth(intervention)
    );
  };

  const isResubmitPreauth = (intervention: VisitIntervention) =>
    interventionHasFailedPreauth(preauthPreview, intervention.intervention_code);

  const raisePreauthLabel = (intervention: VisitIntervention) =>
    isResubmitPreauth(intervention) ? 'Resubmit preauth' : 'Raise preauth';

  const handleSwitchIntervention = (intervention: VisitIntervention) => {
    if (!canSwitchFor(intervention)) {
      return;
    }
    launchWorkspaceReturningToCurrent('switch-intervention-workspace', {
      consentToken: consentToken,
      currentInterventions: [intervention],
      patientId: patientBillDetails?.cr_no,
      patientUuid: patientBillDetails?.patient_uuid,
      visitUuid: visitUuid,
      billDate: patientBillDetails?.bill_date,
      onSwitchSuccess: () => {
        onSwitchSuccess?.();
      },
    });
  };

  const handleRaisePreauth = async (intervention: VisitIntervention) => {
    if (!canSwitchIntervention || openingPreauthFor) {
      return;
    }
    setOpeningPreauthFor(intervention.intervention_code);
    try {
      await openPreauthForm(intervention);
    } finally {
      setOpeningPreauthFor(null);
    }
  };

  const openPreauthForm = async (intervention: VisitIntervention) => {
    if (!consentToken) {
      showSnackbar({
        kind: 'error',
        title: 'No claim token',
        subtitle: 'This claim visit has no consent token.',
      });
      return;
    }
    if (!canRaisePreauthFor(intervention)) {
      return;
    }

    const crNo = (memberNumber || patientBillDetails?.cr_no || '').trim();
    let patientUuid = (patientBillDetails?.patient_uuid || '').trim();
    if (!patientUuid && crNo) {
      patientUuid = await resolvePatientUuidFromCr(crNo);
    }

    // Prefer SHA required/applicable preauth docs (same as elective). Do not use claim
    // applicable_document_types — those are claim-attachment types, not preauth requirements.
    const requiredDocs = parseDocTypes(
      Array.isArray(intervention.required_preauth_document_types)
        ? (intervention.required_preauth_document_types as string[]).join(',')
        : (intervention.required_preauth_document_types as string | null | undefined),
    );
    const applicableDocs = parseDocTypes(
      Array.isArray(intervention.optional_preauth_document_types)
        ? (intervention.optional_preauth_document_types as string[]).join(',')
        : (intervention.optional_preauth_document_types as string | null | undefined),
    );

    // SHA's current document list is fetched by the form itself once open (with a skeleton
    // meanwhile), so the form opens straight away with the list saved on the visit.

    // Fresh raise and failure-state resubmit both reopen the same preauth form.
    launchWorkspaceReturningToCurrent('preauth-form-workspace', {
      consentToken,
      patientUuid,
      locationUuid,
      billItem: {
        intervention_code: intervention.intervention_code,
        patient_uuid: patientUuid,
        patient_name: patientBillDetails?.patient_name,
        cr_no: crNo,
        billable_service: intervention.intervention_name,
        item_price: Number(intervention.keph_level_tarrif) || patientBillDetails?.item_price || 0,
        item_quantity: patientBillDetails?.item_quantity ?? 1,
        consent_token: consentToken,
      },
      intervention: {
        code: intervention.intervention_code,
        name: intervention.intervention_name,
        ...readSpecialtyFlags(intervention),
        requiredPreauthDocumentTypes: requiredDocs,
        applicableDocumentTypes: applicableDocs,
      },
      onSuccess: async () => {
        await invalidatePreauthPreview(consentToken, locationUuid!);
        onSwitchSuccess?.();
      },
    });
  };
  return (
    <>
      <Table size="sm" className={styles.interventionsTable}>
        <TableHead>
          <TableRow>
            <TableHeader>#</TableHeader>
            <TableHeader>Intervention</TableHeader>
            <TableHeader>Payment</TableHeader>
            <TableHeader>State</TableHeader>
            <TableHeader>Required documents</TableHeader>
            <TableHeader>Attachments</TableHeader>
            <TableHeader>Actions</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {claimInterventions &&
            claimInterventions.map((ci, index) => {
              const canSwitch = canSwitchFor(ci);
              const canRaise = canRaisePreauthFor(ci);
              const docs = requiredDocumentsFor(ci, claimAttachments, hasDeathReportingFormEncounter);
              const missingCount = docs.filter((doc) => !doc.attached).length;
              const needsDocuments = isActiveIntervention(ci) && missingCount > 0;
              const preauthGate = preauthGateFor(ci);
              // Preauth status still loading: its tag, lock and actions show as skeletons meanwhile
              const checkingPreauth = Boolean(ci.needs_preauth) && preauthLoading && !preauthPreview && !preauthError;
              // Where the preauth stands, shown in Attachments since it decides when documents can go in
              const preauthStatusLine = preauthGate?.locked ? (
                <p
                  className={`${styles.noteLine} ${styles.statusLine} ${
                    preauthGate.tone === 'error'
                      ? styles.statusError
                      : preauthGate.tone === 'info'
                        ? styles.statusInfo
                        : styles.statusNeutral
                  }`}
                  title={[preauthGate.title, preauthGate.message].filter(Boolean).join('. ')}
                >
                  {preauthGate.tone === 'error' ? (
                    <ErrorFilled size={16} aria-hidden />
                  ) : preauthGate.tone === 'info' ? (
                    <Time size={16} aria-hidden />
                  ) : (
                    <WarningAltFilled size={16} aria-hidden />
                  )}
                  <span>{preauthGate.title}</span>
                </p>
              ) : null;
              return (
                <TableRow key={ci.id}>
                  <TableCell className={styles.indexCell}>{index + 1}</TableCell>
                  <TableCell className={styles.interventionCell}>
                    <span className={styles.mainLine}>{ci.intervention_name || ci.intervention_code}</span>
                    {/* Each code labelled: both look alike (SHA-15-006 vs SHA-15-SC-01) */}
                    {ci.intervention_code ? (
                      <span className={styles.subLine}>
                        <span className={styles.codeLabel}>Code</span> {ci.intervention_code}
                      </span>
                    ) : null}
                    {ci.sub_benefit_code ? (
                      <span className={styles.subLine}>
                        <span className={styles.codeLabel}>Sub-benefit</span> {ci.sub_benefit_code}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className={styles.paymentCell}>
                    <span className={styles.mainLine}>{humanize(ci.intervention_payment_mechanism)}</span>
                    {ci.intervention_fund ? <span className={styles.subLine}>Fund: {ci.intervention_fund}</span> : null}
                    {Number(ci.accrued_per_diem_days) > 0 || Number(ci.accrued_per_diem_amount) > 0 ? (
                      <span className={styles.subLine}>
                        Per diem: {formatKes(ci.accrued_per_diem_amount)} · {ci.accrued_per_diem_days}{' '}
                        {Number(ci.accrued_per_diem_days) === 1 ? 'day' : 'days'}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Tag size="sm" type={isActiveIntervention(ci) ? 'green' : 'gray'}>
                      {humanize(ci.workflow_state)}
                    </Tag>
                  </TableCell>
                  <TableCell>
                    {docs.length > 0 ? (
                      <ul className={styles.docList}>
                        {docs.map((doc) => (
                          <li
                            key={doc.docType}
                            className={doc.attached ? styles.docAttached : styles.docMissing}
                            title={doc.attached ? `${doc.label} attached` : `${doc.label} not attached yet`}
                          >
                            {doc.attached ? <CheckmarkFilled size={14} /> : <WarningAltFilled size={14} />}
                            {doc.attachment?.data ? (
                              <button
                                type="button"
                                className={styles.docLink}
                                title={`Preview ${doc.label}`}
                                onClick={() => {
                                  const attached = docs.flatMap((d) => (d.attachment?.data ? [d.attachment] : []));
                                  setPreview({ attachments: attached, index: attached.indexOf(doc.attachment) });
                                }}
                              >
                                {doc.label}
                              </button>
                            ) : (
                              <span>{doc.label}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <Tag type="gray" size="sm">
                        None
                      </Tag>
                    )}
                  </TableCell>
                  <TableCell>
                    {/* The count, then where the preauth stands, then what can be done about the documents */}
                    <div className={styles.attachCell}>
                      {docs.length > 0 ? (
                        <Tag size="sm" type={missingCount === 0 ? 'green' : 'red'}>
                          {missingCount === 0
                            ? `All ${docs.length} attached`
                            : `${missingCount} of ${docs.length} missing`}
                        </Tag>
                      ) : (
                        <Tag type="gray" size="sm">
                          Not required
                        </Tag>
                      )}
                      {checkingPreauth ? (
                        <div className={styles.skeletonStatus} aria-busy="true" aria-label="Checking the preauth">
                          <SkeletonText width="60%" />
                          {canEditDocuments && docs.length > 0 ? (
                            <SkeletonPlaceholder className={styles.skeletonButton} />
                          ) : null}
                        </div>
                      ) : preauthGate?.locked ? (
                        <div className={styles.notes}>
                          {preauthStatusLine}
                          {canEditDocuments && docs.length > 0 ? (
                            // No Attach button while the preauth is not approved: say when it can be done
                            <p className={styles.noteLine}>
                              <Locked size={16} aria-hidden />
                              <span>Attach documents once SHA approves the preauth.</span>
                            </p>
                          ) : null}
                        </div>
                      ) : canEditDocuments && docs.length > 0 ? (
                        // All attached: still a real (outlined) button, since a draft's documents can
                        // be changed; the menu says what each option does to them.
                        <MenuButton
                          label={needsDocuments ? 'Attach documents' : 'Update documents'}
                          kind={needsDocuments ? 'primary' : 'tertiary'}
                          size="sm"
                          className={styles.attachMenu}
                        >
                          <MenuItem
                            label={needsDocuments ? 'Generate from EMR' : 'Regenerate from EMR'}
                            onClick={() => handleGenerateAttachment(ci)}
                          />
                          <MenuItem
                            label={needsDocuments ? 'Upload file' : 'Change uploaded file'}
                            onClick={() => handleAddAttachment(ci)}
                          />
                        </MenuButton>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className={styles.actions}>
                      {/* The actions, one width, evenly spaced: preauth first, then changes to the intervention */}
                      <div className={styles.actionButtons}>
                        {checkingPreauth ? (
                          <SkeletonPlaceholder className={styles.skeletonTag} aria-label="Checking the preauth" />
                        ) : (
                          <Tag
                            type="outline"
                            disabled={!canRaise || Boolean(openingPreauthFor)}
                            onClick={() => void handleRaisePreauth(ci)}
                          >
                            {openingPreauthFor === ci.intervention_code ? (
                              <span className={styles.opening}>
                                <InlineLoading className={styles.openingSpinner} /> Opening…
                              </span>
                            ) : (
                              raisePreauthLabel(ci)
                            )}
                          </Tag>
                        )}
                        <Tag type="outline" disabled={!canSwitch} onClick={() => handleSwitchIntervention(ci)}>
                          {t('switchIntervention', 'Switch intervention')}
                        </Tag>
                        <Tag
                          type="red"
                          className={styles.retireTag}
                          disabled={!canSwitch || Boolean(retiringIntervention)}
                          onClick={() => {
                            if (canSwitch && !retiringIntervention) setRetiringIntervention(ci);
                          }}
                        >
                          {t('retireIntervention', 'Retire intervention')}
                        </Tag>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
        </TableBody>
      </Table>
      <AttachmentPreviewModal
        attachments={preview?.attachments ?? []}
        index={preview ? preview.index : null}
        onIndexChange={(index) => setPreview((current) => (index === null || !current ? null : { ...current, index }))}
      />
      {retiringIntervention && (
        <RetireInterventionModal
          intervention={retiringIntervention}
          consentToken={consentToken}
          locationUuid={locationUuid}
          canRetire={claimInterventions.some(
            (intervention) => intervention.id === retiringIntervention.id && canSwitchFor(intervention),
          )}
          onClose={() => setRetiringIntervention(null)}
          onSuccess={() => {
            setRetiringIntervention(null);
            if (onSwitchSuccess) onSwitchSuccess();
            else invalidateProviderClaimPreview();
          }}
        />
      )}
    </>
  );
};

export default ClaimInterventionDetails;
