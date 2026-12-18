import { resolveInventoryItem } from './inventory-item';
import { createValidationSchema } from './schema';

describe('resolveInventoryItem', () => {
  it('takes pharmacy drug stock from the drug and asks for a batch', () => {
    expect(resolveInventoryItem({ servicePointName: 'PHARMACY', drugUuid: 'drug-1' })).toEqual({
      productUuid: 'drug-1',
      isDrug: true,
      requiresBatch: true,
    });
  });

  it('takes commodity stock from the order concept and keeps the batch chosen when dispensing', () => {
    expect(
      resolveInventoryItem({
        servicePointName: 'NUTRITION',
        inventoryProductUuid: 'rutf-concept',
        batchNumber: ' LOT-A ',
      }),
    ).toEqual({ productUuid: 'rutf-concept', isDrug: false, requiresBatch: true, lockedBatchNumber: 'LOT-A' });
  });

  it('asks for a commodity batch when none was chosen when dispensing', () => {
    expect(
      resolveInventoryItem({ servicePointName: 'MEDICAL SUPPLY', inventoryProductUuid: 'gloves', batchNumber: '' }),
    ).toEqual({ productUuid: 'gloves', isDrug: false, requiresBatch: true, lockedBatchNumber: undefined });
  });

  it('needs no stock or batch for other orders', () => {
    expect(resolveInventoryItem({ servicePointName: 'LABORATORY' })).toEqual({ isDrug: false, requiresBatch: false });
    // A drug outside the pharmacy service point is billed as a service, as before.
    expect(resolveInventoryItem({ servicePointName: 'LABORATORY', drugUuid: 'drug-1' }).requiresBatch).toBe(false);
  });
});

describe('createValidationSchema batchNumber', () => {
  const values = { unitPrice: 'svc#price', quantity: 2, cashPoint: 'cp' };

  it('requires a batch when the item is stock-tracked', () => {
    expect(createValidationSchema({ requiresBatch: true }).safeParse(values).success).toBe(false);
    expect(createValidationSchema({ requiresBatch: true }).safeParse({ ...values, batchNumber: '' }).success).toBe(
      false,
    );
    expect(createValidationSchema({ requiresBatch: true }).safeParse({ ...values, batchNumber: 'LOT-A' }).success).toBe(
      true,
    );
  });

  it('defaults to requiring a batch for drugs only', () => {
    expect(createValidationSchema({ isDrug: true }).safeParse(values).success).toBe(false);
    expect(createValidationSchema({ isDrug: false }).safeParse(values).success).toBe(true);
  });
});
