import { initializeLayout } from '../components/purchasing-layout.js';
import { loadSuppliers, loadOrders, saveProcurement, resetProcurement, getSupplier, orderTotal, downloadBlob } from '../data/procurement-store.js';

initializeLayout('settings', 'Data & Settings');

let suppliers = loadSuppliers();
let orders = loadOrders();

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2400);
}

function exportCsv(type) {
  const rows = type === 'orders'
    ? orders.map(order => ({
        po: order.id, supplier: getSupplier(suppliers, order.supplierId).name, source: order.source,
        order_date: order.date, expected_delivery: order.expected, received_date: order.received,
        status: order.status, items: order.items.map(item => `${item.name} ${item.qty} ${item.unit}`).join('; '),
        total: orderTotal(order),
      }))
    : suppliers;
  const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const csv = [keys.join(','), ...rows.map(row => keys.map(key => `"${String(row[key] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  downloadBlob(csv, `gis-${type}.csv`, 'text/csv');
}

document.querySelector('#export-orders').addEventListener('click', () => exportCsv('orders'));
document.querySelector('#export-suppliers').addEventListener('click', () => exportCsv('suppliers'));
document.querySelector('#export-backup').addEventListener('click', () => {
  downloadBlob(JSON.stringify({ suppliers, orders }, null, 2), 'gis-procurement-backup.json', 'application/json');
});
document.querySelector('#choose-backup').addEventListener('click', () => document.querySelector('#restoreFile').click());
document.querySelector('#restoreFile').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    if (!Array.isArray(backup.suppliers) || !Array.isArray(backup.orders)) throw new Error('Invalid backup');
    suppliers = backup.suppliers;
    orders = backup.orders;
    saveProcurement(suppliers, orders);
    toast('Backup restored.');
  } catch {
    toast('Invalid backup file.');
  }
  event.target.value = '';
});
document.querySelector('#reset-data').addEventListener('click', () => {
  if (!confirm('Reset all local data to the original demo records?')) return;
  const reset = resetProcurement();
  suppliers = reset.suppliers;
  orders = reset.orders;
  toast('Demo data restored.');
});
