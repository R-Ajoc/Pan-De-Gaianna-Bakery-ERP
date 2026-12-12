import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key),
  key: index => [...saved.keys()][index] ?? null, get length() { return saved.size; }};
const sales = await import('../sales-link.js');
const cash = await import('../cash.js');
const reports = await import('../reports.js');

// Cash payments as Sales' POS saves them (centavos). 9 pm Dec 5 UTC is Dec 6 in Manila.
const payment = (reference, centavos, paidAt, status = 'paid') => ({id: reference, reference, transactionReference: `SAL-${reference}`, method: 'cash', status,
  amountAppliedCentavos: centavos, cashTenderedCentavos: centavos, changeCentavos: 0, paidAt});
saved.set(sales.salesKey, JSON.stringify({version: 1, transactions: [], preOrders: [], stockMovements: [], payments: [
  payment('P1', 120000, '2026-12-05T02:00:00.000Z'), payment('P2', 30000, '2026-12-05T05:00:00.000Z'),
  payment('P3', 50000, '2026-12-05T21:00:00.000Z'), payment('P4', 99900, '2026-12-05T03:00:00.000Z', 'pending')]}));

test('paid Sales payments become one cash collection per Manila business day', () => {
  assert.deepEqual(sales.dailySales(), [
    {reference: 'SALES-2026-12-05', date: '2026-12-05', receipts: 2, amount: 1500},
    {reference: 'SALES-2026-12-06', date: '2026-12-06', receipts: 1, amount: 500}]);
  assert.equal(cash.cashBalances()[0].balance, 12000); // 10,000 + 2,000
});

test('sales show as Sales income and cash inflow', () => {
  const income = reports.incomeStatement('2026-12-01', '2026-12-31');
  assert.equal(income.income.find(row => row.account === 'Sales').amount, 2000);
  assert.equal(reports.cashFlow('2026-12-01', '2026-12-31').inflows, 2000);
});

test('unreadable Sales data is ignored', () => {
  saved.set(sales.salesKey, '{not json');
  assert.deepEqual(sales.dailySales(), []);
});
