// Purchase orders that the Purchasing module sends to Finance ("Pending Finance").
// Reads Purchasing's browser data (gis_purchasing_<branchId>) and writes back ONLY the
// finance decision fields that Purchasing's README asks for; every other field is left as is.
import { requireName, cleanNote, sameName } from './state.js';

const prefix = 'gis_purchasing_';

function branchKeys() {
  const store = globalThis.localStorage;
  if (!store) return [];
  return Array.from({length: store.length}, (_, index) => store.key(index)).filter(key => key?.startsWith(prefix));
}
function readBranch(key) {
  const state = JSON.parse(localStorage.getItem(key));
  if (!state || !Array.isArray(state.orders)) throw new Error('Purchasing data could not be read.');
  return state;
}

export const purchaseOrderTotal = order => order.items?.length
  ? order.items.reduce((sum, item) => sum + Number(item.qty) * Number(item.price), 0)
  : Number(order.amount) || 0;

// Purchasing keeps other items under the same prefix (e.g. a sample flag holding "true"); only branch states with an orders list count.
function branchOrders(key) {
  try { const state = JSON.parse(localStorage.getItem(key)); return Array.isArray(state?.orders) ? state.orders : []; } catch { return []; }
}

export function pendingPurchaseOrders() {
  return branchKeys().flatMap(key => branchOrders(key).filter(order => order.status === 'Pending Finance'))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

// decision: 'Approved' or 'Rejected'. A rejection needs a reason.
export function decidePurchaseOrder(id, branchId, decision, by, note = '') {
  by = requireName(by);
  if (!['Approved', 'Rejected'].includes(decision)) throw new Error('Choose Approve or Reject.');
  note = cleanNote(note, decision === 'Rejected' ? 'Enter a reason for rejecting.' : '');
  const key = prefix + branchId, state = readBranch(key);
  const order = state.orders.find(item => item.id === id && item.branchId === branchId);
  if (!order) throw new Error('Purchase order not found.');
  if (order.status !== 'Pending Finance') throw new Error('This purchase order is no longer awaiting Finance.');
  if (sameName(by, order.requestedBy)) throw new Error('You requested this purchase order. Another person must decide.');
  Object.assign(order, {status: decision, financeStatus: decision, financeDecisionAt: new Date().toISOString(), financeDecisionBy: by, financeDecisionNote: note});
  localStorage.setItem(key, JSON.stringify(state));
  return order;
}
