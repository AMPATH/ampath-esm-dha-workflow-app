import {
  getActiveSchemePaymentModeUuids,
  getInsurancePaymentModeUuid,
  isActiveScheme,
} from './insurance-payment-mode.util';
import { type Scheme } from './types';

function makeScheme(schemeName: string, status: string): Scheme {
  return {
    schemeName,
    memberType: 'BENEFICIARY',
    coverageType: 'SHIF',
    policy: { startDate: '', endDate: '', number: '' },
    coverage: { startDate: '', endDate: '', message: '', reason: '', possibleSolution: null, status },
    principalContributor: {
      idNumber: '',
      name: '',
      crNumber: '',
      relationship: '',
      employmentType: '',
      employerDetails: { name: '', jobGroup: '' },
    },
  };
}

describe('getInsurancePaymentModeUuid', () => {
  const paymentModes = {
    sha: 'sha-uuid',
    phcUhc: 'phc-uuid',
    shif: 'shif-uuid',
    pomsf: 'pomsf-uuid',
  };

  it('uses the SHA payment mode UUID', () => {
    expect(getInsurancePaymentModeUuid('SHA', paymentModes)).toBe('sha-uuid');
  });

  it('uses the PHC payment mode UUID', () => {
    expect(getInsurancePaymentModeUuid('PHC scheme', paymentModes)).toBe('phc-uuid');
    expect(getInsurancePaymentModeUuid('UHC scheme', paymentModes)).toBe('phc-uuid');
  });

  it('uses the SHIF payment mode UUID', () => {
    expect(getInsurancePaymentModeUuid('Social Health Insurance Fund (SHIF)', paymentModes)).toBe('shif-uuid');
  });

  it('uses the POMSF payment mode UUID', () => {
    expect(getInsurancePaymentModeUuid('POMSF', paymentModes)).toBe('pomsf-uuid');
    expect(getInsurancePaymentModeUuid('Usalama', paymentModes)).toBe('pomsf-uuid');
    expect(getInsurancePaymentModeUuid('TSC', paymentModes)).toBe('pomsf-uuid');
  });

  it('uses the named UUID for a scheme regardless of key order', () => {
    const reorderedPaymentModes = {
      pomsf: 'staging-pomsf',
      shif: 'staging-shif',
      phcUhc: 'staging-phc',
      sha: 'staging-sha',
    };
    expect(getInsurancePaymentModeUuid('UHC', reorderedPaymentModes)).toBe('staging-phc');
  });

  it('returns undefined for unknown schemes or missing configured UUIDs', () => {
    expect(getInsurancePaymentModeUuid('Other scheme', paymentModes)).toBeUndefined();
    expect(getInsurancePaymentModeUuid('POMSF', { ...paymentModes, pomsf: '' })).toBeUndefined();
  });

  it('treats a scheme as active only when its coverage status is 1', () => {
    expect(isActiveScheme(makeScheme('SHA', '1'))).toBe(true);
    expect(isActiveScheme(makeScheme('SHA', '0'))).toBe(false);
  });

  it('returns payment modes only for active schemes', () => {
    expect(
      getActiveSchemePaymentModeUuids(
        [makeScheme('SHA', '1'), makeScheme('PHC', '0'), makeScheme('SHIF', '1')],
        paymentModes,
      ),
    ).toEqual(['sha-uuid', 'shif-uuid']);
  });
});
