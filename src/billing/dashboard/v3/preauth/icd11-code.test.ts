import { extractIcd11Code, icd11CodeFrom, stripIcd11Code } from './icd11-code';

describe('extractIcd11Code', () => {
  it.each([
    ['NC12.1 - fracture of scapula', 'NC12.1'],
    ['Fracture of scapula (NC12.1)', 'NC12.1'],
    ['[ME84.2Z] Low back pain', 'ME84.2Z'],
    ['ICD-11: 6A70 Single episode depressive disorder', '6A70'],
    ['Malaria 1F4Z', '1F4Z'],
    ['nc12.1 fracture', 'NC12.1'],
    ['NC72.2&XK9K fracture of femur, left', 'NC72.2&XK9K'],
    ['BA00.Z Essential hypertension', 'BA00.Z'],
  ])('reads the code from %p', (name, code) => {
    expect(extractIcd11Code(name)).toBe(code);
  });

  it.each([
    'Fracture of scapula',
    'S42.1 Fracture of scapula', // ICD-10
    'Type 2 diabetes',
    'HIV disease',
    '',
  ])('finds no code in %p', (name) => {
    expect(extractIcd11Code(name)).toBe('');
  });
});

describe('icd11CodeFrom', () => {
  it('prefers the mapped code', () => {
    expect(icd11CodeFrom('ME84.2Z', 'NC12.1 - fracture')).toBe('ME84.2Z');
  });

  it('falls back to the names in order', () => {
    expect(icd11CodeFrom('', undefined, 'Fracture', 'NC12.1 - fracture of scapula')).toBe('NC12.1');
  });
});

describe('stripIcd11Code', () => {
  it('drops a leading or trailing code', () => {
    expect(stripIcd11Code('NC12.1 - fracture of scapula', 'NC12.1')).toBe('fracture of scapula');
    expect(stripIcd11Code('Fracture of scapula (NC12.1)', 'NC12.1')).toBe('Fracture of scapula');
  });
});
