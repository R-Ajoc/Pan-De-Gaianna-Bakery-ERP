// Shared browser-local Finance state and validation helpers.
// Replace readState/writeState with real service calls once a backend exists.
export const financeStorageKey = 'pan-de-gaianna.finance.v3';
export const cashAccountId = 'ACC-001';

// Local calendar date (YYYY-MM-DD). Transactions may not be dated after it.
export const today = () => new Date().toLocaleDateString('en-CA');

const emptyState = () => ({
  version: 1, budgets: [], payrollReleases: [],
  accounts: [{id: cashAccountId, name: 'Cash on hand', type: 'Cash', openingBalance: 10000, createdAt: new Date().toISOString()}],
});

export function readState() {
  const raw = globalThis.localStorage?.getItem(financeStorageKey);
  if (!raw) return emptyState();
  const state = JSON.parse(raw);
  if (state.version !== 1 || !Array.isArray(state.budgets)) throw new Error('Saved finance data could not be read.');
  return {...emptyState(), ...state};
}
export function writeState(state) {
  if (!globalThis.localStorage) throw new Error('Browser storage is unavailable. Changes were not saved.');
  globalThis.localStorage.setItem(financeStorageKey, JSON.stringify(state));
}

export function nextReference(references, prefix) {
  const number = Math.max(0, ...references.map(reference => Number(String(reference).split('-')[1]) || 0)) + 1;
  return `${prefix}-${String(number).padStart(3, '0')}`;
}
export const cents = value => Math.round(value * 100) / 100;
export const sameName = (a, b) => String(a ?? '').trim().toLocaleLowerCase('en-PH') === String(b ?? '').trim().toLocaleLowerCase('en-PH');
export const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value));

export function requireName(name) {
  name = String(name ?? '').trim();
  if (!name || name.length > 80) throw new Error('Enter your name first.');
  return name;
}
export function cleanNote(text, requiredMessage = '') {
  text = String(text ?? '').trim();
  if (requiredMessage && !text) throw new Error(requiredMessage);
  if (text.length > 300) throw new Error('Keep the note within 300 characters.');
  return text;
}
export function requireText(value, label, max = 200) {
  value = String(value ?? '').trim();
  if (!value || value.length > max) throw new Error(`Enter ${label} (up to ${max} characters).`);
  return value;
}
export function requireAccount(state, accountId) {
  const account = state.accounts.find(item => item.id === (accountId || cashAccountId));
  if (!account) throw new Error('Choose a cash or bank account.');
  return account.id;
}
// OR / receipt numbers are used once across every active payment and collection.
export function receiptInUse(state, receipt) {
  return state.budgets.some(budget => budget.transactions.some(txn => !txn.voided && sameName(txn.receipt, receipt)));
}
