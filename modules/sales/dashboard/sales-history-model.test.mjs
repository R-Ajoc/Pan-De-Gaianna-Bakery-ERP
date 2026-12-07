import test from 'node:test';
import assert from 'node:assert/strict';
import { getSalesPeriodHistory, getSalesPeriodRange } from './sales-history-model.js';

const transactions = [
  { reference: 'SAL-MON', status: 'completed', createdAt: '2026-12-07T05:30:00.000Z', totalCentavos: 2500 },
  { reference: 'SAL-SUN', status: 'completed', createdAt: '2026-12-13T04:30:00.000Z', totalCentavos: 10000 },
  { reference: 'SAL-PREV', status: 'completed', createdAt: '2026-12-06T15:00:00.000Z', totalCentavos: 5000 },
  { reference: 'SAL-PENDING', status: 'pending', createdAt: '2026-12-09T05:00:00.000Z', totalCentavos: 9000 },
];

test('daily Sales history filters completed transactions by Manila business date', () => {
  const history = getSalesPeriodHistory(transactions, 'daily', '2026-12-07');
  assert.deepEqual(history.transactions.map(record => record.reference), ['SAL-MON']);
  assert.equal(history.salesCentavos, 2500);
  assert.equal(history.transactionCount, 1);
});

test('weekly Sales history uses Monday through Sunday and sums completed sales', () => {
  assert.deepEqual(getSalesPeriodRange('weekly', '2026-12-13'), { startDate: '2026-12-07', endDate: '2026-12-13' });
  const history = getSalesPeriodHistory(transactions, 'weekly', '2026-12-13');
  assert.deepEqual(history.transactions.map(record => record.reference), ['SAL-SUN', 'SAL-MON']);
  assert.equal(history.salesCentavos, 12500);
  assert.equal(history.transactionCount, 2);
});

test('Sales history rejects unsupported periods and invalid dates', () => {
  assert.throws(() => getSalesPeriodRange('monthly', '2026-12-07'), /period must be daily or weekly/);
  assert.throws(() => getSalesPeriodRange('daily', '2026-02-30'), /valid business date/);
});
