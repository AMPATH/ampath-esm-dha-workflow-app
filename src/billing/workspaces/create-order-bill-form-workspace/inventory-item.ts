/**
 * Which Odoo product an order bill takes stock from, and whether the bill line needs a batch.
 *
 * - Pharmacy drug orders: the drug (possibly switched), batch picked here on the bill form.
 * - Stock-tracked commodities (medical supply, nutrition): the order concept, passed by the commodity
 *   app as inventoryProductUuid. The batch was already chosen when dispensing and is passed in too, so
 *   the bill line records the same lot the dispense takes stock from.
 * - Anything else (lab, procedures, ...): no stock, no batch.
 */
export interface InventoryItem {
  /** OpenMRS uuid Odoo resolves the product from (init.<uuid>), or undefined when not stocked. */
  productUuid?: string;
  isDrug: boolean;
  requiresBatch: boolean;
  /** The batch chosen before billing; the bill form shows it instead of offering a choice. */
  lockedBatchNumber?: string;
}

export function resolveInventoryItem({
  servicePointName,
  drugUuid,
  inventoryProductUuid,
  batchNumber,
}: {
  servicePointName?: string;
  drugUuid?: string;
  inventoryProductUuid?: string;
  batchNumber?: string;
}): InventoryItem {
  const isDrug = servicePointName === 'PHARMACY' && Boolean(drugUuid);
  if (isDrug) {
    return { productUuid: drugUuid, isDrug: true, requiresBatch: true };
  }
  if (inventoryProductUuid) {
    return {
      productUuid: inventoryProductUuid,
      isDrug: false,
      requiresBatch: true,
      lockedBatchNumber: batchNumber?.trim() || undefined,
    };
  }
  return { isDrug: false, requiresBatch: false };
}
