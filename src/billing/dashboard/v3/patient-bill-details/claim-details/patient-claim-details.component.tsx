import React, { useEffect } from 'react';
import { useState } from 'react';
import { type ProviderClaimPreviewDto, type ClaimsVisit, type PatientFacilityBillDetails } from '../../types';
import { showSnackbar } from '@openmrs/esm-framework';
import { fetchProviderClaimPreview, useProviderClaimPreview } from '../../../../billing-claims.resource';
import styles from './patient-claim-details.component.scss';
import ClaimVisitDetails from '../../claim-visits/claim-visit-details/claim-visit-details.component';
import { InlineLoading } from '@carbon/react';
import ClaimVisitDetailsSkeleton from '../../claim-visits/claim-visit-details/claim-visit-details-skeleton.component';

interface patientClaimDetailsProps {
  consentToken: string;
  locationUuid: string;
  patientBillDetails: PatientFacilityBillDetails[];
  onBillDetailsChange?: () => void;
  billingDate: string;
  onLoadingClaimVisit?: (claimVisit: ClaimsVisit) => void;
  patientUuid?: string;
}
const PatientClaimDetails: React.FC<patientClaimDetailsProps> = ({
  consentToken,
  locationUuid,
  patientBillDetails,
  onBillDetailsChange,
  billingDate,
  onLoadingClaimVisit,
  patientUuid,
}) => {
  const [patientBill, setPatientBill] = useState<PatientFacilityBillDetails>();
  const { claimVisit, isLoading, isValidating } = useProviderClaimPreview(consentToken, locationUuid);

  useEffect(() => {
    if (claimVisit && !isLoading && !isValidating) {
      onLoadingClaimVisit(claimVisit);
    }
  }, [claimVisit, isLoading, isValidating]);

  useEffect(() => {
    if (consentToken && locationUuid && patientBillDetails && patientBillDetails.length) {
      getPatientBill();
    }
  }, [consentToken, locationUuid, patientBillDetails]);

  if (isLoading && !claimVisit) {
    return <ClaimVisitDetailsSkeleton embedded />;
  }

  function getPatientBill() {
    const bill = patientBillDetails.find((details) => details.consent_token === consentToken);
    setPatientBill(bill);
  }

  return (
    <>
      {isValidating && <InlineLoading description="Refreshing data..." />}
      <div className={styles.pcLayout}>
        {claimVisit && (
          <ClaimVisitDetails
            patientBillDetails={patientBill}
            lineItems={patientBillDetails}
            claimsVisit={claimVisit}
            locationUuid={locationUuid}
            onBillDetailsChange={onBillDetailsChange}
            claimRefreshing={isValidating}
            billingDate={billingDate}
            patientUuid={patientUuid}
            embedded
          />
        )}
      </div>
    </>
  );
};
export default PatientClaimDetails;
