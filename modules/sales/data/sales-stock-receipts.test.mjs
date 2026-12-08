import test from 'node:test';
import assert from 'node:assert/strict';
import { emptySalesData } from './sales-seed.js';
import { salesStorageKey } from './sales-store.js';
import { recordOperationsStockReceipt } from './sales-stock-receipts.js';
import { getPosSnapshot } from '../pos/pos-stock.js';

function withStorage(run) {
  const previous = globalThis.localStorage;
  const records = new Map([[salesStorageKey, JSON.stringify(emptySalesData())]]);
  globalThis.localStorage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
  };
  try {
    run(records);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

test('Operations stock receipt increases POS availability and is idempotent by request', () => {
  withStorage(records => {
    const receipt = recordOperationsStockReceipt({
      requestReference: 'SRQ-TEST0001',
      productId: 'PRD-071',
      quantity: 12,
      now: new Date('2026-12-08T10:00:00.000Z'),
    });
    assert.equal(receipt.direction, 'in');
    assert.equal(receipt.movementType, 'operations-replenishment');
    assert.equal(getPosSnapshot().availabilityById.get('PRD-071'), 17);
    assert.deepEqual(recordOperationsStockReceipt({
      requestReference: 'SRQ-TEST0001',
      productId: 'PRD-071',
      quantity: 12,
    }), receipt);
    const data = JSON.parse(records.get(salesStorageKey));
    assert.equal(data.stockMovements.length, 1);
  });
});

test('Operations cannot record a duplicate request with a different quantity', () => {
  withStorage(() => {
    recordOperationsStockReceipt({ requestReference: 'SRQ-TEST0002', productId: 'PRD-071', quantity: 3 });
    assert.throws(() => recordOperationsStockReceipt({
      requestReference: 'SRQ-TEST0002', productId: 'PRD-071', quantity: 4,
    }), /different Operations stock receipt/);
  });
});
