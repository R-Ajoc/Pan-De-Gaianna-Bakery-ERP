import { seedSuppliers, seedOrders } from './sample-purchasing.js';

const clone = value => JSON.parse(JSON.stringify(value));

export function loadSuppliers() {
  try { return JSON.parse(localStorage.getItem('gis_suppliers')) || clone(seedSuppliers); }
  catch { return clone(seedSuppliers); }
}

export function loadOrders() {
  try { return JSON.parse(localStorage.getItem('gis_orders')) || clone(seedOrders); }
  catch { return clone(seedOrders); }
}

export function saveProcurement(suppliers, orders) {
  localStorage.setItem('gis_suppliers', JSON.stringify(suppliers));
  localStorage.setItem('gis_orders', JSON.stringify(orders));
}

export function resetProcurement() {
  const suppliers = clone(seedSuppliers);
  const orders = clone(seedOrders);
  saveProcurement(suppliers, orders);
  return { suppliers, orders };
}

export function getSupplier(suppliers, id) {
  return suppliers.find(supplier => supplier.id === Number(id)) || { name: 'Unknown supplier' };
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
