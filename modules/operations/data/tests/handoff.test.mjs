import test from 'node:test';
import assert from 'node:assert/strict';
import { readHandoffs, submitHandoff } from '../handoff-store.js';

test('mock submissions persist immutable snapshots, deduplicate and do not claim receipt', () => {
  const saved = new Map();
  globalThis.localStorage = {getItem:key=>saved.get(key), setItem:(key,value)=>saved.set(key,value)};
  const payload = {quantity: 10};
  const first = submitHandoff('goods', 'FGT-001', 'Inventory', payload);
  payload.quantity = 12;
  assert.equal(readHandoffs()[0].payload.quantity, 10);
  assert.equal(submitHandoff('goods', 'FGT-001', 'Inventory', {quantity:10}).reference, first.reference);
  assert.equal(readHandoffs().length, 1);
  assert.equal(first.status, 'Submitted (mock)');
  assert.ok(first.submittedAt);
  assert.equal(first.receipt, undefined);
  assert.notEqual(submitHandoff('goods', 'FGT-001', 'Inventory', payload).reference, first.reference);
  globalThis.localStorage.setItem = () => {throw new Error('Storage full');};
  assert.throws(()=>submitHandoff('goods', 'FGT-002', 'Inventory', payload), /Storage full/);
  assert.equal(readHandoffs().length, 2);
  delete globalThis.localStorage;
});
