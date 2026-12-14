import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key),
  key: index => [...saved.keys()][index] ?? null, get length() { return saved.size; }};
const link = await import('../purchasing-link.js');

const branchId = 'branch-pan-de-gaianna-main', key = `gis_purchasing_${branchId}`;
saved.set(key, JSON.stringify({requisitions: [{id: 'REQ-1', branchId}], orders: [
  {id: 'PO-1', branchId, vendorName: 'Market stall', date: '2026-12-05', status: 'Pending Finance', financeStatus: 'Pending', requestedBy: 'Ana Cruz',
    items: [{name: 'Cooking oil', qty: 10, unit: 'liters', price: 145}], notes: 'keep me'},
  {id: 'PO-2', branchId, date: '2026-12-01', status: 'Received', items: []},
]}));
saved.set('gis_purchasing_status_samples_v1', 'true'); // Purchasing's own flag under the same prefix

test('lists only orders waiting for Finance, with their total', () => {
  const pending = link.pendingPurchaseOrders();
  assert.deepEqual(pending.map(order => order.id), ['PO-1']);
  assert.equal(link.purchaseOrderTotal(pending[0]), 1450);
});

test('decisions follow the rules and keep Purchasing fields', () => {
  assert.throws(() => link.decidePurchaseOrder('PO-1', branchId, 'Rejected', 'Mia Santos'), /reason/);
  assert.throws(() => link.decidePurchaseOrder('PO-1', branchId, 'Approved', 'ana cruz'), /Another person/);
  link.decidePurchaseOrder('PO-1', branchId, 'Approved', 'Mia Santos');
  const state = JSON.parse(saved.get(key)), order = state.orders[0];
  assert.equal(order.status, 'Approved'); assert.equal(order.financeStatus, 'Approved'); assert.equal(order.financeDecisionBy, 'Mia Santos');
  assert.equal(order.notes, 'keep me'); assert.equal(state.requisitions.length, 1);
  assert.throws(() => link.decidePurchaseOrder('PO-1', branchId, 'Rejected', 'Mia Santos', 'late'), /no longer awaiting/);
  assert.equal(link.pendingPurchaseOrders().length, 0);
});

test('received goods POs and approved utility bills are paid purchases; others are not', () => {
  const otherKey = 'gis_purchasing_branch-test-expenses';
  saved.set(otherKey, JSON.stringify({requisitions: [], orders: [
    {id: 'PO-10', branchId: 'branch-test-expenses', vendorName: 'Maxim', status: 'Received', received: '2026-12-10',
      items: [{name: 'Butter', qty: 2, unit: 'kg', price: 320}]},
    {id: 'PO-11', branchId: 'branch-test-expenses', vendorName: 'Maxim', status: 'Ordered', items: [{name: 'Flour', qty: 1, unit: 'sack', price: 1250}]},
    {id: 'SPO-1', branchId: 'branch-test-expenses', procurementType: 'Service Purchase Order', provider: 'Power Co', status: 'Approved',
      financeDecisionAt: '2026-12-11T01:00:00.000Z', amount: 3500},
    {id: 'SPO-2', branchId: 'branch-test-expenses', procurementType: 'Service Purchase Order', status: 'Pending Finance', amount: 900},
  ]}));
  const paid = link.paidPurchases().filter(purchase => ['PO-10', 'PO-11', 'SPO-1', 'SPO-2'].includes(purchase.reference));
  assert.deepEqual(paid.map(p => [p.reference, p.date, p.amount, p.category]), [
    ['PO-10', '2026-12-10', 640, 'Purchases'],
    ['SPO-1', '2026-12-11', 3500, 'Utilities'],
  ]);
  saved.delete(otherKey);
});
