/**
 * Bill ↔ claim helpers.
 *
 * A bill is the ledger (line items). A SHA claim is the SHA-payable slice of that
 * bill; the remainder is the patient's copay (cash). Cash-only payers have no
 * claim at all — every line is paid out of pocket, before the service.
 */
import { type ClaimLine } from './claims-accounting.resource';

export type PaymentMode = 'SHA' | 'CASH' | 'INSURANCE';

export interface BillLineSplit {
  line: ClaimLine;
  lineTotal: number;
  /** Amount the fund (SHA) pays for this line — capped at the tariff. */
  shaCovered: number;
  /** Amount the patient pays for this line (copay / cash). */
  copay: number;
  /** Who settles the patient portion at the point of service. */
  payer: 'SHA' | 'Cash';
}

export interface BillSplit {
  totalCharge: number;
  shaCovered: number;
  copay: number;
  lines: BillLineSplit[];
  /** SHA-payable lines only — this is what the claim carries. */
  claimLines: ClaimLine[];
}

/**
 * Split a bill's line items into the SHA-payable slice and the copay/cash slice.
 *
 * - SHA pays each line up to its tariff; any excess over tariff is a copay.
 * - Cash / out-of-pocket insurance: the whole line is paid by the patient (no SHA).
 * - Fully covered by SHA is just the case where every line's charge ≤ tariff (copay 0).
 */
export function splitBillForSha(lines: ClaimLine[], mode: PaymentMode = 'SHA'): BillSplit {
  const split: BillLineSplit[] = [];
  const claimLines: ClaimLine[] = [];
  let totalCharge = 0;
  let shaCovered = 0;
  let copay = 0;

  for (const line of lines) {
    const lineTotal = line.unitPrice * line.quantity;
    totalCharge += lineTotal;

    if (mode === 'SHA') {
      const covered = Math.min(line.unitPrice, line.tariff) * line.quantity;
      const excess = lineTotal - covered;
      shaCovered += covered;
      copay += excess;
      if (covered > 0) {
        claimLines.push({ ...line, unitPrice: Math.min(line.unitPrice, line.tariff) });
      }
      split.push({ line, lineTotal, shaCovered: covered, copay: excess, payer: excess > 0 ? 'Cash' : 'SHA' });
    } else {
      // Cash / insurance out-of-pocket — the patient pays the whole line before service.
      copay += lineTotal;
      split.push({ line, lineTotal, shaCovered: 0, copay: lineTotal, payer: 'Cash' });
    }
  }

  return { totalCharge, shaCovered, copay, lines: split, claimLines };
}
