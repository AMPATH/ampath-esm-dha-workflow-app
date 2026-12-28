import React, { useEffect, useState } from 'react';
import { Button, InlineNotification, Modal, ModalBody, TextInput } from '@carbon/react';
import styles from './add-claim-line.modal.scss';
import {
  type AddProtocalDto,
  type AddClaimLineDto,
  type PatientFacilityBillDetails,
  type VisitIntervention,
} from '../../../types';
import { addClaimItem, fetchProviderClaimPreview } from '../../../../../billing-claims.resource';
import { showSnackbar } from '@openmrs/esm-framework';
import { addEmergencyProtocal } from '../../../../../../registry/emergency/emergency.resource';
import { fetchShaInterventionByCode } from '../../../../../../claims/claims.resource';
import { getClaimLineOrderStatuses, hasActiveClaimLine, isCaseBased } from '../../claim-line-utils';

const validTariff = (value: string) => /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value));

import modalStyles from '../../../../../../shared/ui/modal-standard/modal-standard.scss';
interface addClaimLineModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  billItem: PatientFacilityBillDetails;
  locationUuid: string;
  consentToken?: string;
  memberNumber?: string;
  visitIntervention?: VisitIntervention;
}
const AddClaimLineModal: React.FC<addClaimLineModalProps> = ({
  open,
  onClose,
  onSuccess,
  billItem,
  locationUuid,
  consentToken: consentTokenProp,
  memberNumber,
  visitIntervention,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [unitPrice, setUnitPrice] = useState(String(billItem.item_price));
  const [caseBased, setCaseBased] = useState(false);
  const [coverageStatus, setCoverageStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);
  const isEmergency = billItem.service_type === 'EMERGENCY';
  const mechanism = visitIntervention?.intervention_payment_mechanism?.trim() ?? '';
  const subBenefitCode = visitIntervention?.sub_benefit_code;
  const visitTariff = String(visitIntervention?.intervention_overall_tariff ?? '').trim();
  const patientId = (memberNumber || billItem.cr_no || '').trim();
  const interventionCode = billItem.intervention_code?.trim() ?? '';

  useEffect(() => {
    let active = true;
    setUnitPrice(String(billItem.item_price));
    setCaseBased(false);

    if (isEmergency || (mechanism && !isCaseBased(mechanism))) {
      setCoverageStatus('ready');
      return () => {
        active = false;
      };
    }

    if (isCaseBased(mechanism) && validTariff(visitTariff)) {
      setCaseBased(true);
      setUnitPrice(visitTariff);
      setCoverageStatus('ready');
      return () => {
        active = false;
      };
    }

    setCoverageStatus('loading');
    if (!patientId || !locationUuid || !interventionCode) {
      setCoverageStatus('error');
      return () => {
        active = false;
      };
    }

    fetchShaInterventionByCode(patientId, locationUuid, interventionCode, subBenefitCode)
      .then((coverage) => {
        if (!active) return;
        const coverageMechanism = coverage?.paymentMechanism?.trim() ?? '';
        if (
          !coverage ||
          (!mechanism && !coverageMechanism) ||
          (isCaseBased(mechanism) && coverageMechanism && !isCaseBased(coverageMechanism))
        ) {
          setCoverageStatus('error');
          return;
        }
        if (isCaseBased(mechanism || coverageMechanism)) {
          const tariff = String(coverage.overallTariff ?? '').trim();
          if (!validTariff(tariff)) {
            setCoverageStatus('error');
            return;
          }
          setCaseBased(true);
          setUnitPrice(tariff);
        }
        setCoverageStatus('ready');
      })
      .catch(() => {
        if (active) setCoverageStatus('error');
      });
    return () => {
      active = false;
    };
  }, [billItem.item_price, interventionCode, isEmergency, locationUuid, mechanism, patientId, retryCount, subBenefitCode, visitTariff]);

  async function handleAddClaimLineItem() {
    if (coverageStatus !== 'ready') return;
    setLoading(true);
    const addClaimLineDto = getClaimLineDto();
    try {
      if (caseBased) {
        const preview = await fetchProviderClaimPreview({
          consentToken: addClaimLineDto.consentToken,
          locationUuid,
        });
        if (
          !preview ||
          !Array.isArray(preview.invoices) ||
          preview.invoices.some((invoice) => !Array.isArray(invoice.lines)) ||
          (preview.authorization_code && preview.authorization_code.trim() !== addClaimLineDto.consentToken)
        ) {
          throw new Error('Unable to verify existing claim lines. Please refresh the claim and retry.');
        }
        if (hasActiveClaimLine(preview.invoices, addClaimLineDto.interventionCode)) {
          showSnackbar({
            kind: 'error',
            title: 'Case-based intervention already claimed',
            subtitle: 'An active claim line already exists for this intervention.',
          });
          onSuccess();
          return;
        }
      }
      const resp = await addClaimItem(addClaimLineDto);
      if (resp['error']) {
        showSnackbar({
          title: resp['error'] ?? 'Error Adding Claim Line',
          kind: 'error',
          subtitle: resp['message'] ?? 'An error occurred while adding the claim line. Kindy retry or contact support',
        });
        onSuccess();
      } else {
        showSnackbar({
          title: 'Success Adding Claim Line',
          kind: 'success',
          subtitle: 'Claim Item added successfully',
        });
        onSuccess();
      }
    } catch (error: any) {
      showSnackbar({
        kind: 'error',
        title: 'Error Adding Claim Line',
        subtitle: error?.message ?? error ?? 'An error occurred while adding the claim line. Kindy retry or contact support',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleAddProtocal() {
    setLoading(true);
    const addProtocalDto = getProtocalDto();
    try {
      const resp = await addEmergencyProtocal(addProtocalDto);
      if (resp['error']) {
        showSnackbar({
          title: resp['error'] ?? 'Error Adding Protocol',
          kind: 'error',
          subtitle: resp['message'] ?? 'An error occurred while adding the protocol. Kindy retry or contact support',
        });
        onSuccess();
      } else {
        showSnackbar({
          title: 'Success Adding Protocol',
          kind: 'success',
          subtitle: 'Protocol added successfully',
        });
        onSuccess();
      }
    } catch (error: any) {
      showSnackbar({
        kind: 'error',
        title: 'Error Adding Protocol',
        subtitle: error ?? 'An error occurred while adding the protocol. Kindy retry or contact support',
      });
    } finally {
      setLoading(false);
    }
  }
  function getClaimLineDto(): AddClaimLineDto {
    return {
      consentToken: (consentTokenProp || billItem.consent_token || '').trim(),
      interventionCode: billItem.intervention_code,
      unitPrice,
      quantity: caseBased ? '1' : String(billItem.item_quantity),
      locationUuid: locationUuid,
      orderNo: String(billItem.order_no ?? ''),
      ...getClaimLineOrderStatuses(billItem.prescription_status, billItem.dispense_status),
    };
  }

  function getProtocalDto(): AddProtocalDto {
    return {
      consentToken: (consentTokenProp || billItem.consent_token || '').trim(),
      protocolCode: String(billItem.protocal_code ?? ''),
      interventionCode: billItem.intervention_code,
      unitPrice: Number(unitPrice),
      quantity: billItem.item_quantity,
      locationUuid: locationUuid,
    };
  }
  function holderFunction() {
    return;
  }
  return (
    <>
      <Modal
        className={modalStyles.standardModal}
        modalHeading={isEmergency ? 'Add Protocol' : 'Add Claim Line'}
        open={open}
        size="md"
        onSecondarySubmit={onClose}
        onRequestClose={onClose}
        onRequestSubmit={
          loading || coverageStatus !== 'ready'
            ? holderFunction
            : isEmergency
              ? handleAddProtocal
              : handleAddClaimLineItem
        }
        primaryButtonDisabled={loading || coverageStatus !== 'ready'}
        primaryButtonText={loading ? 'Adding...' : isEmergency ? 'Add Protocol' : 'Add Claim Line'}
        secondaryButtonText="Close"
      >
        <ModalBody>
          <div className={styles.addClaimLineModalLayout}>
            {coverageStatus === 'loading' && <p>Checking intervention tariff...</p>}
            {coverageStatus === 'error' && (
              <>
                <InlineNotification
                  kind="error"
                  lowContrast
                  hideCloseButton
                  title="Unable to verify intervention tariff"
                  subtitle="Check the patient and intervention details, then retry."
                />
                <Button kind="tertiary" size="sm" onClick={() => setRetryCount((count) => count + 1)}>
                  Retry
                </Button>
              </>
            )}
            {caseBased && <p>Overall tariff of Ksh {unitPrice} will be used for this claim line.</p>}
            <div className={styles.addClaimLineModalRow}>
              <TextInput
                id="bill-item"
                labelText="Intervention Code"
                value={billItem.intervention_code}
                readOnly={true}
              />
            </div>
            <div className={styles.addClaimLineModalRow}>
              <TextInput
                id="bill-item-amount"
                labelText="Unit Price (Ksh)"
                type="number"
                min="0"
                step="any"
                value={unitPrice}
                readOnly={caseBased}
                onChange={(event) => setUnitPrice(event.target.value)}
              />
            </div>
            <div className={styles.addClaimLineModalRow}>
              <TextInput id="bill-item-quantity" labelText="Quantity" value={caseBased ? 1 : billItem.item_quantity} readOnly={true} />
            </div>
          </div>
        </ModalBody>
      </Modal>
    </>
  );
};
export default AddClaimLineModal;
