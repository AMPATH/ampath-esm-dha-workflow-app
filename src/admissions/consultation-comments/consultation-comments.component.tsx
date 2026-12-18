import React, { useEffect, useState } from 'react';
import { formatDate, parseDate, useConfig } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../config-schema';
import {
  fetchLatestConsultationComments,
  type ConsultationCommentsResult,
} from './consultation-comments.resource';
import styles from './consultation-comments.scss';

export type ConsultationCommentsProps = {
  patientUuid?: string;
  patient?: { id?: string };
};

/**
 * Read-only banner above General admission tabs: latest consultation
 * admission-instructions obs. Renders nothing when the obs is missing.
 */
const ConsultationComments: React.FC<ConsultationCommentsProps> = ({ patientUuid, patient }) => {
  const { t } = useTranslation();
  const config = useConfig<ConfigObject>();
  const uuid = patientUuid || patient?.id || '';
  const encounterTypeUuid = config.formEncounterTypes?.clinicalEncounterTypeUuid;
  const conceptUuid =
    config.inpatientConsultationComments?.admissionInstructionsConceptUuid ??
    '492965a6-7351-44a4-acb1-62d597f8089c';

  const [data, setData] = useState<ConsultationCommentsResult | null>(null);

  useEffect(() => {
    if (!uuid || !encounterTypeUuid) {
      setData(null);
      return;
    }
    let cancelled = false;
    fetchLatestConsultationComments(uuid, encounterTypeUuid, conceptUuid)
      .then((result) => {
        if (!cancelled) {
          setData(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [uuid, encounterTypeUuid, conceptUuid]);

  if (!data?.commentText) {
    return null;
  }

  const when = data.encounterDatetime
    ? formatDate(parseDate(data.encounterDatetime), { mode: 'wide' })
    : '';

  return (
    <aside className={styles.banner} aria-label={t('consultationComments', 'Consultation comments')}>
      <div className={styles.header}>
        <h4 className={styles.title}>{t('admissionInstructions', 'Admission instructions')}</h4>
        {(when || data.providerDisplay) && (
          <p className={styles.meta}>
            {[when, data.providerDisplay].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
      <p className={styles.body}>{data.commentText}</p>
    </aside>
  );
};

export default ConsultationComments;
