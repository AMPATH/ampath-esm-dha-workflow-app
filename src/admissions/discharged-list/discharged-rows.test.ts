import { buildDischargedRows } from './discharged-rows';
import { type FhirEncounter } from '../types';

const FINAL = 'discharge-type';
const MATERNITY_FORM = 'maternity-discharge-type';

const enc = (id: string, patient: string, typeUuid: string, start: string, visit?: string) =>
  ({
    resourceType: 'Encounter',
    id,
    subject: { reference: `Patient/${patient}`, display: `${patient} name (ID: ${patient}-id)` },
    type: [{ coding: [{ code: typeUuid }] }],
    period: { start },
    partOf: visit ? { reference: `Encounter/${visit}` } : undefined,
  }) as unknown as FhirEncounter;

describe('buildDischargedRows', () => {
  it('lists a stay with only a maternity discharge form as discharged once the patient has no bed', () => {
    const rows = buildDischargedRows(
      [enc('e1', 'mother', MATERNITY_FORM, '2026-12-17T11:03:32+03:00', 'v1')],
      FINAL,
      new Set(),
    );
    expect(rows).toEqual([
      expect.objectContaining({ patientUuid: 'mother', status: 'discharged', date: '2026-12-17T11:03:32+03:00' }),
    ]);
  });

  it('marks a form-only stay whose patient still holds a bed as bed not yet released', () => {
    const rows = buildDischargedRows(
      [enc('e1', 'mother', MATERNITY_FORM, '2026-12-17T11:03:32+03:00', 'v1')],
      FINAL,
      new Set(['mother']),
    );
    expect(rows[0].status).toBe('bed-not-released');
  });

  it('shows the form and the final discharge of one stay as a single discharged row, dated by the latest', () => {
    const rows = buildDischargedRows(
      [
        enc('form', 'p1', MATERNITY_FORM, '2026-12-17T11:00:00+03:00', 'v1'),
        enc('final', 'p1', FINAL, '2026-12-17T12:00:00+03:00', 'v1'),
      ],
      FINAL,
      new Set(['p1']),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(expect.objectContaining({ status: 'discharged', date: '2026-12-17T12:00:00+03:00' }));
  });

  it('keeps separate stays of the same patient apart and orders rows newest first', () => {
    const rows = buildDischargedRows(
      [
        enc('a', 'p1', FINAL, '2026-11-01T10:00:00+03:00', 'v-old'),
        enc('b', 'p1', FINAL, '2026-12-10T10:00:00+03:00', 'v-new'),
        enc('c', 'p2', FINAL, '2026-12-01T10:00:00+03:00', 'v2'),
      ],
      FINAL,
      new Set(),
    );
    expect(rows.map((r) => r.date)).toEqual([
      '2026-12-10T10:00:00+03:00',
      '2026-12-01T10:00:00+03:00',
      '2026-11-01T10:00:00+03:00',
    ]);
  });
});
