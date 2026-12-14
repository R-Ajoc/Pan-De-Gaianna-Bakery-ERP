// Cash on hand: its balance and every payment, collection and salary that moved through it. The bakery uses cash only (no bank).
import { readState, cents, cashAccountId } from './state.js';
import { dailySales } from './sales-link.js';
import { paidPurchases } from './purchasing-link.js';
// What a payroll release is called in Cash & Bank and the ledger.
export const releaseText = pay => `Salary${pay.employeeName ? ` · ${pay.employeeName}` : ''} ${pay.start} to ${pay.end} · ${pay.branch}`;

// Every active or voided payment and collection, with the account it moved through.
export function movements(state = readState()) {
  const list = [];
  for (const budget of state.budgets) for (const txn of budget.transactions)
    list.push({reference: txn.reference, date: txn.date, direction: txn.type === 'Payment' ? 'Out' : 'In', amount: txn.amount,
      accountId: txn.accountId || cashAccountId, description: txn.description, receipt: txn.receipt, source: budget.reference, voided: txn.voided});
  // Weekly salaries paid in cash to HR's employees, one release per employee (see payroll-link.js).
  for (const pay of state.payrollReleases || [])
    list.push({reference: pay.reference, date: pay.date, direction: 'Out', amount: pay.amount, accountId: pay.accountId,
      description: releaseText(pay), receipt: pay.reference, source: 'Payroll', voided: null});
  // Cash sales from the Sales module, one collection per day (see sales-link.js).
  for (const day of dailySales())
    list.push({reference: day.reference, date: day.date, direction: 'In', amount: day.amount, accountId: cashAccountId,
      description: `Sales · ${day.receipts} cash ${day.receipts === 1 ? 'payment' : 'payments'}`, receipt: day.reference, source: 'Sales', voided: null});
  // Purchases paid in cash: received goods POs and approved utility bills (see purchasing-link.js).
  for (const purchase of paidPurchases())
    list.push({reference: purchase.reference, date: purchase.date, direction: 'Out', amount: purchase.amount, accountId: cashAccountId,
      description: purchase.description, receipt: purchase.reference, source: 'Purchasing', voided: null});
  return list.sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference));
}
const signed = item => item.direction === 'In' ? item.amount : -item.amount;

export function listAccounts() { return readState().accounts; }

export function cashBalances(state = readState()) {
  const active = movements(state).filter(item => !item.voided);
  return state.accounts.map(account => ({...account,
    balance: cents(account.openingBalance + active.filter(item => item.accountId === account.id).reduce((total, item) => total + signed(item), 0))}));
}
