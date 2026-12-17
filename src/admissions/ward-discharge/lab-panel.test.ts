import { labLabel, orderLabComponents } from './lab-panel';

describe('lab panels', () => {
  it('gives CBC parameters their short clinical names', () => {
    expect(labLabel('SERUM WHITE BLOOD CELLS COUNT')).toBe('WBC');
    expect(labLabel('MEAN CELL HEMOGLOBIN CONCENTRATION')).toBe('MCHC');
    expect(labLabel('ABSOLUTE NEUTROPHIL COUNT, AUTOMATED')).toBe('Neutrophils #');
  });

  it('tidies parameters it does not know', () => {
    expect(labLabel('SERUM CREATININE, AUTOMATED')).toBe('Serum creatinine');
    expect(labLabel('Sodium')).toBe('Sodium');
  });

  it('orders a CBC as white cells, differential, red cells, platelets, unknown last', () => {
    const rows = orderLabComponents([
      { display: 'PLATELETS', value: '14' },
      { display: 'SOMETHING ELSE', value: 'x' },
      { display: 'HEMOGLOBIN', value: '10' },
      { display: 'LYMPHOCYTES PERCENTAGE, AUTOMATED', value: '21' },
      { display: 'SERUM WHITE BLOOD CELLS COUNT', value: '17' },
    ]);
    expect(rows.map((r) => r.name)).toEqual(['WBC', 'Lymphocytes %', 'Hb', 'Platelets', 'Something else']);
  });
});
