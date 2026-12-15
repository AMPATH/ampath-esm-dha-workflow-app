import React from 'react';
import { type ApplicableDocumentType, type PatientFacilityBillDetails, type VisitIntervention } from '../../types';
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
import { launchWorkspace2, showSnackbar, useSession } from '@openmrs/esm-framework';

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
}) => {
  const session = useSession();
  const locationUuid = session?.sessionLocation?.uuid;
  const { preview: preauthPreview } = usePreauthPreview(consentToken, locationUuid);

  if (!claimInterventions || claimInterventions.length === 0) {
    return <>No Intervention data</>;
  }

  const handleAddAttachment = (ci: any) => {
    launchWorkspace2('upload-intervention-attachments-workspace', {
      consentToken: consentToken,
      claimInterventions: ci,
      bill: lineItems,
    });
  };

  const handleGenerateAttachment = (ci: any) => {
    launchWorkspace2('generate-intervention-attachments-workspace', {
      consentToken: consentToken,
      claimInterventions: ci,
      bill: lineItems,
      patientUuid: patientBillDetails?.patient_uuid,
      billingDate: billingDate,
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
    launchWorkspace2('switch-intervention-workspace', {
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
    launchWorkspace2('preauth-form-workspace', {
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
  function formatDocuments(documentTypes: ApplicableDocumentType[]) {
    if (!documentTypes || documentTypes.length === 0) {
      return;
    }
    return (
      <>
        <ul>
          {documentTypes?.map((d) => {
            return <li>{d}</li>;
          })}
        </ul>
      </>
    );
  }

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
            <TableHeader>Applicable Documents</TableHeader>
            <TableHeader>Attachments</TableHeader>
            <TableHeader>Actions</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {claimInterventions &&
            claimInterventions.map((ci, index) => {
              const canSwitch = canSwitchFor(ci);
              const canRaise = canRaisePreauthFor(ci);
              const hasAttachments = (ci.applicable_document_types ?? []).length > 0 || hasDeathReportingFormEncounter;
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
                  <TableCell>{formatDocuments(ci.applicable_document_types)}</TableCell>
                  <TableCell>
                    {hasAttachments ? (
                      <MenuButton label="Attachments" kind="ghost" size="sm">
                        <MenuItem label="Generate" onClick={() => handleGenerateAttachment(ci)} />
                        <MenuItem label="Upload" onClick={() => handleAddAttachment(ci)} />
                      </MenuButton>
                    ) : (
                      <Tag type="gray">Not Required</Tag>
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
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
        </TableBody>
      </Table>
    </>
  );
};

export default ClaimInterventionDetails;
