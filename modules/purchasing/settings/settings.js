import { initializeLayout } from '../components/purchasing-layout.js';
import {
  demoManager, loadOrders, loadRequisitions, saveProcurement, resetProcurement, orderTotal, downloadBlob,
} from '../data/procurement-store.js';

initializeLayout('settings', 'Data & Settings');

let orders = loadOrders(demoManager.branchId);
let requisitions = loadRequisitions(demoManager.branchId);

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2400);
}

function exportCsv(type) {
  const rows = type === 'orders'
    ? orders.map(order => ({
        po: order.id,
        branch_id: order.branchId,
        requisition_id: order.requisitionId,
        procurement_type: 'Spot Purchasing',
        vendor_type: order.vendorType,
        vendor_category: order.vendorCategory,
        vendor_name: order.vendorName,
        order_date: order.date,
        expected_delivery: order.expected,
        received_date: order.received,
        status: order.status,
        items: order.items.map(item => `${item.name} ${item.qty} ${item.unit}`).join('; '),
        total: orderTotal(order),
      }))
    : requisitions.map(requisition => ({
        requisition_id: requisition.id,
        branch_id: requisition.branchId,
        source_type: requisition.sourceType,
        source_reference: requisition.alertId,
        created_at: requisition.createdAt,
        status: requisition.status,
        purchase_order_id: requisition.poId,
        items: requisition.items.map(item => `${item.name} ${item.qty} ${item.unit}`).join('; '),
      }));
  const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const csv = [keys.join(','), ...rows.map(row => keys.map(key => `"${String(row[key] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  downloadBlob(csv, `gis-${type}.csv`, 'text/csv');
}

document.querySelector('#export-orders').addEventListener('click', () => exportCsv('orders'));
document.querySelector('#export-requisitions').addEventListener('click', () => exportCsv('requisitions'));
document.querySelector('#export-backup').addEventListener('click', () => {
  downloadBlob(JSON.stringify({ branchId: demoManager.branchId, requisitions, orders }, null, 2), 'gis-purchasing-backup.json', 'application/json');
});
document.querySelector('#choose-backup').addEventListener('click', () => document.querySelector('#restoreFile').click());
document.querySelector('#restoreFile').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    if (backup.branchId !== demoManager.branchId || !Array.isArray(backup.requisitions) || !Array.isArray(backup.orders)
      || backup.requisitions.some(record => record.branchId !== demoManager.branchId)
      || backup.orders.some(record => record.branchId !== demoManager.branchId)) {
      throw new Error('Backup must contain this branch’s requisitions and orders.');
    }
    requisitions = backup.requisitions;
    orders = backup.orders;
    saveProcurement(orders, requisitions, demoManager.branchId);
    toast('Branch purchasing backup restored.');
  } catch (error) {
    toast(error.message || 'Invalid backup file.');
  }
  event.target.value = '';
});
document.querySelector('#reset-data').addEventListener('click', () => {
  if (!confirm('Reset this branch’s purchasing data to the original demo records?')) return;
  const reset = resetProcurement(demoManager.branchId);
  orders = reset.orders;
  requisitions = reset.requisitions;
  toast('Branch demo data restored.');
});
