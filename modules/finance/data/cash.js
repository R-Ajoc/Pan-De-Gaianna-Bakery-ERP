// Cash and bank accounts, balances and manual bank reconciliation (no bank connection).
import { readState, writeState, nextReference, cents, sameName, validDate, requireName, requireText, cashAccountId, today } from './state.js';

// Every active or voided payment and collection, with the account it moved through.
export function movements(state = readState()) {
  const list = [];
  for (const budget of state.budgets) for (const txn of budget.transactions)
    list.push({reference: txn.reference, date: txn.date, direction: txn.type === 'Payment' ? 'Out' : 'In', amount: txn.amount,
      accountId: txn.accountId || cashAccountId, description: txn.description, receipt: txn.receipt, source: budget.reference, voided: txn.voided, cleared: !!txn.cleared});
  return list.sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference));
}
const signed = item => item.direction === 'In' ? item.amount : -item.amount;

export function listAccounts() { return readState().accounts; }

export function cashBalances(state = readState()) {
  const active = movements(state).filter(item => !item.voided);
  return state.accounts.map(account => ({...account,
    balance: cents(account.openingBalance + active.filter(item => item.accountId === account.id).reduce((total, item) => total + signed(item), 0))}));
}

export function addAccount({name, type, bankName, accountNo, openingBalance, by}) {
  by = requireName(by);
  const state = readState();
  name = requireText(name, 'the account name', 80);
  if (!['Cash', 'Bank'].includes(type)) throw new Error('Choose Cash or Bank.');
  if (state.accounts.some(item => sameName(item.name, name))) throw new Error(`An account named ${name} already exists.`);
  bankName = String(bankName ?? '').trim().slice(0, 80); accountNo = String(accountNo ?? '').trim().slice(0, 40);
  if (type === 'Bank' && !bankName) throw new Error('Enter the bank name.');
  const opening = openingBalance === '' || openingBalance == null ? 0 : Number(openingBalance);
  if (!Number.isFinite(opening) || opening < 0) throw new Error('The opening balance must be 0 or more.');
  const account = {id: nextReference(state.accounts.map(item => item.id), 'ACC'), name, type, bankName, accountNo,
    openingBalance: cents(opening), createdBy: by, createdAt: new Date().toISOString()};
  state.accounts.push(account);
  writeState(state);
  return account;
}

function findMovementRecord(state, reference) {
  for (const budget of state.budgets) { const txn = budget.transactions.find(item => item.reference === reference); if (txn) return txn; }
  throw new Error('Transaction not found.');
}
export function setCleared(reference, cleared, by) {
  requireName(by);
  const state = readState(), record = findMovementRecord(state, reference);
  if (record.voided) throw new Error('A voided transaction cannot be cleared.');
  record.cleared = !!cleared;
  writeState(state);
}

export function clearedBalance(accountId, statementDate, state = readState()) {
  const account = state.accounts.find(item => item.id === accountId);
  if (!account) throw new Error('Account not found.');
  return cents(account.openingBalance + movements(state).filter(item => item.accountId === accountId && !item.voided && item.cleared && item.date <= statementDate)
    .reduce((total, item) => total + signed(item), 0));
}

// The cleared balance must match the statement exactly before a reconciliation is saved.
export function reconcileAccount(accountId, {statementDate, statementBalance, by}) {
  by = requireName(by);
  const state = readState();
  if (!validDate(statementDate) || statementDate > today()) throw new Error('Enter a statement date that is not in the future.');
  const balance = Number(statementBalance);
  if (statementBalance === '' || !Number.isFinite(balance)) throw new Error('Enter the statement ending balance.');
  const cleared = clearedBalance(accountId, statementDate, state), difference = cents(balance - cleared);
  if (difference !== 0) throw new Error(`The cleared balance is ${cleared.toFixed(2)}, which is ${Math.abs(difference).toFixed(2)} ${difference > 0 ? 'below' : 'above'} the statement. Mark the missing transactions as cleared.`);
  const record = {reference: nextReference(state.reconciliations.map(item => item.reference), 'REC'), accountId, statementDate,
    statementBalance: cents(balance), by, at: new Date().toISOString()};
  state.reconciliations.push(record);
  writeState(state);
  return record;
}
export const listReconciliations = () => readState().reconciliations.slice().reverse();
