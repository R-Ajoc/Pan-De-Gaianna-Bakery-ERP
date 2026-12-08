import { salesProducts } from './sales-seed.js';
import { refreshSalesData, salesStorageNotice, saveSalesData } from './sales-store.js';

export function recordOperationsStockReceipt({ requestReference, productId, quantity, now = new Date() }) {
  if (typeof requestReference !== 'string' || !requestReference.trim()
    || typeof productId !== 'string' || !productId.trim()
    || !Number.isSafeInteger(quantity) || quantity <= 0
    || !(now instanceof Date) || Number.isNaN(now.valueOf())) {
    throw new TypeError('Provide a replenishment request, product, and positive whole-number quantity.');
  }
  if (!salesProducts.some(product => product.productId === productId)) {
    throw new Error('Operations can only push an active Sales catalog product.');
  }
  const data = refreshSalesData();
  if (salesStorageNotice) throw new Error(`Sales stock is unavailable: ${salesStorageNotice}`);
  const existing = data.stockMovements.find(movement => movement.movementType === 'operations-replenishment'
    && movement.requestReference === requestReference);
  if (existing) {
    if (existing.productId !== productId || existing.quantity !== quantity) {
      throw new Error('This request already has a different Operations stock receipt.');
    }
    return existing;
  }
  const next = structuredClone(data);
  const movement = {
    id: `ops-${requestReference}`,
    productId,
    quantity,
    direction: 'in',
    movementType: 'operations-replenishment',
    requestReference,
    occurredAt: now.toISOString(),
    source: 'Operations (demo)',
  };
  next.stockMovements.push(movement);
  saveSalesData(next);
  return structuredClone(movement);
}
