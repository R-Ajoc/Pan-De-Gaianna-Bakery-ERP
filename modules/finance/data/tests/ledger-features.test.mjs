import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = {getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value)};
const budgets = await import('../finance-store.js');
const cash = await import('../cash.js');
const reports = await import('../reports.js');
const officer = 'Ana Cruz', approver = 'Mia Santos', on = '2026-12-08';

const budget = budgets.saveBudgetDraft({title: 'Q4 operations', branch: 'Branch 01', periodStart: '2026-10-01', periodEnd: '2026-12-31', by: officer,
  lines: [{category: 'Ingredients', description: 'Flour', amount: 20000}, {category: 'Utilities', description: 'Power', amount: 5000}]});
budgets.submitBudget(budget.reference, officer);
budgets.reviewBudget(budget.reference, 'Approve', approver);

test('one account: Cash on hand, starting at 10,000', () => {
  assert.deepEqual(cash.listAccounts().map(item => item.name), ['Cash on hand']);
  assert.equal(cash.cashBalances()[0].balance, 10000);
});

test('cash payments count against the budget line and cannot exceed the cash on hand', () => {
  const pay = (amount, date, receipt) => budgets.recordTransaction(budget.reference, {type: 'Payment', lineId: 'L1', amount, date, description: 'Golden Mill flour', receipt, by: officer});
  pay(5000, '2026-11-10', 'GM-OR-1');
  pay(4200, '2026-11-15', 'GM-OR-2');
  assert.equal(budgets.budgetSummary(budgets.getBudget(budget.reference)).lines[0].spent, 9200);
  assert.throws(() => pay(900, '2026-11-16', 'GM-OR-3'), /Cash on hand has 800.00/);
  assert.throws(() => pay(11000, '2026-12-01', 'GM-OR-4'), /exceeds the approved amount/);
});

test('cash collections go into Cash on hand', () => {
  assert.throws(() => budgets.recordTransaction(budget.reference, {type: 'Collection', amount: 100, date: '2026-11-25', description: 'Deposit', receipt: 'GM-OR-1', by: officer}), /already recorded/);
  budgets.recordTransaction(budget.reference, {type: 'Collection', amount: 5600, date: '2026-11-27', description: 'Catering deposit', receipt: 'OR-5001', by: officer});
  assert.equal(cash.cashBalances()[0].balance, 6400); // 10,000 - 9,200 + 5,600
});

test('ledger balances and reports add up', () => {
  const entries = reports.ledger();
  const debit = entries.reduce((sum, item) => sum + item.debit, 0), credit = entries.reduce((sum, item) => sum + item.credit, 0);
  assert.equal(Math.round(debit * 100), Math.round(credit * 100));

  const income = reports.incomeStatement('2026-11-01', '2026-11-30');
  assert.equal(income.income.find(row => row.account === 'Other income').amount, 5600);
  assert.equal(income.expenses.find(row => row.account === 'Ingredients').amount, 9200);
  assert.equal(income.netIncome, -3600);

  const flow = reports.cashFlow('2026-11-01', '2026-11-30');
  assert.deepEqual([flow.inflows, flow.outflows, flow.closing], [5600, 9200, 6400]);
  assert.deepEqual(flow.accounts.map(row => row.account), ['Cash on hand']);

  assert.match(reports.toCsv([['=SUM(A1)', 5]]), /"'=SUM\(A1\)","5"/);
});

test('owner KPIs include cash and net income', () => {
  const kpis = budgets.financeKpis(undefined, '2026-11-30');
  assert.equal('bankBalance' in kpis, false);
  assert.equal(kpis.cashOnHand, 6400);
  assert.equal('receivablesOutstanding' in kpis, false);
  assert.equal(kpis.collectionsThisPeriod, 5600);
  assert.equal(kpis.netIncomeThisPeriod, -3600);
  assert.equal('payablesOverdue' in kpis, false);
});
