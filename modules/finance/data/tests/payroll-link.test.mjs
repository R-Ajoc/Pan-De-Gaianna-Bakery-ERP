import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key),
  key: index => [...saved.keys()][index] ?? null, get length() { return saved.size; }};
const payroll = await import('../payroll-link.js');
const cash = await import('../cash.js');
const reports = await import('../reports.js');
const {today} = await import('../state.js');

// Weekly pay, Monday 2026-11-30 to Saturday 2026-12-05, ₱300 a day (amounts in centavos).
const record = (id, name, days, start = '2026-11-30', end = '2026-12-05') => ({id: JSON.stringify([id, start, end]), employeeId: id, employeeName: name,
  branch: 'Main', start, end, dailyRateCents: 30000, presentDays: days, paidLeaveDays: 0, paidDays: days, grossCents: 30000 * days, status: 'distributed'});
const hr = records => saved.set('pdg_hr_payroll_v1', JSON.stringify({records}));
hr([record('EMP-1', 'Ana Mendoza', 6), record('EMP-2', 'Paolo Reyes', 6)]);
// Salary 1,800 + 1,800 = 3,600. Cash on hand starts at 10,000.

test('HR payroll waits as one batch per week and branch; the week must be Monday to Saturday', () => {
  const [batch] = payroll.pendingPayrolls();
  assert.equal(batch.records.length, 2);
  assert.equal(batch.total, 3600);
  assert.equal(payroll.salaryAddsUp(record('EMP-5', 'Half Week', 5)), false);
  assert.equal(payroll.weekProblem(batch), '');
  assert.match(payroll.weekProblem({start: '2026-11-16', end: '2026-11-30'}), /Monday to Saturday/);
  assert.match(payroll.payDay('2026-12-05'), /Saturday/);
});

test('each salary is released one by one, in cash from Cash on hand, and booked as Salaries', () => {
  const [ana, paolo] = payroll.pendingPayrolls()[0].records;
  const first = payroll.releaseSalary(ana.id, {by: 'Mia Santos'});
  assert.deepEqual([first.reference, first.employeeName, first.accountId, first.amount], ['PAY-001', 'Ana Mendoza', 'ACC-001', 1800]);
  assert.deepEqual(payroll.pendingPayrolls()[0].records.map(record => record.employeeName), ['Paolo Reyes']);
  assert.equal(cash.cashBalances().find(item => item.id === 'ACC-001').balance, 8200);
  assert.equal(payroll.releaseSalary(paolo.id, {by: 'Mia Santos'}).reference, 'PAY-002');
  assert.equal(payroll.pendingPayrolls().length, 0);
  assert.equal(cash.cashBalances().find(item => item.id === 'ACC-001').balance, 6400);
  assert.ok(cash.movements().some(item => item.reference === 'PAY-001' && item.description.includes('Ana Mendoza')));
  const income = reports.incomeStatement('2026-01-01', today());
  assert.equal(income.expenses.find(row => row.account === 'Salaries').amount, 3600);
  const records = JSON.parse(saved.get('pdg_hr_payroll_v1')).records;
  assert.deepEqual(records.map(item => [item.financeStatus, item.financeReference]), [['Released', 'PAY-001'], ['Released', 'PAY-002']]);
});

test('blocks a wrong salary, too little cash, a double release; returning needs a reason', () => {
  hr([{...record('EMP-3', 'Lea Cruz', 6, '2026-11-23', '2026-11-28'), grossCents: 200000}]);
  assert.throws(() => payroll.releaseSalary(payroll.pendingPayrolls()[0].records[0].id, {by: 'Mia Santos'}), /6 days x daily rate/);
  hr([{...record('EMP-9', 'Big Pay', 6, '2026-11-23', '2026-11-28'), dailyRateCents: 200000, grossCents: 1200000}]);
  assert.throws(() => payroll.releaseSalary(payroll.pendingPayrolls()[0].records[0].id, {by: 'Mia Santos'}), /Cash on hand has 6400.00/);
  hr([record('EMP-1', 'Ana Mendoza', 6)]);
  const [again] = payroll.pendingPayrolls()[0].records;
  assert.throws(() => payroll.releaseSalary(again.id, {by: 'Mia Santos'}), /already released as PAY-001/);
  assert.throws(() => payroll.returnSalary(again.id, 'Mia Santos', ''), /why/);
  payroll.returnSalary(again.id, 'Mia Santos', 'Already paid in PAY-001');
  assert.equal(JSON.parse(saved.get('pdg_hr_payroll_v1')).records[0].financeStatus, 'Returned');
  assert.equal(payroll.pendingPayrolls().length, 0);
});
