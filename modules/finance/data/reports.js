// Ledger, financial reports and CSV. The ledger is derived from the source records
// (payments and collections), so it always balances and never drifts.
import { readState, cents, cashAccountId, today } from './state.js';
import { movements, releaseText } from './cash.js';
import { dailySales } from './sales-link.js';
import { paidPurchases } from './purchasing-link.js';

const incomeAccounts = ['Sales', 'Other income'];
const lastDay = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
export function monthRange(on = today()) {
  const [year, month] = on.split('-').map(Number);
  return {from: `${on.slice(0, 7)}-01`, to: `${on.slice(0, 7)}-${String(lastDay(year, month)).padStart(2, '0')}`};
}

export function ledger(state = readState()) {
  const entries = [], accountName = id => state.accounts.find(item => item.id === (id || cashAccountId))?.name || 'Cash on hand';
  const post = (date, reference, description, debit, credit, amount) => {
    if (amount <= 0) return;
    entries.push({date, reference, description, account: debit, debit: amount, credit: 0}, {date, reference, description, account: credit, debit: 0, credit: amount});
  };
  const category = (budget, lineId) => budget?.lines.find(line => line.id === lineId)?.category || 'Other';
  for (const budget of state.budgets) for (const txn of budget.transactions.filter(item => !item.voided)) {
    if (txn.type === 'Collection') post(txn.date, txn.reference, txn.description, accountName(txn.accountId), 'Other income', txn.amount);
    else post(txn.date, txn.reference, txn.description, `Expense · ${category(budget, txn.lineId)}`, accountName(txn.accountId), txn.amount);
  }
  // Payroll: weekly salaries paid in cash.
  for (const pay of state.payrollReleases || [])
    post(pay.date, pay.reference, releaseText(pay), 'Expense · Salaries', accountName(pay.accountId), pay.amount);
  // Cash sales from the Sales module: Cash on hand / Sales.
  for (const day of dailySales())
    post(day.date, day.reference, `Sales · ${day.receipts} cash payments`, accountName(cashAccountId), 'Sales', day.amount);
  // Purchases from the Purchasing module: Expense · Purchases or Utilities / Cash on hand.
  for (const purchase of paidPurchases())
    post(purchase.date, purchase.reference, purchase.description, `Expense · ${purchase.category}`, accountName(cashAccountId), purchase.amount);
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference));
}

export function incomeStatement(from, to, state = readState()) {
  const rows = ledger(state).filter(entry => entry.date >= from && entry.date <= to), totals = {};
  for (const entry of rows) totals[entry.account] = cents((totals[entry.account] || 0) + entry.debit - entry.credit);
  const income = incomeAccounts.map(account => ({account, amount: cents(-(totals[account] || 0))}));
  const expenses = Object.entries(totals).filter(([account]) => account.startsWith('Expense · ')).map(([account, amount]) => ({account: account.slice(10), amount}))
    .sort((a, b) => a.account.localeCompare(b.account));
  const totalIncome = cents(income.reduce((sum, row) => sum + row.amount, 0)), totalExpenses = cents(expenses.reduce((sum, row) => sum + row.amount, 0));
  return {from, to, income, expenses, totalIncome, totalExpenses, netIncome: cents(totalIncome - totalExpenses)};
}

export function cashFlow(from, to, state = readState()) {
  const active = movements(state).filter(item => !item.voided), signed = item => item.direction === 'In' ? item.amount : -item.amount;
  const accounts = state.accounts.map(account => {
    const mine = active.filter(item => item.accountId === account.id);
    const opening = cents(account.openingBalance + mine.filter(item => item.date < from).reduce((sum, item) => sum + signed(item), 0));
    const inRange = mine.filter(item => item.date >= from && item.date <= to);
    const inflows = cents(inRange.filter(item => item.direction === 'In').reduce((sum, item) => sum + item.amount, 0));
    const outflows = cents(inRange.filter(item => item.direction === 'Out').reduce((sum, item) => sum + item.amount, 0));
    return {account: account.name, type: account.type, opening, inflows, outflows, closing: cents(opening + inflows - outflows)};
  });
  const total = field => cents(accounts.reduce((sum, row) => sum + row[field], 0));
  return {accounts, opening: total('opening'), inflows: total('inflows'), outflows: total('outflows'), net: cents(total('inflows') - total('outflows')), closing: total('closing')};
}

// Quote every cell and neutralize spreadsheet formulas in text.
export function toCsv(rows) {
  const cell = value => { const text = typeof value === 'number' ? String(value) : String(value ?? '').replace(/^(\s*[=+@-])/, '\'$1'); return `"${text.replaceAll('"', '""')}"`; };
  return '﻿' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}
