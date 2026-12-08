import test from 'node:test';
import assert from 'node:assert/strict';
import { retiredSalesProducts, salesCategoryLabels, salesProducts } from './sales-seed.js';
import { getSalesCatalog } from './sales-store.js';
import { getPosSnapshot } from '../pos/pos-stock.js';
import { filterProducts, groupProductsByCategory } from '../pos/pos-model.js';
import { filterPreOrderProducts, normalizePreOrderItems } from '../pre-orders/pre-order-model.js';

const expected = [
  ['Choco lanay', 'Sweet Treats & Snacks', 'per piece', 700],
  ['Crinkles', 'Sweet Treats & Snacks', 'per piece', 700],
  ['Donut', 'Sweet Treats & Snacks', 'per piece', 700],
  ['Polvoron', 'Sweet Treats & Snacks', 'per piece', 700],
  ['Shakoy', 'Sweet Treats & Snacks', 'per piece', 700],
  ['Pan burikat', 'Sweet Treats & Snacks', 'per piece', 800],
  ['Choco german', 'Specialty Breads & Packs', 'per pack', 1200],
  ['Ensaymada', 'Specialty Breads & Packs', 'per piece', 1200],
  ['Kingroll', 'Specialty Breads & Packs', 'per pack', 1200],
  ['Papaya', 'Specialty Breads & Packs', 'per piece', 1200],
  ['Raisin bread', 'Specialty Breads & Packs', 'per piece', 1200],
  ['Star bread', 'Specialty Breads & Packs', 'per piece', 1200],
  ['Banana cake', 'Premium Pastries', 'per slice', 1500],
  ['Torta', 'Premium Pastries', 'per piece', 1500],
  ['Cinamon', 'Premium Pastries', 'per piece', 1800],
  ['Pan de leche', 'Premium Pastries', 'per piece / pack', 2800],
  ['Sliced bread', 'Loaves & Whole Cakes', 'per loaf', 6000],
  ['Banana cake', 'Loaves & Whole Cakes', 'whole cake', 12000],
  ['Softdrinks', 'Beverages', 'per bottle', 2000],
  ['Water bottle', 'Beverages', 'per bottle', 2500],
];

test('active catalog exactly matches all 20 authorized product facts and has unique IDs', () => {
  assert.equal(salesProducts.length, 20);
  assert.deepEqual(salesProducts.map(({ name, category, unit, priceCentavos }) => [name, category, unit, priceCentavos]), expected);
  assert.deepEqual([...new Set(salesProducts.map(product => product.category))], salesCategoryLabels);
  assert.equal(new Set(salesProducts.map(product => product.productId)).size, 20);
  assert.ok(salesProducts.every(product => product.active === true && Number.isSafeInteger(product.initialStock)));
  assert.ok(salesProducts.every(product => !product.name.includes('Pepsi') && !/ice cream|coffee|milo|energen/i.test(product.name)));
  const cakes = salesProducts.filter(product => product.name === 'Banana cake');
  assert.equal(cakes.length, 2);
  assert.notEqual(cakes[0].productId, cakes[1].productId);
  assert.notEqual(cakes[0].unit, cakes[1].unit);
  assert.equal(salesProducts.find(product => product.name === 'Ensaymada').productId, 'PRD-003');
  assert.equal(salesProducts.find(product => product.name === 'Choco german').productId, 'PRD-016');
  assert.equal(salesProducts.find(product => product.name === 'Kingroll').productId, 'PRD-062');
});

test('POS and pre-orders share the same one-page catalog grouped under its five category headings', () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => null, setItem: () => assert.fail('Catalog reads must not write.') };
  try {
    const catalog = getSalesCatalog();
    const snapshot = getPosSnapshot();
    assert.deepEqual(catalog, salesProducts);
    assert.deepEqual(snapshot.products.map(product => product.productId), catalog.map(product => product.productId));
    assert.equal(filterPreOrderProducts(snapshot.products).length, 20);
    assert.equal(filterProducts(snapshot.products, 'Pandesal').length, 0);
    const groups = groupProductsByCategory(snapshot.products, salesCategoryLabels);
    assert.deepEqual(groups.map(group => [group.category, group.products.length]), [
      ['Sweet Treats & Snacks', 6], ['Specialty Breads & Packs', 6], ['Premium Pastries', 4],
      ['Loaves & Whole Cakes', 2], ['Beverages', 2],
    ]);
    assert.equal(groups.flatMap(group => group.products).length, 20);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('new pre-orders snapshot sellable units and integer-centavo price', () => {
  const item = normalizePreOrderItems([{ productId: 'PRD-066', quantity: 2 }], salesProducts).items[0];
  assert.equal(item.productName, 'Banana cake');
  assert.equal(item.unit, 'per slice');
  assert.equal(item.unitPriceCentavos, 1500);
  assert.equal(item.lineSubtotalCentavos, 3000);
  assert.equal(retiredSalesProducts.length, 53);
  assert.ok(retiredSalesProducts.every(product => product.active === false && product.sellable === false));
});
