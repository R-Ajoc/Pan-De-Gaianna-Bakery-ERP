// Purchase orders that the Purchasing module sends to Finance ("Pending Finance").
// Reads Purchasing's browser data (gis_purchasing_<branchId>) and writes back ONLY the
// finance decision fields that Purchasing's README asks for; every other field is left as is.
import { requireName, cleanNote, sameName } from './state.js';
import { recordAudit } from '../../../core/api/audit.js';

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
  recordAudit(`${decision} purchase order`, 'Finance', order.id, `${order.vendorName || 'Vendor'} · ₱${purchaseOrderTotal(order).toFixed(2)}${note ? ` · ${note}` : ''}`);
  return order;
}

// Purchases paid in cash, derived from Purchasing's records each time (like sales-link.js), so the
// books always match Purchasing and nothing is copied or double-counted:
// - a goods purchase order is paid when it is received (the invoice is attached on receipt);
// - an electricity or water Service Purchase Order is paid when Finance approves the bill.
const manilaDate = iso => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(iso));
export function paidPurchases() {
  try {
    return branchKeys().flatMap(key => branchOrders(key)).flatMap(order => {
      const service = order.procurementType === 'Service Purchase Order';
      const paid = service ? ['Approved', 'Received'].includes(order.status) && order.financeDecisionAt : order.status === 'Received' && order.received;
      const amount = Math.round(purchaseOrderTotal(order) * 100) / 100;
      if (!paid || !(amount > 0)) return [];
      return [{
        reference: order.id,
        date: service ? manilaDate(order.financeDecisionAt) : order.received,
        amount,
        category: service ? 'Utilities' : 'Purchases',
        description: `${service ? 'Utility bill' : 'Purchase'} · ${order.vendorName || order.provider || 'Vendor'}${order.items?.length ? ` · ${order.items.map(item => item.name).join(', ')}` : ''}`,
      }];
    }).sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference));
  } catch {
    return []; // unreadable Purchasing data never breaks Finance's books
  }
}
