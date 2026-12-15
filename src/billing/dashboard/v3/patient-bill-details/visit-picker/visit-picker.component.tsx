import React, { useRef } from 'react';
import { Tag } from '@carbon/react';
import { CheckmarkFilled } from '@carbon/react/icons';
import { formatDate, parseDate } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { type PatientBillVisit } from '../../types';
import { humanize } from '../../../v2/shared/table-format';
import styles from './visit-picker.scss';

interface VisitPickerProps {
  visits: PatientBillVisit[];
  selectedVisitUuid: string;
  onSelect: (visitUuid: string) => void;
}

const visitTime = (value?: string) => (value ? formatDate(parseDate(value), { noToday: true }) : '—');

/**
 * The visit whose bill the drawer shows. One visit: a plain line. Several on the date: every
 * visit as a card (type, start time, SHA or not), so the user can see them all and pick one.
 * A radio group: arrow keys move between cards.
 */
const VisitPicker: React.FC<VisitPickerProps> = ({ visits, selectedVisitUuid, onSelect }) => {
  const { t } = useTranslation();
  const cards = useRef<Array<HTMLButtonElement | null>>([]);

  if (visits.length === 0) {
    return null;
  }

  if (visits.length === 1) {
    const [visit] = visits;
    return (
      <div className={styles.single}>
        <span className={styles.label}>{t('visit', 'Visit')}</span>
        <Tag size="sm" type="cool-gray">
          {humanize(visit.visit_type)}
        </Tag>
        <span className={styles.time}>{visitTime(visit.date_started)}</span>
      </div>
    );
  }

  const selectedIndex = Math.max(
    0,
    visits.findIndex((v) => v.visit_uuid === selectedVisitUuid),
  );

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + visits.length) % visits.length;
    onSelect(visits[next].visit_uuid);
    cards.current[next]?.focus();
  };

  return (
    <div className={styles.picker}>
      <span className={styles.label} id="visit-picker-label">
        {t('chooseVisitOnDate', '{{count}} visits on this date — choose one', { count: visits.length })}
      </span>
      <div className={styles.cards} role="radiogroup" aria-labelledby="visit-picker-label">
        {visits.map((visit, index) => {
          const selected = index === selectedIndex;
          return (
            <button
              key={visit.visit_uuid}
              ref={(el) => {
                cards.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              className={`${styles.card} ${selected ? styles.selected : ''}`}
              onClick={() => onSelect(visit.visit_uuid)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span className={styles.cardTop}>
                <span className={styles.cardType}>{humanize(visit.visit_type)}</span>
                {selected ? <CheckmarkFilled size={16} className={styles.check} aria-hidden="true" /> : null}
              </span>
              <span className={styles.cardMeta}>
                <span className={styles.time}>{visitTime(visit.date_started)}</span>
                {visit.consent_token ? (
                  <Tag size="sm" type="teal">
                    SHA
                  </Tag>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default VisitPicker;
