import React, { useMemo, useState } from 'react';
import { Button } from '@carbon/react';
import { Add, CheckmarkFilled, ChevronDown, ChevronUp, Information } from '@carbon/react/icons';
import { type HieClient } from '../types';
import styles from './emr-compare.component.scss';
import ConfirmModal from '../../shared/ui/confirm-modal/confirm-modal.component';

interface EmrCreatePreviewProps {
  client: HieClient;
  /** Creates the patient in the EMR. May be async so we can show progress. */
  onCreate: () => void | Promise<unknown>;
}

const norm = (v: unknown) => (v == null ? '' : String(v).trim());
const fmtDate = (d: string) => (d ? String(d).slice(0, 10) : '');

interface Row {
  label: string;
  value: string;
}

// The same field set as the update comparison, shown in full for uniformity
// (fields the registry didn't provide render as "—").
function buildRows(client: HieClient): Row[] {
  return [
    { label: 'First name', value: norm(client.first_name) },
    { label: 'Middle name', value: norm(client.middle_name) },
    { label: 'Last name', value: norm(client.last_name) },
    { label: 'Gender', value: norm(client.gender) },
    { label: 'Date of birth', value: fmtDate(client.date_of_birth) },
    { label: 'Phone', value: norm(client.phone) },
    { label: 'Email', value: norm(client.email) },
    { label: 'County', value: norm(client.county) },
    { label: 'Sub-county', value: norm(client.sub_county) },
    { label: 'Ward', value: norm(client.ward) },
    { label: 'Village', value: norm(client.village_estate) },
  ];
}

const EmrCreatePreview: React.FC<EmrCreatePreviewProps> = ({ client, onCreate }) => {
  const [expanded, setExpanded] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const rows = useMemo(() => buildRows(client), [client]);
  const provided = rows.filter((r) => r.value);
  const missing = rows.filter((r) => !r.value);
  const fullName = [client.first_name, client.middle_name, client.last_name].map(norm).filter(Boolean).join(' ');

  const handleCreate = async () => {
    setCreating(true);
    try {
      await onCreate();
    } finally {
      setCreating(false);
      setConfirmOpen(false);
    }
  };

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        <span>Details that will be created in the EMR</span>
      </button>

      {expanded ? (
        <div className={styles.panel}>
          <p className={styles.summary}>These registry details will be used to create the new EMR record.</p>

          <div className={styles.tableWrap}>
            <div className={`${styles.row} ${styles.createRow} ${styles.head}`}>
              <span className={styles.colField}>Field</span>
              <span className={styles.colVal}>Client Registry</span>
            </div>
            {rows.map((r) => (
              <div key={r.label} className={`${styles.row} ${styles.createRow}`}>
                <span className={styles.colField}>{r.label}</span>
                <span className={styles.colVal}>{r.value || <span className={styles.muted}>—</span>}</span>
              </div>
            ))}
          </div>

          <div className={styles.actions}>
            <Button
              kind="primary"
              size="sm"
              renderIcon={Add}
              disabled={creating}
              onClick={() => setConfirmOpen(true)}
            >
              {creating ? 'Creating…' : 'Create in EMR'}
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={confirmOpen}
        label="Client Registry → EMR"
        title="Create patient in the EMR?"
        confirmText="Yes, create"
        busyText="Creating…"
        busy={creating}
        onConfirm={handleCreate}
        onCancel={() => setConfirmOpen(false)}
      >
        <div className={styles.confirmLead}>
          A new EMR record will be created for <strong>{fullName || 'this patient'}</strong> from their Client
          Registry details.
        </div>
        <dl className={styles.factGrid}>
          {provided.map((r) => (
            <div key={r.label} className={styles.fact}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
        <ul className={styles.confirmNotes}>
          <li>
            <CheckmarkFilled size={16} className={styles.noteIconOk} />
            <span>The CR number and a new AMRS ID are added automatically.</span>
          </li>
          {missing.length > 0 ? (
            <li>
              <Information size={16} className={styles.noteIconInfo} />
              <span>
                Left blank (not in the Client Registry): {missing.map((r) => r.label.toLowerCase()).join(', ')}.
                They can be added later.
              </span>
            </li>
          ) : null}
        </ul>
      </ConfirmModal>
    </div>
  );
};

export default EmrCreatePreview;
