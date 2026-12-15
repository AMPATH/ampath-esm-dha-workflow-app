import React from 'react';
import DetailsModal from '../../../shared/details-modal.component';
import ClaimDetailsContent from './claim-details-content.component';

interface claimDetailsModalProps {
  open: boolean;
  onClose: () => void;
  consentToken: string;
  locationUuid: string;
}

/** Claim details in a popup (admin claims list, reports), in the same frame as the other popups.
    The SHA claims tab opens them in a side drawer. */
const ClaimDetailsModal: React.FC<claimDetailsModalProps> = ({ open, onClose, consentToken, locationUuid }) => (
  <DetailsModal open={open} onClose={onClose} title="Claim details">
    <ClaimDetailsContent consentToken={consentToken} locationUuid={locationUuid} />
  </DetailsModal>
);

export default ClaimDetailsModal;
