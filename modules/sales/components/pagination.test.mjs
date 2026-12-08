import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PAGE_SIZE, paginateItems } from './pagination.js';

test('pagination limits results to ten and selects the requested page', () => {
  const items = Array.from({ length: 25 }, (_, index) => index + 1);
  const second = paginateItems(items, 2);
  assert.equal(DEFAULT_PAGE_SIZE, 10);
  assert.deepEqual(second.items, items.slice(10, 20));
  assert.equal(second.page, 2);
  assert.equal(second.pageCount, 3);
  assert.equal(second.totalItems, 25);
});

test('pagination clamps a stale page and handles an empty list', () => {
  assert.deepEqual(paginateItems([1, 2, 3], 8), { items: [1, 2, 3], page: 1, pageCount: 1, totalItems: 3 });
  assert.deepEqual(paginateItems([], 1), { items: [], page: 1, pageCount: 0, totalItems: 0 });
});

test('pagination rejects invalid page inputs', () => {
  assert.throws(() => paginateItems([], 0), /positive integer/);
  assert.throws(() => paginateItems([], 1, 0), /from 1 to 10/);
  assert.throws(() => paginateItems([], 1, 11), /from 1 to 10/);
});
