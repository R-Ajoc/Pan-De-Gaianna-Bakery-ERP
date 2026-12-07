import test from 'node:test';
import assert from 'node:assert/strict';
import { emptySalesData } from './sales-seed.js';
import { businessDate, deriveDashboardMetrics, isValidSalesData } from './sales-model.js';
import { confirmPreOrder } from './sales-preorder.js';
import { collectPreOrder, markPreOrderReady, PreOrderFulfillmentError } from './sales-fulfillment.js';
import { getReceiptRecord } from '../receipts/receipt-model.js';
import { getPosSnapshot } from '../pos/pos-stock.js';

const now = new Date('2026-12-07T04:00:00.000Z');
const request = {
  requestId: 'POR-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB', now,
  customer: { firstName: 'Fictional', lastName: 'Customer', contactNumber: '09171234567' },
  pickupDate: '2026-12-08', pickupTime: '09:30',
  items: [{ productId: 'PRD-001', quantity: 1 }],
  amountPaidCentavos: 250, cashTenderedCentavos: 300,
};

function withStorage({ data = emptySalesData(), writeError = null } = {}, run) {
  const previous = globalThis.localStorage;
  let raw = JSON.stringify(data);
  let writes = 0;
  globalThis.localStorage = {
    getItem: () => raw,
    setItem: (_key, value) => {
      writes++;
      if (writeError) throw writeError;
      raw = value;
    },
  };
  try { return run({ read: () => JSON.parse(raw), writes: () => writes }); }
  finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

test('pickup writes one completed sale, balance payment, and stock issue; duplicate collection is blocked', () => {
  withStorage({}, state => {
    const saved = confirmPreOrder(request);
    markPreOrderReady(saved.preOrder.reference, now);
    const result = collectPreOrder({ reference: saved.preOrder.reference, cashTenderedCentavos: 300, now });
    const data = state.read();

    assert.equal(state.writes(), 3);
    assert.equal(data.preOrders[0].status, 'collected');
    assert.equal(data.preOrders[0].fulfillmentStatus, 'complete');
    assert.equal(data.preOrders[0].amountPaidCentavos, 250);
    assert.equal(data.preOrders[0].balancePaidCentavos, 250);
    assert.equal(data.preOrders[0].remainingBalanceCentavos, 0);
    assert.equal(data.transactions.length, 1);
    assert.equal(data.transactions[0].type, 'pre-order-fulfillment');
    assert.equal(data.transactions[0].totalCentavos, 500);
    assert.equal(data.payments.length, 2);
    assert.equal(data.payments[1].amountAppliedCentavos, 250);
    assert.equal(data.payments[1].changeCentavos, 50);
    assert.equal(data.stockMovements.length, 1);
    assert.equal(data.stockMovements[0].movementType, 'pre-order-fulfillment');
    assert.equal(getPosSnapshot().availabilityById.get('PRD-001'), 99);
    assert.equal(deriveDashboardMetrics(data, businessDate(now)).salesCentavos, 500);
    assert.equal(getReceiptRecord(data, result.transaction.reference).payments.length, 2);
    assert.equal(isValidSalesData(data), true);

    assert.throws(() => collectPreOrder({ reference: saved.preOrder.reference, cashTenderedCentavos: 300, now }),
      error => error instanceof PreOrderFulfillmentError && error.code === 'ALREADY_COLLECTED');
    assert.equal(state.writes(), 3);
    assert.equal(state.read().transactions.length, 1);
    assert.equal(state.read().stockMovements.length, 1);
  });
});

test('fully prepaid pickup creates no zero-value payment', () => {
  withStorage({}, state => {
    const prepaid = { ...request, requestId: 'POR-CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', amountPaidCentavos: 500, cashTenderedCentavos: 500 };
    const saved = confirmPreOrder(prepaid);
    markPreOrderReady(saved.preOrder.reference, now);
    const result = collectPreOrder({ reference: saved.preOrder.reference, now });
    const data = state.read();

    assert.equal(result.payment, null);
    assert.equal(data.payments.length, 1);
    assert.equal(data.payments[0].purpose, 'pre-order-deposit');
    assert.equal(data.preOrders[0].balancePaidCentavos, 0);
    assert.equal(data.transactions[0].paymentReference, data.payments[0].reference);
    assert.equal(isValidSalesData(data), true);
  });
});

test('insufficient stock or cash leaves pickup uncharged and incomplete', () => {
  withStorage({}, state => {
    const overStock = {
      ...request, requestId: 'POR-DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD',
      items: [{ productId: 'PRD-001', quantity: 101 }],
      amountPaidCentavos: 25250, cashTenderedCentavos: 25250,
    };
    const saved = confirmPreOrder(overStock);
    markPreOrderReady(saved.preOrder.reference, now);
    const writesBefore = state.writes();

    assert.throws(() => collectPreOrder({ reference: saved.preOrder.reference, cashTenderedCentavos: 100000, now }),
      error => error instanceof PreOrderFulfillmentError && error.code === 'INSUFFICIENT_STOCK');
    assert.equal(state.writes(), writesBefore);
    assert.equal(state.read().preOrders[0].status, 'ready');
    assert.equal(state.read().transactions.length, 0);
    assert.equal(state.read().payments.length, 1);
    assert.equal(state.read().stockMovements.length, 0);

    assert.throws(() => collectPreOrder({ reference: saved.preOrder.reference, cashTenderedCentavos: 1, now }),
      error => error instanceof PreOrderFulfillmentError && error.code === 'INSUFFICIENT_STOCK');
  });
});

test('insufficient balance payment and invalid status do not write fulfillment records', () => {
  withStorage({}, state => {
    const saved = confirmPreOrder(request);
    assert.throws(() => collectPreOrder({ reference: saved.preOrder.reference, cashTenderedCentavos: 300, now }),
      error => error instanceof PreOrderFulfillmentError && error.code === 'NOT_READY');
    markPreOrderReady(saved.preOrder.reference, now);
    const writesBefore = state.writes();
    assert.throws(() => collectPreOrder({ reference: saved.preOrder.reference, cashTenderedCentavos: 249, now }),
      error => error instanceof PreOrderFulfillmentError && error.code === 'CASH_INSUFFICIENT');
    assert.equal(state.writes(), writesBefore);
    assert.equal(state.read().transactions.length, 0);
    assert.equal(state.read().payments.length, 1);
    assert.equal(state.read().stockMovements.length, 0);
  });
});
