export const isCaseBased = (mechanism: string) =>
  mechanism.trim().toUpperCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ') === 'CASE BASED';

export type OrderStatusFlag = boolean | number | string | null | undefined;

export const isTruthyFlag = (value: OrderStatusFlag): boolean => {
  if (typeof value === 'string') {
    return ['1', 'true', 'yes'].includes(value.trim().toLowerCase());
  }
  return Boolean(value);
};

export type ClaimLinePrescriptionStatus = 'ISSUED' | 'NOT ISSUED';
export type ClaimLineDispenseStatus = 'ISSUED' | 'NOT ISSUED' | 'NOT APPLICABLE';

/**
 * Allowed (prescription, dispense) combinations:
 * ISSUED & ISSUED, ISSUED & NOT ISSUED, NOT ISSUED & NOT APPLICABLE.
 */
export function getClaimLineOrderStatuses(
  prescriptionStatus: OrderStatusFlag,
  dispenseStatus: OrderStatusFlag,
): { prescriptionStatus: ClaimLinePrescriptionStatus; dispenseStatus: ClaimLineDispenseStatus } {
  if (!isTruthyFlag(prescriptionStatus)) {
    return { prescriptionStatus: 'NOT ISSUED', dispenseStatus: 'NOT APPLICABLE' };
  }
  return {
    prescriptionStatus: 'ISSUED',
    dispenseStatus: isTruthyFlag(dispenseStatus) ? 'ISSUED' : 'NOT ISSUED',
  };
}

export const normalizeInterventionCode = (code: string) => (code ?? '').trim().toUpperCase();

type Invoice = {
  lines: Array<{
    intervention_code: string;
    is_active: boolean;
    is_cancellation: boolean;
    is_return: boolean;
  }>;
};

export function hasActiveClaimLine(invoices: Invoice[] | undefined, interventionCode: string): boolean {
  const code = normalizeInterventionCode(interventionCode);
  return Boolean(code) && (invoices ?? []).some((invoice) =>
    (invoice.lines ?? []).some((line) =>
      normalizeInterventionCode(line.intervention_code) === code &&
      line.is_active !== false && !line.is_cancellation && !line.is_return,
    ),
  );
}