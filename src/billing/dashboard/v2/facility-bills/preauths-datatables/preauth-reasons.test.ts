import { preauthReasons } from './preauth-notes';

describe('preauthReasons', () => {
  it('turns the repeated SHA rejection into one readable sentence', () => {
    const notes =
      'The amount submitted for this service exceeds the allowed tariff. ; SYS:001 - The amount submitted for this service exceeds the allowed tariff. ;';
    expect(preauthReasons(notes)).toEqual(['The amount submitted for this service exceeds the allowed tariff.']);
  });

  it('keeps different reasons, one per line', () => {
    expect(preauthReasons('missing claim form\nSYS:002 - Member not eligible')).toEqual([
      'Missing claim form.',
      'Member not eligible.',
    ]);
  });

  it('returns nothing for empty notes', () => {
    expect(preauthReasons(null)).toEqual([]);
    expect(preauthReasons(' ; ')).toEqual([]);
  });
});
