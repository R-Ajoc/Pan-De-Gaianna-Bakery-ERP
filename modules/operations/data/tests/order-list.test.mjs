import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allMaterialsIssued,
  materialReceiptStatus,
  orderNextAction,
  filterOrderWorklist,
} from '../../production-orders/order-list.js';
import { startBlocker } from '../production-orders-model.js';

function order(overrides = {}) {
  return {
    reference: 'PO-001',
    batchReference: 'PRD-001',
    planReference: 'PLN-001',
    product: 'Star bread',
    date: '2026-12-07',
    startTime: '05:00',
    status: 'Ready',
    planningStatus: 'Confirmed',
    authorized: true,
    receiptAcknowledged: true,
    stage: 'Awaiting start',
    materials: [{ name: 'Flour', required: 10, issued: 10, unit: 'kg' }],
    ...overrides,
  };
}

test('order worklist scopes Today, Active and All independently and sorts earliest first', () => {
  const orders = [
    order({ reference: 'PO-003', date: '2026-12-08' }),
    order({ reference: 'PO-002', startTime: '08:00', status: 'On hold' }),
    order({ reference: 'PO-004', status: 'Completed' }),
    order({ reference: 'PO-005', date: '2026-12-06', status: 'Cancelled' }),
    order(),
  ];
  const references = options => filterOrderWorklist(orders, options).map(item => item.reference);
  assert.deepEqual(references({ view: 'today', today: '2026-12-07' }), [
    'PO-001', 'PO-004', 'PO-002',
  ]);
  assert.deepEqual(references({ view: 'active' }), ['PO-001', 'PO-002', 'PO-003']);
  assert.deepEqual(references({ view: 'all' }), [
    'PO-005', 'PO-001', 'PO-004', 'PO-002', 'PO-003',
  ]);
  assert.deepEqual(references({ view: 'today', today: '2099-01-01' }), []);
});

test('worklist filters combine with view and retain plan and batch searches', () => {
  const orders = [order(), order({ reference: 'PO-002', planReference: 'PLN-002' })];
  assert.equal(filterOrderWorklist(orders, {
    view: 'all', query: 'PLN-002', date: '2026-12-07', status: 'Ready',
  })[0].reference, 'PO-002');
  assert.equal(filterOrderWorklist(orders, { view: 'all', query: 'PRD-001' }).length, 2);
  assert.equal(filterOrderWorklist(orders, { view: 'active', status: 'Completed' }).length, 0);
});

test('material receipt distinguishes unissued, partial, issued and acknowledged records', () => {
  assert.equal(materialReceiptStatus(order({ materials: [] })), 'Awaiting issuance');
  assert.equal(allMaterialsIssued(order({ materials: [] })), false);
  assert.equal(materialReceiptStatus(order({
    materials: [{ required: 10, issued: 0 }],
  })), 'Awaiting issuance');
  assert.equal(materialReceiptStatus(order({
    materials: [{ required: 10, issued: 4 }],
  })), 'Partially issued');
  assert.equal(materialReceiptStatus(order({ receiptAcknowledged: false })), 'Awaiting acknowledgement');
  assert.equal(materialReceiptStatus(order()), 'Acknowledged');
});

test('next action follows issuance, acknowledgement and the existing start guard', () => {
  assert.equal(orderNextAction(order({
    materials: [{ required: 10, issued: 0 }], receiptAcknowledged: false,
  })).type, 'materials');
  assert.equal(orderNextAction(order({ receiptAcknowledged: false })).type, 'acknowledge');
  assert.equal(orderNextAction(order()).type, 'start');
  for (const changes of [
    { authorized: false },
    { planningStatus: 'Draft' },
    { status: 'On hold' },
  ]) {
    const blocked = order(changes);
    assert.equal(orderNextAction(blocked).type, 'overview');
    assert.equal(orderNextAction(blocked).reason, startBlocker(blocked));
  }
});

test('closed orders are read-only and pending cancellation never offers a production start', () => {
  for (const status of ['Completed', 'Cancelled']) {
    assert.equal(orderNextAction(order({ status })).type, 'none');
  }
  assert.equal(orderNextAction(order({
    cancellationRequest: { status: 'Awaiting Manager review' },
  })).type, 'none');
  assert.equal(orderNextAction(order({ status: 'In progress', stage: 'Baking' })).type, 'method');
  assert.equal(orderNextAction(order({
    status: 'In progress', cancellationRequest: { status: 'Awaiting Manager review' },
  })).type, 'method');
});
