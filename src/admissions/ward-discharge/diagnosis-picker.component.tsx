import React, { useEffect, useState } from 'react';
import { ComboBox, DismissibleTag } from '@carbon/react';
import { type DiagnosisValue } from './discharge-form.logic';
import { searchDischargeDiagnoses } from './ward-discharge.resource';
import styles from './ward-discharge.scss';

interface DiagnosisPickerProps {
  id: string;
  label: string;
  selected: Array<DiagnosisValue>;
  onChange: (next: Array<DiagnosisValue>) => void;
  conceptSourceUuid: string;
  invalidText?: string;
  helperText?: string;
}

/** Search the diagnosis dictionary and keep a removable list of picks. */
const DiagnosisPicker: React.FC<DiagnosisPickerProps> = ({
  id,
  label,
  selected,
  onChange,
  conceptSourceUuid,
  invalidText,
  helperText,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Array<DiagnosisValue>>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      searchDischargeDiagnoses(term, conceptSourceUuid)
        .then((hits) => !cancelled && setResults(hits))
        .catch(() => !cancelled && setResults([]))
        .finally(() => !cancelled && setSearching(false));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, conceptSourceUuid]);

  const chosen = new Set(selected.map((d) => d.conceptUuid));
  const items = results.filter((r) => !chosen.has(r.conceptUuid));

  return (
    <div className={styles.field}>
      <ComboBox
        id={id}
        titleText={label}
        placeholder="Type at least 2 letters to search"
        items={items}
        itemToString={(item: DiagnosisValue | null) => item?.display ?? ''}
        selectedItem={null}
        onInputChange={(text: string) => setQuery(text ?? '')}
        onChange={({ selectedItem }: { selectedItem: DiagnosisValue | null }) => {
          if (selectedItem && !chosen.has(selectedItem.conceptUuid)) {
            onChange([...selected, selectedItem]);
            setQuery('');
          }
        }}
        helperText={searching ? 'Searching…' : helperText}
        invalid={Boolean(invalidText)}
        invalidText={invalidText}
      />
      {selected.length > 0 && (
        <div className={styles.tags}>
          {selected.map((d) => (
            <DismissibleTag
              key={d.conceptUuid}
              type="blue"
              text={d.display}
              title={`Remove ${d.display}`}
              onClose={() => onChange(selected.filter((s) => s.conceptUuid !== d.conceptUuid))}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default DiagnosisPicker;
