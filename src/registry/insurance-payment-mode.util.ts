import { type ShaPaymentModes } from '../config-schema';
import { type Scheme } from './types';

const PAYMENT_MODE_KEY = {
  SHA: 'sha',
  PHC: 'phcUhc',
  SHIF: 'shif',
  POMSF: 'pomsf',
} as const;

export function getInsurancePaymentModeUuid(
  schemeName: string | undefined,
  paymentModes: ShaPaymentModes | undefined,
): string | undefined {
  if (!schemeName || !paymentModes) {
    return undefined;
  }

  const paymentModeKey = /^(pomsf(?:[-\s].*)?|usalama|tsc)$/i.test(schemeName.trim())
    ? PAYMENT_MODE_KEY.POMSF
    : /phc|uhc/i.test(schemeName)
      ? PAYMENT_MODE_KEY.PHC
      : /shif/i.test(schemeName)
        ? PAYMENT_MODE_KEY.SHIF
        : /sha/i.test(schemeName)
          ? PAYMENT_MODE_KEY.SHA
          : undefined;

  return paymentModeKey ? paymentModes[paymentModeKey] || undefined : undefined;
}

export function isShaPaymentModeUuid(
  paymentModeUuid: string | undefined,
  paymentModes: ShaPaymentModes | undefined,
): boolean {
  return !!paymentModeUuid && !!paymentModes && Object.values(paymentModes).includes(paymentModeUuid);
}

export function isActiveScheme(scheme: Scheme): boolean {
  return scheme.coverage?.status === '1';
}

export function getActiveSchemePaymentModeUuids(
  schemes: Scheme[] | undefined,
  paymentModes: ShaPaymentModes | undefined,
): string[] {
  return (schemes ?? [])
    .filter(isActiveScheme)
    .map((scheme) => getInsurancePaymentModeUuid(scheme.schemeName, paymentModes))
    .filter((paymentModeUuid): paymentModeUuid is string => !!paymentModeUuid);
}
