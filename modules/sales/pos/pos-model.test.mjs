import test from 'node:test';
import assert from 'node:assert/strict';
import { salesProducts } from '../data/sales-seed.js';
import { getPosSnapshot } from './pos-stock.js';
import { calculateCart, filterProducts, getStockAlerts, quantityError, validateCartForPayment } from './pos-model.js';

const catalog = salesProducts.map(product => ({ ...product, sellable: true }));

test('catalog search is case-insensitive and category filters combine with product ID/name search', () => {
  assert.equal(salesProducts.length, 20);
  assert.deepEqual([...new Set(salesProducts.map(product => product.category))], ['Sweet Treats & Snacks', 'Specialty Breads & Packs', 'Premium Pastries', 'Loaves & Whole Cakes', 'Beverages']);
  assert.deepEqual(filterProducts(catalog, 'CHOCO LANAY'), [catalog[0]]);
  assert.deepEqual(filterProducts(catalog, 'prd-003'), [catalog[7]]);
  assert.deepEqual(filterProducts(catalog, '', 'Specialty Breads & Packs'), catalog.filter(product => product.category === 'Specialty Breads & Packs'));
  const beverages = filterProducts(catalog, '', 'Beverages');
  assert.deepEqual(beverages.map(product => product.name), ['Softdrinks', 'Water bottle']);
  assert.deepEqual(beverages.map(product => product.priceCentavos), [2000, 2500]);
  assert.deepEqual(beverages.map(product => product.unit), ['per bottle', 'per bottle']);
  assert.deepEqual(filterProducts(catalog, 'pandesal'), []);
});

test('cart calculations use integer centavos for all lines and grand total', () => {
  assert.deepEqual(calculateCart([]), { lines: [], totalQuantity: 0, subtotalCentavos: 0, totalCentavos: 0 });
  const result = calculateCart([
    { productId: 'PRD-001', name: 'Pandesal', quantity: 2, unitPriceCentavos: 500 },
    { productId: 'PRD-002', name: 'Spanish Bread', quantity: 1, unitPriceCentavos: 1000 },
    { productId: 'PRD-003', name: 'Ensaymada', quantity: 1, unitPriceCentavos: 600 },
  ]);
  assert.equal(result.totalQuantity, 4);
  assert.deepEqual(result.lines.map(line => line.lineSubtotalCentavos), [1000, 1000, 600]);
  assert.equal(result.subtotalCentavos, 2600);
  assert.equal(result.totalCentavos, 2600);
  const changedQuantity = result.lines.map(line => ({ ...line }));
  changedQuantity[0].quantity = 3;
  assert.equal(calculateCart(changedQuantity).totalCentavos, 3100);
  changedQuantity[0].quantity = 2;
  assert.equal(calculateCart(changedQuantity).totalCentavos, 2600);
  assert.equal(calculateCart(changedQuantity.filter(line => line.productId !== 'PRD-003')).totalCentavos, 2000);
  assert.throws(() => calculateCart([{ quantity: 1.5, unitPriceCentavos: 500 }]), /invalid quantity/);
});

test('quantities reject zero, negatives, decimals, and values above availability', () => {
  for (const invalid of [0, -1, 1.5, NaN, '2']) assert.match(quantityError(invalid, 100), /positive whole-number/);
  assert.equal(quantityError(100, 100), '');
  assert.match(quantityError(101, 100), /Only 100 available/);
  assert.match(quantityError(1, 0), /Only 0 available/);
});

test('stock alerts include low and out-of-stock products only', () => {
  assert.deepEqual(getStockAlerts([
    { productId: 'in-stock', stockStatus: 'in' },
    { productId: 'low-stock', stockStatus: 'low' },
    { productId: 'out-of-stock', stockStatus: 'out' },
  ]).map(product => product.productId), ['low-stock', 'out-of-stock']);
});

test('payment validation rejects empty carts, out-of-stock lines, and removed products', () => {
  const availability = new Map([['PRD-056', 100], ['PRD-057', 0]]);
  assert.equal(validateCartForPayment([], catalog, availability).valid, false);
  const outOfStock = validateCartForPayment([{ productId: 'PRD-057', name: 'Crinkles', quantity: 1, unitPriceCentavos: 700 }], catalog, availability);
  assert.equal(outOfStock.valid, false);
  assert.match(outOfStock.errors.join(' '), /Only 0 available/);
  const removed = validateCartForPayment([{ productId: 'OLD', name: 'Old item', quantity: 1, unitPriceCentavos: 100 }], catalog, new Map());
  assert.match(removed.errors.join(' '), /no longer available/);
  const unsellableCatalog = catalog.map(item => item.productId === 'PRD-056' ? { ...item, sellable: false } : item);
  const unsellable = validateCartForPayment([{ productId: 'PRD-056', name: 'Choco lanay', quantity: 1, unitPriceCentavos: 700 }], unsellableCatalog, new Map([['PRD-056', 100]]));
  assert.match(unsellable.errors.join(' '), /no longer available/);
});

test('payment validation requires review if the current product price differs', () => {
  const changedCatalog = catalog.map(item => item.productId === 'PRD-056' ? { ...item, priceCentavos: 750 } : item);
  const result = validateCartForPayment([{ productId: 'PRD-056', name: 'Choco lanay', quantity: 2, unitPriceCentavos: 700 }], changedCatalog, new Map([['PRD-056', 100]]));
  assert.equal(result.valid, false);
  assert.equal(result.priceChanges[0].currentPriceCentavos, 750);
});

test('local stock adapter reads demo quantities without writing Sales records', () => {
  const previous = globalThis.localStorage;
  let writes = 0;
  globalThis.localStorage = { getItem: () => null, setItem: () => { writes += 1; } };
  try {
    const snapshot = getPosSnapshot();
    assert.equal(snapshot.products.length, 20);
    assert.deepEqual(snapshot.products.slice(0, 3).map(product => product.availableQuantity), [100, 100, 100]);
    assert.deepEqual(snapshot.products.slice(0, 3).map(product => product.stockStatus), ['in', 'in', 'in']);
    assert.equal(snapshot.products.find(product => product.name === 'Softdrinks').availableQuantity, 48);
    assert.equal(snapshot.historicalProducts.find(product => product.name === 'Pepsi 1.5L').availableQuantity, 27);
    assert.equal(snapshot.historicalProducts.find(product => product.name === 'Supreme Rocky Road 1.4L').availableQuantity, 15);
    assert.equal(writes, 0);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('local stock adapter applies recorded in/out movements and marks zero availability', () => {
  const previous = globalThis.localStorage;
  const records = { version: 1, transactions: [], preOrders: [], payments: [], stockMovements: [
    { productId: 'PRD-056', direction: 'out', quantity: 100 },
    { productId: 'PRD-001', direction: 'out', quantity: 1 },
  ] };
  globalThis.localStorage = { getItem: () => JSON.stringify(records), setItem: () => assert.fail('Availability reads must not write records.') };
  try {
    const snapshot = getPosSnapshot();
    assert.equal(snapshot.availabilityById.get('PRD-056'), 0);
    assert.equal(snapshot.products[0].stockStatus, 'out');
    assert.equal(snapshot.historicalAvailabilityById.get('PRD-001'), 99);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('storage access failures block sellable availability', () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => { throw new Error('Storage denied'); }, setItem: () => {} };
  try {
    assert.throws(() => getPosSnapshot(), /Sales catalog\/stock data is unavailable/);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('invalid Sales storage blocks availability rather than inventing fallback stock', () => {
  const previous = globalThis.localStorage;
  let stored = '{broken';
  let writes = 0;
  globalThis.localStorage = { getItem: () => stored, setItem: () => { writes += 1; } };
  try {
    assert.throws(() => getPosSnapshot(), /Sales catalog\/stock data is unavailable/);
    assert.equal(writes, 0);
    stored = JSON.stringify({ version: 1, transactions: [], preOrders: [], payments: [], stockMovements: [] });
    assert.equal(getPosSnapshot().products.length, 20);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});
