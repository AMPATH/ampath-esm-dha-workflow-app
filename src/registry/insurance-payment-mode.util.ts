import { type ShaPaymentModes } from '../config-schema';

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

  const paymentModeKey = /pomsf/i.test(schemeName)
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
  paymentModes: ShaPaymentModes,
): boolean {
  return !!paymentModeUuid && Object.values(paymentModes).includes(paymentModeUuid);
}
