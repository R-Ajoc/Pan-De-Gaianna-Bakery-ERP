// Finished goods: bread that Operations produced and Inventory received goes onto Sales' shelf stock.
// Sales computes availability from its own stock movements (modules/sales/pos/pos-stock.js), so a
// received batch is recorded there as an "in" movement.
import { loadIdMap, integrationAvailable } from './id-map.js';
import { productCatalog } from '../../modules/operations/data/product-catalog.js';
import { salesStorageKey } from '../../modules/sales/data/sales-store.js';
import { isValidSalesData } from '../../modules/sales/data/sales-model.js';
import { emptySalesData } from '../../modules/sales/data/sales-seed.js';

// handoff: the Operations finished-goods submission {reference, payload: {product, quantity, unit, batch}}.
export function addFinishedGoodsToSales(handoff, receiptReference) {
  if (!integrationAvailable()) return;
  Promise.resolve().then(async () => {
    const idMap = await loadIdMap();
    if (!idMap) return;
    const { product, quantity, batch } = handoff.payload;
    const operationsId = productCatalog.find(item => item.name.toLowerCase() === String(product).toLowerCase())?.id;
    const productId = operationsId && idMap.product.operations?.[operationsId];
    if (!productId || !Number.isSafeInteger(quantity) || quantity <= 0) {
      console.info(`[integration] ${handoff.reference}: "${product}" was not added to Sales stock (no Sales product or invalid quantity).`);
      return;
    }
    let data;
    try { data = JSON.parse(globalThis.localStorage.getItem(salesStorageKey)); } catch { data = null; }
    if (!data) data = emptySalesData();
    if (!isValidSalesData(data)) { console.warn('[integration] Sales data is not valid; finished goods not added.'); return; }
    const id = `SM-PROD-${handoff.reference}`;
    if (data.stockMovements.some(movement => movement.id === id)) return;
    data.stockMovements.push({
      id, productId, direction: 'in', quantity, movementType: 'production-receipt',
      sourceReference: receiptReference || handoff.reference, batchReference: batch, occurredAt: new Date().toISOString(),
    });
    if (!isValidSalesData(data)) { console.warn('[integration] Finished-goods movement rejected by Sales validation.'); return; }
    globalThis.localStorage.setItem(salesStorageKey, JSON.stringify(data));
  }).catch(error => console.warn('[integration] finished goods to Sales failed', error));
}
