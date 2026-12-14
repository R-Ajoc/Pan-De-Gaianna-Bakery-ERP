// New products → Sales: a product made from an approved recipe and registered with a selling price in
// Inventory's Products Database is added to the Sales catalog, so POS and Pre-orders can sell it.
// Sales reads these additions in modules/sales/data/sales-store.js (getSalesCatalog).
import { getIdMap, integrationAvailable } from './id-map.js';
import { recordAudit } from '../../core/api/audit.js';

export const catalogAdditionsKey = 'pan-de-gaianna.sales.catalog-additions.v1';
// Sales' fixed categories are pinned by its tests; recipe products are baked goods.
const CATEGORY = 'Specialty Breads & Packs';
const UNIT = { pcs: 'per piece', piece: 'per piece', packs: 'per pack', pack: 'per pack', loaves: 'per loaf', loaf: 'per loaf', slices: 'per slice', slice: 'per slice', cakes: 'whole cake', cake: 'whole cake' };

export function readCatalogAdditions() {
  try {
    const list = JSON.parse(globalThis.localStorage?.getItem(catalogAdditionsKey));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// products: Inventory's Products Database list. Adds or updates every recipe product that has a price.
export function syncSalesCatalogFromInventory(products) {
  if (!integrationAvailable() || !Array.isArray(products)) return 0;
  const idMap = getIdMap();
  if (!idMap) return 0;
  const additions = readCatalogAdditions();
  let changed = 0;
  for (const product of products) {
    if (!product.operationsId || !(Number(product.price) > 0) || product.status === 'Inactive') continue;
    const productId = idMap.product.operations?.[product.operationsId] || idMap.product.inventory?.[product.sku];
    if (!productId) continue;
    const entry = {
      productId, name: product.name, category: CATEGORY,
      unit: UNIT[String(product.recipe?.outputUnit || '').toLowerCase()] || 'per piece',
      priceCentavos: Math.round(Number(product.price) * 100), initialStock: 0, active: true, sellable: true,
      recipeReference: product.recipe?.id || undefined, inventorySku: product.sku, source: 'Inventory → Products Database',
    };
    const index = additions.findIndex(item => item.productId === productId);
    if (index === -1) { additions.push(entry); changed += 1; recordAudit('Added product to POS', 'Sales', productId, `${product.name} on sale at ₱${Number(product.price).toFixed(2)}.`); }
    else if (JSON.stringify(additions[index]) !== JSON.stringify(entry)) { additions[index] = entry; changed += 1; }
  }
  if (changed) globalThis.localStorage.setItem(catalogAdditionsKey, JSON.stringify(additions));
  return changed;
}
