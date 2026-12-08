import test from 'node:test';
import assert from 'node:assert/strict';
import { productIconFor } from './product-icons.js';

test('product cards use category-specific icons for beverages, drinks, and ice cream', () => {
  assert.equal(productIconFor({ category: 'bread', name: 'Selecta Creamdae' }), 'product-ice-cream.svg');
  assert.equal(productIconFor({ category: 'bread', name: 'Cornetto Disc' }), 'product-ice-cream.svg');
  assert.equal(productIconFor({ category: 'ice-cream', name: 'Supreme Rocky Road' }), 'product-ice-cream.svg');
  assert.equal(productIconFor({ category: 'drinks', name: 'Mountain Dew 1.5L' }), 'product-drinks.svg');
  assert.equal(productIconFor({ category: 'beverages', name: 'Coffee (Cup)' }), 'product-coffee.svg');
  assert.equal(productIconFor({ category: 'Beverages', name: 'Softdrinks' }), 'product-drinks.svg');
  assert.equal(productIconFor({ category: 'Beverages', name: 'Water bottle' }), 'product-drinks.svg');
  assert.equal(productIconFor({ category: 'bread', name: 'Coke Mismo' }), 'product-drinks.svg');
  assert.equal(productIconFor({ category: 'bread', name: 'King Roll' }), 'product-bread.svg');
});
