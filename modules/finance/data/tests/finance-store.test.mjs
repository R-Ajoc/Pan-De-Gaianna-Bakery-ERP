import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = {getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value)};
const f = await import('../finance-store.js');
const officer = 'Ana Cruz', approver = 'Mia Santos';
const lines = [{category: 'Ingredients', description: 'Flour and sugar', amount: '10000'}, {category: 'Utilities', description: 'Electricity', amount: 5000}];
const base = {title: 'November budget', branch: 'Branch 01', periodStart: '2026-11-01', periodEnd: '2026-12-31', lines, by: officer};

test('full workflow with separation of duties, voids, increases and live KPIs', () => {
  assert.throws(() => f.saveBudgetDraft({...base, by: ''}), /name/);
  assert.throws(() => f.saveBudgetDraft({...base, periodEnd: '2026-10-01'}), /period/);
  const draft = f.saveBudgetDraft(base);
  assert.equal(draft.createdBy, officer);

  const payment = {type: 'Payment', lineId: 'L1', amount: 4000, date: '2026-11-05', description: 'Flour', receipt: 'OR-1', by: officer};
  assert.throws(() => f.recordTransaction(draft.reference, payment), /approved/);

  f.submitBudget(draft.reference, officer);
  assert.throws(() => f.reviewBudget(draft.reference, 'Approve', 'ana cruz'), /created this budget/);
  assert.throws(() => f.reviewBudget(draft.reference, 'Request revision', approver, ' '), /revis/);
  f.reviewBudget(draft.reference, 'Request revision', approver, 'Lower electricity');
  f.saveBudgetDraft({...base, reference: draft.reference, lines: [lines[0], {...lines[1], amount: 4000}]});
  f.submitBudget(draft.reference, officer);
  f.reviewBudget(draft.reference, 'Approve', approver);
  assert.equal(f.getBudget(draft.reference).approval.by, approver);

  const first = f.recordTransaction(draft.reference, payment);
  assert.throws(() => f.recordTransaction(draft.reference, {...payment, receipt: 'or-1'}), /already recorded/);
  assert.throws(() => f.recordTransaction(draft.reference, {...payment, receipt: 'OR-9', amount: 6000.01}), /exceeds/);
  assert.throws(() => f.recordTransaction(draft.reference, {...payment, receipt: 'OR-9', date: '2026-12-31'}), /future/);
  assert.throws(() => f.recordTransaction(draft.reference, {...payment, receipt: 'OR-9', date: '2026-10-31'}), /period/);

  // Void frees the line amount and the receipt number.
  assert.throws(() => f.voidTransaction(draft.reference, first.reference, '', officer), /reason/);
  f.voidTransaction(draft.reference, first.reference, 'Wrong amount', officer);
  assert.equal(f.budgetSummary(f.getBudget(draft.reference)).spent, 0);
  f.recordTransaction(draft.reference, {...payment, amount: 9000});
  f.recordTransaction(draft.reference, {type: 'Collection', amount: 2500, date: '2026-11-06', description: 'Catering deposit', receipt: 'OR-2', by: officer});

  // Live KPIs before verification.
  let kpis = f.financeKpis();
  assert.deepEqual([kpis.approvedBudget, kpis.actualSpend, kpis.unverifiedSpend, kpis.verifiedSpend], [14000, 9000, 9000, 0]);
  assert.equal(f.financeKpis(undefined, '2026-11-30').collectionsThisPeriod, 2500);

  // Increase: requester cannot approve; only applies once approved.
  f.requestIncrease(draft.reference, {lineId: 'L1', amount: 3000, reason: 'Flour price rose', by: officer});
  assert.throws(() => f.recordTransaction(draft.reference, {...payment, receipt: 'OR-3', amount: 2000}), /exceeds/);
  assert.throws(() => f.submitExpenseReport(draft.reference, officer), /increase/);
  assert.equal(f.financeKpis().pendingApprovals, 1);
  assert.throws(() => f.reviewIncrease(draft.reference, 'Approve', officer), /requested this increase/);
  f.reviewIncrease(draft.reference, 'Approve', approver);
  f.recordTransaction(draft.reference, {...payment, receipt: 'OR-3', amount: 2000});

  f.submitExpenseReport(draft.reference, officer);
  assert.throws(() => f.verifyExpenseReport(draft.reference, 'Confirm', officer), /submitted this report/);
  f.verifyExpenseReport(draft.reference, 'Return', approver, 'Attach OR-3');
  assert.equal(f.financeKpis().returnedReports, 1);
  f.submitExpenseReport(draft.reference, officer);
  f.verifyExpenseReport(draft.reference, 'Confirm', approver);

  kpis = f.financeKpis();
  assert.equal(f.getBudget(draft.reference).status, 'Verified');
  assert.deepEqual([kpis.approvedBudget, kpis.verifiedSpend, kpis.unverifiedSpend, kpis.pendingApprovals], [17000, 11000, 0, 0]);
  assert.equal(kpis.varianceByCategory.find(row => row.category === 'Ingredients').variance, 2000);
});

test('overlap warning, overdue flag and zero-spend report', () => {
  assert.equal(f.overlappingBudgets({branch: 'branch 01', periodStart: '2026-12-01', periodEnd: '2026-12-15'}).length, 1);
  assert.equal(f.overlappingBudgets({branch: 'Branch 02', periodStart: '2026-12-01', periodEnd: '2026-12-15'}).length, 0);
  const budget = f.saveBudgetDraft({...base, branch: 'Branch 02', periodStart: '2026-10-01', periodEnd: '2026-10-31'});
  f.submitBudget(budget.reference, officer);
  f.reviewBudget(budget.reference, 'Approve', approver);
  assert.equal(f.displayStatus(f.getBudget(budget.reference), '2026-12-08'), 'Report overdue');
  assert.equal(f.financeKpis(undefined, '2026-12-08').overdueReports, 1);
  f.submitExpenseReport(budget.reference, officer, 'No spending');
  assert.equal(f.getBudget(budget.reference).status, 'Report submitted');
});

test('rejected proposals stay closed', () => {
  const budget = f.saveBudgetDraft({...base, branch: 'Branch 03'});
  f.submitBudget(budget.reference, officer);
  assert.throws(() => f.reviewBudget(budget.reference, 'Reject', approver), /reason/);
  f.reviewBudget(budget.reference, 'Reject', approver, 'Not this quarter');
  assert.throws(() => f.submitBudget(budget.reference, officer), /already/);
  assert.equal(f.overlappingBudgets({branch: 'Branch 03', periodStart: '2026-11-01', periodEnd: '2026-12-31'}).length, 0);
});
