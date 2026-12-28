import React, { useEffect, useState } from 'react';
import { Button, InlineLoading, InlineNotification, Select, SelectItem, Stack } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { type Intervention } from '../../../claims';
import { fetchEmergencyInterventions, fetchEmergencyProtocals } from '../../../registry/emergency/emergency.resource';
import { type EmergencyProtocol } from '../../../registry/emergency/type';

export type EmergencySelection = { intervention: Intervention; protocol: EmergencyProtocol };

interface EmergencySelectionProps {
  locationUuid?: string;
  onChange: (selection: EmergencySelection | null) => void;
}

const EmergencySelectionFields: React.FC<EmergencySelectionProps> = ({ locationUuid, onChange }) => {
  const { t } = useTranslation();
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [protocols, setProtocols] = useState<EmergencyProtocol[]>([]);
  const [intervention, setIntervention] = useState<Intervention | null>(null);
  const [protocolCode, setProtocolCode] = useState('');
  const [interventionsLoading, setInterventionsLoading] = useState(true);
  const [protocolsLoading, setProtocolsLoading] = useState(false);
  const [interventionsError, setInterventionsError] = useState(false);
  const [protocolsError, setProtocolsError] = useState(false);
  const [interventionsRetry, setInterventionsRetry] = useState(0);
  const [protocolsRetry, setProtocolsRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setInterventionsLoading(true);
    setInterventionsError(false);
    fetchEmergencyInterventions()
      .then((response) => {
        console.log("response", response);
        if (active) setInterventions(response?.results ?? []);
      })
      .catch(() => {
        if (active) setInterventionsError(true);
      })
      .finally(() => {
        if (active) setInterventionsLoading(false);
      });
    return () => { active = false; };
  }, [interventionsRetry]);

  useEffect(() => {
    let active = true;
    setProtocols([]);
    setProtocolCode('');
    setProtocolsError(false);
    onChange(null);
    if (!intervention?.code || !locationUuid) {
      setProtocolsLoading(false);
      return () => { active = false; };
    }
    setProtocolsLoading(true);
    fetchEmergencyProtocals(intervention.code, locationUuid)
      .then((response) => {
        if (active) setProtocols(response?.results ?? []);
      })
      .catch(() => {
        if (active) setProtocolsError(true);
      })
      .finally(() => {
        if (active) setProtocolsLoading(false);
      });
    return () => { active = false; };
  }, [intervention, locationUuid, onChange, protocolsRetry]);

  return (
    <Stack gap={4}>
      {interventionsLoading && <InlineLoading description={t('loadingEmergencyInterventions', 'Loading emergency interventions...')} />}
      {interventionsError && (
        <>
          <InlineNotification kind="error" title={t('emergencyInterventionsError', 'Unable to load emergency interventions.')} hideCloseButton />
          <Button kind="ghost" onClick={() => setInterventionsRetry((count) => count + 1)}>{t('retry', 'Retry')}</Button>
        </>
      )}
      {!interventionsLoading && !interventionsError && interventions.length === 0 && (
        <InlineNotification kind="warning" title={t('noEmergencyInterventions', 'No emergency interventions available.')} hideCloseButton />
      )}
      <Select
        id="emergency-intervention"
        labelText={t('emergencyIntervention', 'Emergency intervention *')}
        value={intervention?.code ?? ''}
        disabled={interventionsLoading || interventionsError}
        onChange={(event) => {
          onChange(null);
          setProtocolCode('');
          setProtocols([]);
          setIntervention(interventions.find((item) => item.code === event.target.value) ?? null);
        }}
      >
        <SelectItem value="" text={t('selectEmergencyIntervention', 'Select emergency intervention')} />
        {interventions.map((item) => <SelectItem key={item.code} value={item.code} text={`${item.name} - ${item.code}`} />)}
      </Select>
      {intervention && !locationUuid && (
        <InlineNotification kind="warning" title={t('missingSessionLocation', 'A session location is required to load protocols.')} hideCloseButton />
      )}
      {protocolsLoading && <InlineLoading description={t('loadingProtocols', 'Loading protocols...')} />}
      {protocolsError && (
        <>
          <InlineNotification kind="error" title={t('emergencyProtocolsError', 'Unable to load emergency protocols.')} hideCloseButton />
          <Button kind="ghost" onClick={() => setProtocolsRetry((count) => count + 1)}>{t('retry', 'Retry')}</Button>
        </>
      )}
      {intervention && locationUuid && !protocolsLoading && !protocolsError && protocols.length === 0 && (
        <InlineNotification kind="warning" title={t('noEmergencyProtocols', 'No protocols available for this intervention.')} hideCloseButton />
      )}
      <Select
        id="emergency-protocol"
        labelText={t('emergencyProtocol', 'Protocol *')}
        value={protocolCode}
        disabled={!intervention || !locationUuid || protocolsLoading || protocolsError || protocols.length === 0}
        onChange={(event) => {
          const protocol = protocols.find((item) => item.protocolCode === event.target.value);
          setProtocolCode(event.target.value);
          onChange(intervention && protocol ? { intervention, protocol } : null);
        }}
      >
        <SelectItem value="" text={t('selectProtocol', 'Select protocol')} />
        {protocols.map((item) => <SelectItem key={item.protocolCode} value={item.protocolCode} text={`${item.name} (${item.protocolCode})`} />)}
      </Select>
    </Stack>
  );
};

export default EmergencySelectionFields;