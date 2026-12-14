import { emptySalesData, salesProducts } from './sales-seed.js';
import { isValidSalesData } from './sales-model.js';

export const salesStorageKey = 'pan-de-gaianna.sales.v1';
let cachedData;
export let salesStorageNotice = '';

function clone(value) { return structuredClone(value); }

export function getSalesData() {
  if (cachedData) return clone(cachedData);
  try {
    if (!globalThis.localStorage) throw new Error('Storage unavailable');
    const raw = localStorage.getItem(salesStorageKey);
    if (raw === null) {
      salesStorageNotice = '';
      return cachedData = emptySalesData();
    }
    const parsed = JSON.parse(raw);
    if (!isValidSalesData(parsed)) throw new Error('Saved Sales data has an unsupported shape.');
    salesStorageNotice = '';
    return cachedData = parsed;
  } catch (error) {
    salesStorageNotice = error instanceof SyntaxError ? 'Saved Sales data could not be read because it is invalid JSON.' : error.message === 'Storage unavailable' ? 'Browser storage is unavailable; records cannot be saved.' : error.message;
    // Keep the in-memory view empty and never overwrite the unrecognized stored value.
    return cachedData = emptySalesData();
  }
}

// Products added after release: recipes approved by the Manager and registered with a price by
// Inventory (integration/services/sales-catalog.js). They start at 0 stock; received batches add stock.
export const catalogAdditionsKey = 'pan-de-gaianna.sales.catalog-additions.v1';
function catalogAdditions() {
  try {
    const list = JSON.parse(globalThis.localStorage?.getItem(catalogAdditionsKey));
    if (!Array.isArray(list)) return [];
    const known = new Set(salesProducts.map(product => product.productId));
    return list.filter(product => product && typeof product.productId === 'string' && !known.has(product.productId)
      && typeof product.name === 'string' && typeof product.category === 'string'
      && Number.isSafeInteger(product.priceCentavos) && product.priceCentavos > 0 && Number.isSafeInteger(product.initialStock));
  } catch {
    return [];
  }
}

export function getSalesCatalog() {
  getSalesData();
  if (salesStorageNotice) throw new Error(`Sales catalog is unavailable: ${salesStorageNotice}`);
  return [...structuredClone(salesProducts), ...catalogAdditions()];
}

export function saveSalesData(data) {
  if (!isValidSalesData(data)) throw new TypeError('Sales data failed validation.');
  try {
    if (!globalThis.localStorage) throw new Error('Browser storage is unavailable.');
    localStorage.setItem(salesStorageKey, JSON.stringify(data));
    cachedData = clone(data);
    salesStorageNotice = '';
    return clone(cachedData);
  } catch {
    throw new Error('Browser storage is unavailable. Changes were not saved.');
  }
}

export function refreshSalesData() {
  cachedData = undefined;
  return getSalesData();
}
