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
} from '@carbon/react';
import { CheckmarkFilled, WarningAltFilled } from '@carbon/react/icons';
import { showSnackbar, useSession } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { launchWorkspaceReturningToCurrent } from '../../../../../shared/utils/workspace-window';
import { useInvalidateProviderClaimPreview } from '../../../../billing-claims.resource';
import { requiredDocumentsFor } from './required-documents';
import AttachmentPreviewModal from '../claim-documents/attachment-preview.modal';
import styles from './claim-intervention-details.component.scss';
import RetireInterventionModal from '../modal/retire-intervention/retire-intervention.modal';

import { invalidatePreauthPreview, parseDocTypes, readSpecialtyFlags } from '../../../v2/preauth/preauth.resource';
import { resolvePatientUuidFromCr } from '../../preauth/preauth.resource';
import {
  fetchShaInterventionByCode,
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
  const [preview, setPreview] = useState<{ attachments: ClaimAttachment[]; index: number } | null>(null);
  const [retiringIntervention, setRetiringIntervention] = useState<VisitIntervention | null>(null);
  const invalidateProviderClaimPreview = useInvalidateProviderClaimPreview();
  const locationUuid = session?.sessionLocation?.uuid;
  const { preview: preauthPreview } = usePreauthPreview(consentToken, locationUuid);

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
    if (!canSwitchIntervention) {
      return;
    }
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
    let requiredDocs = parseDocTypes(
      Array.isArray(intervention.required_preauth_document_types)
        ? (intervention.required_preauth_document_types as string[]).join(',')
        : (intervention.required_preauth_document_types as string | null | undefined),
    );
    let applicableDocs = parseDocTypes(
      Array.isArray(intervention.optional_preauth_document_types)
        ? (intervention.optional_preauth_document_types as string[]).join(',')
        : (intervention.optional_preauth_document_types as string | null | undefined),
    );

    if (crNo && locationUuid) {
      try {
        const coverage = await fetchShaInterventionByCode(crNo, locationUuid, intervention.intervention_code);
        if (coverage) {
          if (coverage.requiredPreauthDocumentTypes?.length) {
            requiredDocs = [...coverage.requiredPreauthDocumentTypes];
          }
          if (coverage.applicableDocumentTypes?.length) {
            applicableDocs = [...coverage.applicableDocumentTypes];
          }
        }
      } catch {
        // keep visit-intervention preauth doc fields
      }
    }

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
      <Table size="sm">
        <TableHead>
          <TableRow>
            <TableHeader>No</TableHeader>
            <TableHeader>Code</TableHeader>
            <TableHeader>Payment Mechanism</TableHeader>
            <TableHeader>Name</TableHeader>
            <TableHeader>Accrued Per Diem</TableHeader>
            <TableHeader>Accrued Per Diem Days</TableHeader>
            <TableHeader>State</TableHeader>
            <TableHeader>Sub Benefit Code</TableHeader>
            <TableHeader>Fund</TableHeader>
            <TableHeader>Required Documents</TableHeader>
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
              return (
                <TableRow key={ci.id}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell>{ci.intervention_code}</TableCell>
                  <TableCell>{ci.intervention_payment_mechanism}</TableCell>
                  <TableCell>{ci.intervention_name}</TableCell>
                  <TableCell>{ci.accrued_per_diem_amount}</TableCell>
                  <TableCell>{ci.accrued_per_diem_days}</TableCell>
                  <TableCell>{ci.workflow_state}</TableCell>
                  <TableCell>{ci.sub_benefit_code}</TableCell>
                  <TableCell>{ci.intervention_fund}</TableCell>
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
                    {docs.length > 0 ? (
                      <div className={styles.attachCell}>
                        <Tag size="sm" type={missingCount === 0 ? 'green' : 'red'}>
                          {missingCount === 0
                            ? `All ${docs.length} attached`
                            : `${missingCount} of ${docs.length} missing`}
                        </Tag>
                        {canEditDocuments ? (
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
                    ) : (
                      <Tag type="gray" size="sm">
                        Not required
                      </Tag>
                    )}
                  </TableCell>
                  <TableCell>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', padding: '0.15rem' }}>
                      <Tag type="outline" disabled={!canRaise} onClick={() => void handleRaisePreauth(ci)}>
                        {raisePreauthLabel(ci)}
                      </Tag>
                      <Tag type="outline" disabled={!canSwitch} onClick={() => handleSwitchIntervention(ci)}>
                        Switch intervention
                      </Tag>
                      <Tag type="red" disabled={!canSwitch || Boolean(retiringIntervention)} onClick={() => { if (canSwitch && !retiringIntervention) setRetiringIntervention(ci); }}>
                        {t('retireIntervention', 'Retire intervention')}
                      </Tag>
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
          canRetire={claimInterventions.some((intervention) => intervention.id === retiringIntervention.id && canSwitchFor(intervention))}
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
