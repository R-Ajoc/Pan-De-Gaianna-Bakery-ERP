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

test('cash and bank accounts', () => {
  assert.equal(cash.listAccounts()[0].name, 'Cash on hand');
  assert.throws(() => cash.addAccount({name: 'BDO', type: 'Bank', by: officer}), /bank name/);
  const bank = cash.addAccount({name: 'BDO Savings', type: 'Bank', bankName: 'BDO', accountNo: '1234', openingBalance: 50000, by: officer});
  assert.equal(bank.id, 'ACC-002');
  assert.throws(() => cash.addAccount({name: 'bdo savings', type: 'Bank', bankName: 'BDO', by: officer}), /already exists/);
});

test('payments from the bank count against the budget line', () => {
  const pay = (amount, date, receipt) => budgets.recordTransaction(budget.reference, {type: 'Payment', lineId: 'L1', amount, date, description: 'Golden Mill flour', receipt, accountId: 'ACC-002', by: officer});
  pay(5000, '2026-11-10', 'GM-OR-1');
  pay(6200, '2026-11-15', 'GM-OR-2');
  assert.equal(budgets.budgetSummary(budgets.getBudget(budget.reference)).lines[0].spent, 11200);
  assert.throws(() => pay(9000, '2026-12-01', 'GM-OR-3'), /exceeds the approved amount/);
});

test('cash collections on a budget go into an account', () => {
  assert.throws(() => budgets.recordTransaction(budget.reference, {type: 'Collection', amount: 100, date: '2026-11-25', description: 'Deposit', receipt: 'GM-OR-1', by: officer}), /already recorded/);
  budgets.recordTransaction(budget.reference, {type: 'Collection', amount: 5600, date: '2026-11-27', description: 'Catering deposit', receipt: 'OR-5001', by: officer});
  assert.equal(cash.cashBalances().find(item => item.id === 'ACC-001').balance, 5600);
});

test('ledger balances and reports add up', () => {
  const entries = reports.ledger();
  const debit = entries.reduce((sum, item) => sum + item.debit, 0), credit = entries.reduce((sum, item) => sum + item.credit, 0);
  assert.equal(Math.round(debit * 100), Math.round(credit * 100));

  const income = reports.incomeStatement('2026-11-01', '2026-11-30');
  assert.equal(income.income.find(row => row.account === 'Other income').amount, 5600);
  assert.equal(income.expenses.find(row => row.account === 'Ingredients').amount, 11200);
  assert.equal(income.netIncome, -5600);

  const flow = reports.cashFlow('2026-11-01', '2026-11-30');
  assert.equal(flow.inflows, 5600);
  assert.equal(flow.outflows, 11200);
  assert.equal(flow.accounts.find(row => row.account === 'BDO Savings').closing, 38800);

  assert.equal(reports.budgetVsActual().find(row => row.description === 'Flour').variance, 8800);
  assert.match(reports.toCsv([['=SUM(A1)', 5]]), /"'=SUM\(A1\)","5"/);
});

test('bank reconciliation must match the statement', () => {
  assert.throws(() => cash.reconcileAccount('ACC-002', {statementDate: '2026-11-30', statementBalance: 38800, by: officer}), /Mark the missing/);
  const ref = budgets.getBudget(budget.reference).transactions.filter(item => item.accountId === 'ACC-002').map(item => item.reference);
  ref.forEach(reference => cash.setCleared(reference, true, officer));
  assert.equal(cash.clearedBalance('ACC-002', '2026-11-30'), 38800);
  assert.equal(cash.reconcileAccount('ACC-002', {statementDate: '2026-11-30', statementBalance: 38800, by: officer}).reference, 'REC-001');
});

test('owner KPIs include cash and net income', () => {
  const kpis = budgets.financeKpis(undefined, '2026-11-30');
  assert.equal(kpis.bankBalance, 38800);
  assert.equal(kpis.cashOnHand, 5600);
  assert.equal('receivablesOutstanding' in kpis, false);
  assert.equal(kpis.collectionsThisPeriod, 5600);
  assert.equal(kpis.netIncomeThisPeriod, -5600);
  assert.equal('payablesOverdue' in kpis, false);
});
