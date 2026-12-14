import { seedAlerts, seedOrders } from './sample-purchasing.js';
import { getCurrentUser } from '../../../core/auth/session.js';

// The person acting is the signed-in user (requisitions and POs record their name); the demo
// manager is only the fallback when nobody is signed in. The branch is the single demo branch.
const signedIn = getCurrentUser();
export const demoManager = Object.freeze({
  id: signedIn?.employeeId || 'manager-demo-001',
  fullName: signedIn?.fullName || 'Bakery Manager',
  initials: signedIn ? signedIn.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() : 'BM',
  role: signedIn?.role || 'Manager',
  branchId: 'branch-pan-de-gaianna-main',
  branchName: 'Pan De Gianna Bakery',
});

const clone = value => JSON.parse(JSON.stringify(value));

// Calendar date in the Philippines (YYYY-MM-DD). toISOString() gives the UTC date, which is still
// "yesterday" before 8:00 AM Manila time.
export function manilaDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
const storageKey = (branchId = demoManager.branchId) => `gis_purchasing_${branchId}`;
const sampleStatusSeedKey = `gis_purchasing_status_samples_v1_${demoManager.branchId}`;
const sampleStatusOrderIds = new Set(['PO-2026-003', 'PO-2026-004', 'PO-2026-005', 'PO-2026-006']);

function readArray(key, fallback = []) {
  const raw = localStorage.getItem(key);
  if (!raw) return clone(fallback);
  const value = JSON.parse(raw);
  if (!Array.isArray(value)) throw new TypeError(`Expected an array in local storage key "${key}".`);
  return value;
}

function migrateLegacyOrders() {
  const legacyOrders = readArray('gis_orders');
  if (!legacyOrders.length) return null;

  const legacySuppliers = readArray('gis_suppliers');
  return legacyOrders.map(order => ({
    ...order,
    branchId: demoManager.branchId,
    branchName: demoManager.branchName,
    requisitionId: order.requisitionId || '',
    procurementType: 'Spot Purchasing',
    vendorType: 'Local Store',
    vendorCategory: 'Other Local Store',
    vendorName: legacySuppliers.find(supplier => supplier.id === Number(order.supplierId))?.name || 'Legacy vendor',
    financeStatus: order.status === 'Pending' ? 'Pending' : 'Approved',
    status: order.status === 'Pending' ? 'Pending Finance' : order.status,
    invoice: order.invoice || null,
  }));
}

function loadState(branchId = demoManager.branchId) {
  const key = storageKey(branchId);
  const raw = localStorage.getItem(key);
  if (raw) {
    const state = JSON.parse(raw);
    if (!state || !Array.isArray(state.orders) || !Array.isArray(state.requisitions)) {
      throw new TypeError(`Expected orders and requisitions in local storage key "${key}".`);
    }
    const branchState = {
      orders: state.orders.filter(order => order.branchId === branchId),
      requisitions: state.requisitions.filter(requisition => requisition.branchId === branchId),
    };
    if (branchId === demoManager.branchId && !localStorage.getItem(sampleStatusSeedKey)) {
      const existingIds = new Set(branchState.orders.map(order => order.id));
      const sampleOrders = seedOrders.filter(order => sampleStatusOrderIds.has(order.id)
        && order.branchId === branchId
        && !existingIds.has(order.id));
      if (sampleOrders.length) {
        branchState.orders.push(...clone(sampleOrders));
        localStorage.setItem(key, JSON.stringify(branchState));
      }
      localStorage.setItem(sampleStatusSeedKey, 'true');
    }
    return branchState;
  }

  const migrated = branchId === demoManager.branchId ? migrateLegacyOrders() : null;
  const orders = migrated || clone(seedOrders).filter(order => order.branchId === branchId);
  const state = { orders, requisitions: [] };
  localStorage.setItem(key, JSON.stringify(state));
  return state;
}

export function loadOrders(branchId = demoManager.branchId) {
  return loadState(branchId).orders;
}

export function loadRequisitions(branchId = demoManager.branchId) {
  return loadState(branchId).requisitions;
}

export function loadInventoryAlerts(branchId = demoManager.branchId) {
  const alerts = readArray('gis_inventory_alerts', seedAlerts);
  return alerts.filter(alert => alert.branchId === branchId);
}

export function saveProcurement(orders, requisitions, branchId = demoManager.branchId) {
  if (orders.some(order => order.branchId !== branchId)
    || requisitions.some(requisition => requisition.branchId !== branchId)) {
    throw new Error('Cannot save purchasing records for a different branch.');
  }
  localStorage.setItem(storageKey(branchId), JSON.stringify({ orders, requisitions }));
}

export function orderTotal(order) {
  return order.items.reduce((sum, item) => sum + item.qty * item.price, 0);
}

export function money(value) {
  return `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function downloadBlob(data, name, type) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
