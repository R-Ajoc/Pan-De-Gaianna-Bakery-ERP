import test from 'node:test';
import assert from 'node:assert/strict';
import { emptySalesData, salesProducts } from './sales-seed.js';
import { businessDate, deriveDashboardMetrics } from './sales-model.js';
import { CheckoutError, completeWalkInSale, createCheckoutId } from './sales-checkout.js';
import { getPosSnapshot } from '../pos/pos-stock.js';
import { getReceiptHistory } from '../receipts/receipt-model.js';

const sampleCart = [
  { productId: 'PRD-001', name: 'Pandesal', quantity: 2, unitPriceCentavos: 500 },
  { productId: 'PRD-002', name: 'Spanish Bread', quantity: 1, unitPriceCentavos: 1000 },
  { productId: 'PRD-003', name: 'Ensaymada', quantity: 1, unitPriceCentavos: 600 },
];
const fixedNow = new Date('2026-12-07T04:00:00.000Z');

function withStorage({ data = emptySalesData(), writeError = null } = {}, run) {
  const previous = globalThis.localStorage;
  let value = JSON.stringify(data);
  let writes = 0;
  globalThis.localStorage = {
    getItem: () => value,
    setItem: (_key, nextValue) => {
      writes += 1;
      if (writeError) throw writeError;
      value = nextValue;
    },
  };
  try { return run({ read: () => JSON.parse(value), writes: () => writes }); }
  finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

test('successful checkout persists one sale, payment, and movement set in one write', () => {
  withStorage({}, state => {
    const checkoutId = createCheckoutId();
    const result = completeWalkInSale({ cart: sampleCart, cashReceivedCentavos: 10000, checkoutId, now: fixedNow });
    const saved = state.read();
    assert.equal(state.writes(), 1);
    assert.equal(saved.transactions.length, 1);
    assert.equal(saved.payments.length, 1);
    assert.equal(saved.stockMovements.length, 3);
    assert.equal(result.transaction.type, 'walk-in-sale');
    assert.equal(result.transaction.status, 'completed');
    assert.equal(result.transaction.totalCentavos, 2600);
    assert.equal(result.transaction.itemCount, 4);
    assert.equal(result.transaction.businessDate, businessDate(fixedNow));
    assert.equal(result.payment.amountAppliedCentavos, 2600);
    assert.equal(result.payment.cashTenderedCentavos, 10000);
    assert.equal(result.payment.changeCentavos, 7400);
    assert.match(result.transaction.receiptReference, /^RCP-/);
    assert.ok(result.transaction.id);
    assert.ok(result.payment.id);
    assert.equal(new Set([result.transaction.id, result.payment.id, ...saved.stockMovements.map(move => move.id)]).size, 5);
    assert.equal(new Set([result.transaction.reference, result.payment.reference, result.transaction.receiptReference]).size, 3);
    assert.equal(new Set(saved.stockMovements.map(move => move.id)).size, 3);
    assert.deepEqual(saved.stockMovements.map(move => move.quantity), [2, 1, 1]);
    assert.equal(getReceiptHistory(saved).length, 1);
    const stock = getPosSnapshot().availabilityById;
    assert.deepEqual(salesProducts.slice(0, 3).map(product => stock.get(product.productId)), [98, 99, 99]);
    assert.deepEqual(deriveDashboardMetrics(saved, businessDate(fixedNow)), { salesCentavos: 2600, transactionCount: 1, pendingPreOrders: 0, readyForPickup: 0 });
  });
});

test('repeated checkout with the same ID is idempotent and cannot deduct twice', () => {
  withStorage({}, state => {
    const checkoutId = createCheckoutId();
    const request = { cart: sampleCart, cashReceivedCentavos: 10000, checkoutId, now: fixedNow };
    const first = completeWalkInSale(request);
    const second = completeWalkInSale(request);
    assert.equal(first.duplicate, false);
    assert.equal(second.duplicate, true);
    assert.equal(state.writes(), 1);
    assert.equal(state.read().transactions.length, 1);
    assert.equal(state.read().payments.length, 1);
    assert.equal(state.read().stockMovements.length, 3);
    assert.deepEqual(salesProducts.slice(0, 3).map(product => getPosSnapshot().availabilityById.get(product.productId)), [98, 99, 99]);
  });
});

test('idempotency key cannot be reused for a different order', () => {
  withStorage({}, () => {
    const checkoutId = createCheckoutId();
    completeWalkInSale({ cart: sampleCart, cashReceivedCentavos: 10000, checkoutId, now: fixedNow });
    assert.throws(() => completeWalkInSale({ cart: [sampleCart[0]], cashReceivedCentavos: 10000, checkoutId, now: fixedNow }),
      error => error instanceof CheckoutError && error.code === 'IDEMPOTENCY_CONFLICT');
  });
});

test('price and stock changes block checkout without persisting records', () => {
  withStorage({}, state => {
    assert.throws(() => completeWalkInSale({ cart: [{ ...sampleCart[0], unitPriceCentavos: 450 }], cashReceivedCentavos: 10000, checkoutId: createCheckoutId(), now: fixedNow }),
      error => error instanceof CheckoutError && error.code === 'PRICE_CHANGED');
    const reducedStock = emptySalesData();
    reducedStock.stockMovements.push({ id: 'move-test', productId: 'PRD-001', quantity: 99, direction: 'out' });
    const previous = globalThis.localStorage;
    globalThis.localStorage = { getItem: () => JSON.stringify(reducedStock), setItem: () => assert.fail('Invalid checkout must not write.') };
    try {
      assert.throws(() => completeWalkInSale({ cart: [sampleCart[0]], cashReceivedCentavos: 10000, checkoutId: createCheckoutId(), now: fixedNow }),
        error => error instanceof CheckoutError && error.code === 'STOCK_INVALID');
    } finally { globalThis.localStorage = previous; }
    assert.equal(state.writes(), 0);
    assert.equal(state.read().transactions.length, 0);
  });
});

test('storage write failure leaves the prior record untouched for retry', () => {
  withStorage({ writeError: new Error('Quota exceeded') }, state => {
    const checkoutId = createCheckoutId();
    assert.throws(() => completeWalkInSale({ cart: sampleCart, cashReceivedCentavos: 10000, checkoutId, now: fixedNow }),
      error => error instanceof CheckoutError && error.code === 'STORAGE_WRITE_FAILED');
    assert.equal(state.writes(), 1);
    assert.deepEqual(state.read(), emptySalesData());
  });
});

test('invalid cash and empty carts cannot be completed', () => {
  withStorage({}, state => {
    assert.throws(() => completeWalkInSale({ cart: [], cashReceivedCentavos: 10000, checkoutId: createCheckoutId(), now: fixedNow }),
      error => error instanceof CheckoutError && error.code === 'CART_EMPTY');
    assert.throws(() => completeWalkInSale({ cart: sampleCart, cashReceivedCentavos: 100, checkoutId: createCheckoutId(), now: fixedNow }),
      error => error instanceof CheckoutError && error.code === 'PAYMENT_INVALID');
    assert.equal(state.writes(), 0);
  });
});
