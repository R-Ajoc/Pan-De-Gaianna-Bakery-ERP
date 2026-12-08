import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completeSalesReplenishmentRequest,
  createSalesReplenishmentRequest,
  getSalesReplenishmentState,
  markSalesNotificationsRead,
  reviewSalesReplenishmentRequest,
  salesReplenishmentStorageKey,
} from './sales-replenishment.js';

function withStorage(run) {
  const previous = globalThis.localStorage;
  const records = new Map();
  globalThis.localStorage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
  };
  try {
    run();
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

const product = {
  productId: 'PRD-071',
  productName: 'Banana cake',
  category: 'Loaves & Whole Cakes',
  unit: 'whole cake',
  currentStock: 2,
  requestedQuantity: 8,
};

test('replenishment requires manager approval before Operations can release stock', () => {
  withStorage(() => {
    const request = createSalesReplenishmentRequest(product);
    assert.equal(request.status, 'pending-manager');
    assert.throws(() => completeSalesReplenishmentRequest(request.id, { quantity: 8 }), /manager-approved/);
    const approved = reviewSalesReplenishmentRequest(request.id, { decision: 'approved', note: 'Approved.' });
    assert.equal(approved.status, 'approved-for-operations');
    const released = completeSalesReplenishmentRequest(request.id, { quantity: 6 });
    assert.equal(released.status, 'fulfilled');
    assert.equal(released.operationsRelease.quantity, 6);
    assert.equal(completeSalesReplenishmentRequest(request.id, { quantity: 6 }).status, 'fulfilled');
    assert.equal(getSalesReplenishmentState().events.map(event => event.type).join(','), 'manager-approved,operations-released');
  });
});

test('rejected requests cannot be released and their response is visible to Sales', () => {
  withStorage(() => {
    const request = createSalesReplenishmentRequest(product);
    reviewSalesReplenishmentRequest(request.id, { decision: 'rejected', note: 'Please verify demand.' });
    assert.throws(() => completeSalesReplenishmentRequest(request.id, { quantity: 8 }), /manager-approved/);
    const state = getSalesReplenishmentState();
    assert.equal(state.requests[0].status, 'rejected');
    assert.equal(state.events[0].type, 'manager-rejected');
    assert.equal(state.events[0].readAt, null);
    markSalesNotificationsRead();
    assert.ok(getSalesReplenishmentState().events[0].readAt);
  });
});

test('active duplicate requests and repeated manager decisions are blocked', () => {
  withStorage(() => {
    const request = createSalesReplenishmentRequest(product);
    assert.throws(() => createSalesReplenishmentRequest(product), /already awaiting/);
    reviewSalesReplenishmentRequest(request.id, { decision: 'approved' });
    assert.throws(() => reviewSalesReplenishmentRequest(request.id, { decision: 'rejected', note: 'No.' }), /Only requests awaiting/);
  });
});

test('malformed shared storage is reported rather than replaced', () => {
  withStorage(() => {
    globalThis.localStorage.setItem(salesReplenishmentStorageKey, '{invalid');
    assert.throws(() => getSalesReplenishmentState(), /invalid saved data/);
  });
});
