import test from 'node:test';
import assert from 'node:assert/strict';
import { getReceiptHistory, getReceiptRecord, searchReceiptHistory } from './receipt-model.js';

const earlier = { reference: 'SAL-OLD', receiptReference: 'RCP-OLD', status: 'completed', createdAt: '2026-12-06T01:00:00.000Z', paymentReference: 'PAY-OLD', totalCentavos: 3500, items: [{ productName: 'Pandesal', unitPriceCentavos: 500 }] };
const latest = { reference: 'SAL-NEW', receiptReference: 'RCP-NEW', status: 'completed', createdAt: '2026-12-07T01:00:00.000Z', paymentReference: 'PAY-NEW', totalCentavos: 500, items: [{ productName: 'Pandesal', unitPriceCentavos: 500 }] };
const source = {
  transactions: [earlier, { ...latest, reference: 'DRAFT', status: 'draft', receiptReference: 'RCP-DRAFT' }, latest],
  payments: [{ reference: 'PAY-OLD', transactionReference: 'SAL-OLD' }, { reference: 'PAY-NEW', transactionReference: 'SAL-NEW' }],
};

test('receipt history includes only completed saved sales with references and sorts newest first', () => {
  const history = getReceiptHistory(source);
  assert.deepEqual(history.map(record => record.transaction.reference), ['SAL-NEW', 'SAL-OLD']);
  assert.equal(history[0].payment.reference, 'PAY-NEW');
});

test('receipt search matches receipt and transaction references', () => {
  const history = getReceiptHistory(source);
  assert.deepEqual(searchReceiptHistory(history, 'rcp-old').map(record => record.transaction.reference), ['SAL-OLD']);
  assert.deepEqual(searchReceiptHistory(history, 'sal-new').map(record => record.transaction.reference), ['SAL-NEW']);
  assert.deepEqual(searchReceiptHistory(history, 'missing'), []);
});

test('receipt lookup returns the saved records without changing historical price snapshots', () => {
  const before = structuredClone(source);
  const result = getReceiptRecord(source, 'SAL-OLD');
  assert.equal(result.transaction.items[0].unitPriceCentavos, 500);
  assert.equal(result.payment.reference, 'PAY-OLD');
  assert.deepEqual(source, before);
  assert.equal(getReceiptRecord(source, 'DRAFT'), null);
});
