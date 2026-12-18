export const isCaseBased = (mechanism: string) =>
  mechanism.trim().toUpperCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ') === 'CASE BASED';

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