// Finished goods: bread that Operations produced and Inventory received goes onto Sales' shelf stock.
// Sales computes availability from its own stock movements (modules/sales/pos/pos-stock.js), so a
// received batch is recorded there as an "in" movement.
import { getIdMap, integrationAvailable } from './id-map.js';
import { productCatalog } from '../../modules/operations/data/product-catalog.js';
import { getRecipeProducts } from '../../modules/operations/data/recipe-workflow.js';
import { salesStorageKey, getSalesCatalog } from '../../modules/sales/data/sales-store.js';
import { isValidSalesData } from '../../modules/sales/data/sales-model.js';
import { emptySalesData } from '../../modules/sales/data/sales-seed.js';
import { recordAudit } from '../../core/api/audit.js';
import { addSalesNotification } from './sales-notifications.js';

// handoff: the Operations finished-goods submission {reference, payload: {product, quantity, unit, batch}}.
export function addFinishedGoodsToSales(handoff, receiptReference) {
  if (!integrationAvailable()) return;
  try {
    const idMap = getIdMap();
    if (!idMap) return;
    const { product, quantity, batch } = handoff.payload;
    // Operations' catalog plus products created by approved recipes (e.g. PRDCT-022).
    const operationsId = [...productCatalog, ...getRecipeProducts()].find(item => item.name.toLowerCase() === String(product).toLowerCase())?.id;
    const productId = operationsId && idMap.product.operations?.[operationsId];
    if (!productId || !Number.isSafeInteger(quantity) || quantity <= 0) {
      console.info(`[integration] ${handoff.reference}: "${product}" was not added to Sales stock (no Sales product or invalid quantity).`);
      return;
    }
    if (!getSalesCatalog().some(item => item.productId === productId)) {
      console.info(`[integration] ${product} (${productId}) is not in the Sales catalog yet: give it a selling price in Inventory → Products Database.`);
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
    // Tell the cashier: the bell in the Sales header lists it.
    try {
      const salesName = getSalesCatalog().find(item => item.productId === productId)?.name || product;
      addSalesNotification({
        id: `NTF-${handoff.reference}`,
        title: `${quantity} ${salesName} added to stock`,
        detail: `Fresh from production batch ${batch || handoff.reference}, received by Inventory${receiptReference ? ` (${receiptReference})` : ''}. Ready to sell in Point of Sale.`,
        href: 'pos/pos.html',
      });
    } catch (error) {
      console.warn('[integration] Sales notification not saved', error);
    }
    recordAudit('Received finished goods', 'Inventory', receiptReference || handoff.reference, `${quantity} ${product} (${productId}) added to Sales stock.`);
  } catch (error) {
    console.warn('[integration] finished goods to Sales failed', error);
  }
}
