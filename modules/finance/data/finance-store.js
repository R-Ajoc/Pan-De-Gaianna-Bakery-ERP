// Budgets and expenses. Browser-local; see state.js.
import { readState as read, writeState as write, nextReference, cents, sameName, validDate, requireName, cleanNote as note,
  today, requireAccount, receiptInUse } from './state.js';
import { cashBalances } from './cash.js';
import { incomeStatement, cashFlow, monthRange } from './reports.js';
export { financeStorageKey, today } from './state.js';
export const expenseCategories = Object.freeze(['Ingredients', 'Utilities', 'Salaries', 'Rent', 'Equipment', 'Maintenance', 'Transportation', 'Other']);
export const budgetDecisions = Object.freeze(['Approve', 'Reject', 'Request revision']);
export const reportDecisions = Object.freeze(['Confirm', 'Return']);
const editable = ['Draft', 'Revision requested'];
const spendable = ['Approved', 'Increase pending', 'Report returned'];
const approvedStatuses = [...spendable, 'Report submitted', 'Verified'];

function find(state, reference) {
  const budget = state.budgets.find(item => item.reference === reference);
  if (!budget) throw new Error('Budget proposal not found.');
  return budget;
}
function log(budget, action, by, text = '') { budget.history.push({action, by, note: text, at: new Date().toISOString()}); }
const activeTransactions = budget => budget.transactions.filter(item => !item.voided);

export function listBudgets() { return read().budgets.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
export function getBudget(reference) { return find(read(), reference); }

// Shown status: an approved budget past its end date without a report is overdue.
export function displayStatus(budget, on = today()) {
  return ['Approved', 'Report returned'].includes(budget.status) && budget.periodEnd < on ? 'Report overdue' : budget.status;
}

export function overlappingBudgets({reference, branch, periodStart, periodEnd}) {
  return read().budgets.filter(item => item.reference !== reference && item.status !== 'Rejected' && sameName(item.branch, branch)
    && item.periodStart <= periodEnd && periodStart <= item.periodEnd);
}

// Step 1: Finance Officer drafts or revises a proposal.
export function saveBudgetDraft({reference, title, branch, periodStart, periodEnd, lines, by}) {
  by = requireName(by);
  title = String(title ?? '').trim(); branch = String(branch ?? '').trim();
  if (!title || title.length > 120) throw new Error('Enter a budget title (up to 120 characters).');
  if (!branch) throw new Error('Enter the branch.');
  if (!validDate(periodStart) || !validDate(periodEnd) || periodStart > periodEnd) throw new Error('Enter a valid budget period.');
  if (!Array.isArray(lines) || !lines.length) throw new Error('Add at least one expected expense.');
  const cleanLines = lines.map((line, index) => {
    const description = String(line.description ?? '').trim(), amount = Number(line.amount);
    if (!expenseCategories.includes(line.category)) throw new Error(`Line ${index + 1}: choose a category.`);
    if (!description || description.length > 200) throw new Error(`Line ${index + 1}: enter a description (up to 200 characters).`);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) throw new Error(`Line ${index + 1}: enter an amount greater than 0.`);
    return {id: `L${index + 1}`, category: line.category, description, amount: cents(amount)};
  });
  const state = read(), now = new Date().toISOString();
  let budget;
  if (reference) {
    budget = find(state, reference);
    if (!editable.includes(budget.status)) throw new Error('Only drafts or proposals returned for revision can be edited.');
    Object.assign(budget, {title, branch, periodStart, periodEnd, lines: cleanLines, updatedAt: now});
    log(budget, 'Edited', by);
  } else {
    budget = {reference: nextReference(state.budgets.map(item => item.reference), 'BUD'), title, branch, periodStart, periodEnd, lines: cleanLines,
      status: 'Draft', createdBy: by, createdAt: now, updatedAt: now, approval: null, increase: null, transactions: [], report: null, history: []};
    log(budget, 'Created', by);
    state.budgets.push(budget);
  }
  write(state);
  return budget;
}

// Step 2: submit for the approver's review.
export function submitBudget(reference, by) {
  by = requireName(by);
  const state = read(), budget = find(state, reference);
  if (!editable.includes(budget.status)) throw new Error('This proposal has already been submitted.');
  budget.status = 'Pending approval';
  log(budget, 'Submitted for approval', by);
  write(state);
  return budget;
}

// Step 3: the approver decides. The creator cannot approve their own budget.
export function reviewBudget(reference, decision, approver, text = '') {
  approver = requireName(approver);
  const state = read(), budget = find(state, reference);
  if (budget.status !== 'Pending approval') throw new Error('This proposal is not awaiting approval.');
  if (!budgetDecisions.includes(decision)) throw new Error('Choose Approve, Reject or Request revision.');
  if (sameName(approver, budget.createdBy)) throw new Error('You created this budget. Another person must review it.');
  text = note(text, decision === 'Reject' ? 'Enter a reason for rejecting.' : decision === 'Request revision' ? 'Enter what needs revising.' : '');
  budget.status = {Approve: 'Approved', Reject: 'Rejected', 'Request revision': 'Revision requested'}[decision];
  if (decision === 'Approve') budget.approval = {by: approver, at: new Date().toISOString(), note: text};
  log(budget, budget.status, approver, text);
  write(state);
  return budget;
}

// Step 4: transactions only on an approved budget, within each line's approved amount and the cash on hand.
export function recordTransaction(reference, {type, lineId, amount, date, description, receipt, accountId, by}, state = read(), save = true) {
  by = requireName(by);
  const budget = find(state, reference);
  accountId = requireAccount(state, accountId);
  if (!spendable.includes(budget.status) || !budget.approval) throw new Error('Record transactions only on an approved budget.');
  if (!['Collection', 'Payment'].includes(type)) throw new Error('Choose Collection or Payment.');
  amount = Number(amount); description = String(description ?? '').trim(); receipt = String(receipt ?? '').trim();
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than 0.');
  if (!validDate(date) || date < budget.periodStart || date > budget.periodEnd) throw new Error('The transaction date must fall within the budget period.');
  if (date > today()) throw new Error('The transaction date cannot be in the future.');
  if (!description || description.length > 200) throw new Error('Enter a description (up to 200 characters).');
  if (!receipt || receipt.length > 60) throw new Error('Enter the receipt or OR number.');
  if (receiptInUse(state, receipt)) throw new Error(`Receipt ${receipt} is already recorded.`);
  if (type === 'Payment') {
    const line = budget.lines.find(item => item.id === lineId);
    if (!line) throw new Error('Choose the approved expense this payment is for.');
    const spent = activeTransactions(budget).filter(item => item.type === 'Payment' && item.lineId === lineId).reduce((sum, item) => sum + item.amount, 0);
    if (cents(spent + amount) > line.amount) throw new Error(`This payment exceeds the approved amount for ${line.description}. Request a budget increase first.`);
    const account = cashBalances(state).find(item => item.id === accountId);
    if (cents(amount) > account.balance) throw new Error(`${account.name} has ${account.balance.toFixed(2)}, which is not enough for this ${cents(amount).toFixed(2)} payment.`);
  } else lineId = null;
  const transaction = {reference: nextReference(state.budgets.flatMap(item => item.transactions.map(t => t.reference)), 'TXN'),
    type, lineId, amount: cents(amount), date, description, receipt, accountId, recordedBy: by, recordedAt: new Date().toISOString(), voided: null};
  budget.transactions.push(transaction);
  log(budget, `${type} recorded · ${transaction.reference}`, by);
  if (save) write(state);
  return transaction;
}

// Step 5: void a wrong transaction. It stays in history but no longer counts.
export function voidTransaction(reference, transactionReference, reason, by) {
  by = requireName(by);
  const state = read(), budget = find(state, reference);
  if (!spendable.includes(budget.status)) throw new Error('Transactions can only be voided while the budget is open.');
  const transaction = budget.transactions.find(item => item.reference === transactionReference);
  if (!transaction) throw new Error('Transaction not found.');
  if (transaction.voided) throw new Error('This transaction is already voided.');
  reason = note(reason, 'Enter a reason for voiding.');
  transaction.voided = {by, reason, at: new Date().toISOString()};
  log(budget, `Voided ${transaction.reference}`, by, reason);
  write(state);
  return transaction;
}

// Step 6: request more money on a line; it applies only once approved.
export function requestIncrease(reference, {lineId, amount, reason, by}) {
  by = requireName(by);
  const state = read(), budget = find(state, reference);
  if (!['Approved', 'Report returned'].includes(budget.status)) throw new Error('Request an increase only on an open approved budget.');
  if (!budget.lines.some(line => line.id === lineId)) throw new Error('Choose the expense line to increase.');
  amount = Number(amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) throw new Error('Enter an increase greater than 0.');
  reason = note(reason, 'Enter why the increase is needed.');
  budget.increase = {lineId, amount: cents(amount), reason, requestedBy: by, requestedAt: new Date().toISOString(), returnTo: budget.status};
  budget.status = 'Increase pending';
  log(budget, `Increase requested · ${cents(amount)}`, by, reason);
  write(state);
  return budget;
}

export function reviewIncrease(reference, decision, approver, text = '') {
  approver = requireName(approver);
  const state = read(), budget = find(state, reference);
  if (budget.status !== 'Increase pending' || !budget.increase) throw new Error('No increase is awaiting approval.');
  if (!['Approve', 'Reject'].includes(decision)) throw new Error('Choose Approve or Reject.');
  if (sameName(approver, budget.increase.requestedBy)) throw new Error('You requested this increase. Another person must review it.');
  text = note(text, decision === 'Reject' ? 'Enter a reason for rejecting.' : '');
  const line = budget.lines.find(item => item.id === budget.increase.lineId);
  if (decision === 'Approve') line.amount = cents(line.amount + budget.increase.amount);
  log(budget, decision === 'Approve' ? `Increase approved · ${line.description} +${budget.increase.amount}` : 'Increase rejected', approver, text);
  budget.status = budget.increase.returnTo;
  budget.increase = null;
  write(state);
  return budget;
}

// Step 7: expense report. A report with no spending is allowed.
export function submitExpenseReport(reference, by, text = '') {
  by = requireName(by);
  const state = read(), budget = find(state, reference);
  if (budget.status === 'Increase pending') throw new Error('Wait for the increase decision before submitting the report.');
  if (!['Approved', 'Report returned'].includes(budget.status)) throw new Error('Submit a report only for an approved budget.');
  text = note(text);
  budget.status = 'Report submitted';
  budget.report = {submittedBy: by, submittedAt: new Date().toISOString(), note: text, verifiedBy: null, verifiedAt: null, decisionNote: ''};
  log(budget, 'Expense report submitted', by, text);
  write(state);
  return budget;
}

// Step 8: verify or return. The submitter cannot verify their own report.
export function verifyExpenseReport(reference, decision, approver, text = '') {
  approver = requireName(approver);
  const state = read(), budget = find(state, reference);
  if (budget.status !== 'Report submitted') throw new Error('No expense report is awaiting verification.');
  if (!reportDecisions.includes(decision)) throw new Error('Choose Confirm or Return.');
  if (sameName(approver, budget.report.submittedBy)) throw new Error('You submitted this report. Another person must verify it.');
  text = note(text, decision === 'Return' ? 'Enter what needs correcting.' : '');
  budget.status = decision === 'Confirm' ? 'Verified' : 'Report returned';
  budget.report = {...budget.report, decisionNote: text, verifiedBy: decision === 'Confirm' ? approver : null, verifiedAt: decision === 'Confirm' ? new Date().toISOString() : null};
  log(budget, decision === 'Confirm' ? 'Report verified' : 'Report returned', approver, text);
  write(state);
  return budget;
}

export function budgetSummary(budget) {
  const active = activeTransactions(budget), payments = active.filter(item => item.type === 'Payment');
  const approved = cents(budget.lines.reduce((sum, line) => sum + line.amount, 0));
  const spent = cents(payments.reduce((sum, item) => sum + item.amount, 0));
  const collected = cents(active.filter(item => item.type === 'Collection').reduce((sum, item) => sum + item.amount, 0));
  const lines = budget.lines.map(line => {
    const lineSpent = cents(payments.filter(item => item.lineId === line.id).reduce((sum, item) => sum + item.amount, 0));
    return {...line, spent: lineSpent, remaining: cents(line.amount - lineSpent)};
  });
  return {approved, spent, collected, remaining: cents(approved - spent), lines};
}

// Step 9: live owner KPIs. Budget spend is split into verified and unverified.
export function financeKpis(budgets = listBudgets(), on = today()) {
  const live = budgets.filter(item => approvedStatuses.includes(item.status));
  const sum = (items, field) => cents(items.reduce((total, item) => total + budgetSummary(item)[field], 0));
  const verified = live.filter(item => item.status === 'Verified'), unverified = live.filter(item => item.status !== 'Verified');
  const approvedBudget = sum(live, 'approved'), actualSpend = sum(live, 'spent');
  const byCategory = {};
  for (const item of live) for (const line of budgetSummary(item).lines) {
    const row = byCategory[line.category] ||= {category: line.category, approved: 0, spent: 0};
    row.approved = cents(row.approved + line.amount); row.spent = cents(row.spent + line.spent);
  }
  const balances = cashBalances(), month = monthRange(on), income = incomeStatement(month.from, month.to);
  return {
    approvedBudget, actualSpend, verifiedSpend: sum(verified, 'spent'), unverifiedSpend: sum(unverified, 'spent'),
    percentUsed: approvedBudget ? actualSpend / approvedBudget : 0,
    varianceByCategory: Object.values(byCategory).map(row => ({...row, variance: cents(row.approved - row.spent)})),
    cashOnHand: cents(balances.filter(item => item.type === 'Cash').reduce((total, item) => total + item.balance, 0)),
    collectionsThisPeriod: cashFlow(month.from, month.to).inflows,
    netIncomeThisPeriod: income.netIncome,
    pendingApprovals: budgets.filter(item => ['Pending approval', 'Increase pending', 'Report submitted'].includes(item.status)).length,
    returnedReports: budgets.filter(item => item.status === 'Report returned').length,
    overdueReports: budgets.filter(item => displayStatus(item, on) === 'Report overdue').length,
  };
}
