import { getSalesCatalog, refreshSalesData, salesStorageNotice } from '../data/sales-store.js';
import { retiredSalesProducts } from '../data/sales-seed.js';

export const LOW_STOCK_THRESHOLD = 10;

// Shared shelf stock: starting quantities plus Sales' stock movements. Inventory's receipt of Operations'
// finished goods adds to it (integration/services/finished-goods.js), and Inventory → Product Stock shows it.
export function getPosSnapshot() {
  const data = refreshSalesData();
  if (salesStorageNotice) throw new Error(`Sales catalog/stock data is unavailable: ${salesStorageNotice}`);
  const catalog = getSalesCatalog();

  const productById = new Map();
  for (const source of catalog) {
    if (typeof source.productId !== 'string' || !source.productId.trim() || typeof source.name !== 'string' || !source.name.trim()
      || typeof source.category !== 'string' || !source.category.trim()
      || !Number.isSafeInteger(source.priceCentavos) || source.priceCentavos < 0
      || !Number.isSafeInteger(source.initialStock) || source.initialStock < 0) {
      throw new Error('The demo product catalog contains an invalid record.');
    }
    if (productById.has(source.productId)) throw new Error(`Duplicate product ID in the catalog: ${source.productId}.`);
    productById.set(source.productId, { ...source, sellable: source.sellable !== false });
  }

  const historicalById = new Map();
  for (const source of retiredSalesProducts) {
    if (productById.has(source.productId) || historicalById.has(source.productId)) throw new Error(`Duplicate product ID in the historical catalog: ${source.productId}.`);
    historicalById.set(source.productId, { ...source, sellable: false });
  }

  const availabilityById = new Map([...productById.values()].map(product => [product.productId, product.initialStock]));
  const historicalAvailabilityById = new Map([...historicalById.values()].map(product => [product.productId, product.initialStock]));
  for (const movement of data.stockMovements) {
    if (!movement || (!productById.has(movement.productId) && !historicalById.has(movement.productId)) || !Number.isSafeInteger(movement.quantity)
      || movement.quantity <= 0 || !['in', 'out'].includes(movement.direction)) {
      throw new Error('Sales stock movements contain an unsupported record; availability is blocked pending review.');
    }
    const target = productById.has(movement.productId) ? availabilityById : historicalAvailabilityById;
    const current = target.get(movement.productId);
    const next = movement.direction === 'in' ? current + movement.quantity : current - movement.quantity;
    if (!Number.isSafeInteger(next) || next < 0) throw new Error(`Stock records for ${movement.productId} are inconsistent.`);
    target.set(movement.productId, next);
  }

  const products = [...productById.values()].map(product => {
    const availableQuantity = availabilityById.get(product.productId);
    return { ...product, availableQuantity, stockStatus: availableQuantity === 0 ? 'out' : availableQuantity <= LOW_STOCK_THRESHOLD ? 'low' : 'in' };
  });
  const historicalProducts = [...historicalById.values()].map(product => ({
    ...product,
    availableQuantity: historicalAvailabilityById.get(product.productId),
  }));
  return { products, availabilityById, historicalProducts, historicalAvailabilityById, salesData: data };
}
