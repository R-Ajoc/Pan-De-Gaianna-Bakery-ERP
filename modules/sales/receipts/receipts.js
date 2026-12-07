import { initializeLayout } from '../components/sales-layout.js';
import { formatDateTime, formatPeso } from '../data/sales-model.js';
import { refreshSalesData, salesStorageNotice } from '../data/sales-store.js';
import { getReceiptHistory, searchReceiptHistory } from './receipt-model.js';
import { renderReceipt } from './receipt-renderer.js';
import { getPreOrderAcknowledgments, searchPreOrderAcknowledgments } from './pre-order-receipt-model.js';
import { renderPreOrderAcknowledgment } from './pre-order-receipt-renderer.js';
import { customerDisplayName } from '../data/customer-model.js';
import { paginateItems, renderPagination } from '../components/pagination.js';

initializeLayout('receipts', 'Receipts');
const search = document.querySelector('#receipt-search'); const rows = document.querySelector('#receipt-rows'); const dialog = document.querySelector('#receipt-dialog');
let records = []; let returnFocus = null; let currentPage = 1;
function cell(row, text, cls = '') { const td = document.createElement('td'); td.textContent = String(text ?? '—'); if (cls) td.className = cls; row.append(td); return td; }
function empty(message) { const row = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 10; td.textContent = message; row.append(td); rows.replaceChildren(row); }
function button(parent, label, action, reference) { const b = document.createElement('button'); b.type = 'button'; b.className = 'receipt-action'; b.dataset.action = action; b.dataset.reference = reference; b.textContent = label; parent.append(b); }
function render() {
  const data = refreshSalesData(); const notice = document.querySelector('#storage-notice'); notice.hidden = !salesStorageNotice; notice.textContent = salesStorageNotice;
  const type = document.querySelector('#receipt-type').value; const query = search.value;
  const salesReceipts = type === 'pre-order' ? [] : searchReceiptHistory(getReceiptHistory(data), query)
    .filter(record => type !== 'pre-order-fulfillment' || record.transaction.type === 'pre-order-fulfillment')
    .filter(record => type !== 'walk-in' || record.transaction.type !== 'pre-order-fulfillment')
    .map(record => ({ kind: record.transaction.type === 'pre-order-fulfillment' ? 'fulfillment' : 'walk-in', ...record, date: record.transaction.createdAt }));
  const preOrders = ['walk-in', 'pre-order-fulfillment'].includes(type) ? [] : searchPreOrderAcknowledgments(getPreOrderAcknowledgments(data), query)
    .map(record => ({ kind: 'pre-order', ...record, date: record.preOrder.createdAt }));
  records = [...salesReceipts, ...preOrders].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  document.querySelector('#receipt-count').textContent = `${records.length} ${records.length === 1 ? 'record' : 'records'}`;
  const pagination = document.querySelector('#receipt-pagination');
  if (salesStorageNotice) {
    renderPagination(pagination, paginateItems([], 1), () => {});
    return empty('Receipt history is unavailable until Sales data access is restored.');
  }
  if (!records.length) {
    renderPagination(pagination, paginateItems([], 1), () => {});
    return empty('No matching saved receipts or pre-order acknowledgments.');
  }
  const pageInfo = paginateItems(records, currentPage);
  currentPage = pageInfo.page;
  renderPagination(pagination, pageInfo, page => { currentPage = page; render(); });
  rows.replaceChildren(...pageInfo.items.map(record => {
    const row = document.createElement('tr');
    if (record.kind === 'walk-in' || record.kind === 'fulfillment') {
      const t = record.transaction; const isFulfillment = record.kind === 'fulfillment';
      cell(row, isFulfillment ? 'Pre-order fulfillment' : 'Walk-in sale'); cell(row, t.receiptReference, 'receipt-reference'); cell(row, isFulfillment ? t.preOrderReference : t.reference);
      cell(row, isFulfillment ? customerDisplayName(record.preOrder) : '—');
      cell(row, formatDateTime(t.createdAt)); cell(row, t.cashier?.displayName); cell(row, t.itemCount ?? t.items?.length); cell(row, formatPeso(t.totalCentavos));
      cell(row, isFulfillment ? (record.payment?.purpose === 'pre-order-balance' ? `Cash balance ${formatPeso(record.payment.amountAppliedCentavos)}` : 'Fully prepaid') : record.payment?.method === 'cash' ? 'Cash' : record.payment?.method);
      const actions = document.createElement('td'); actions.className = 'receipt-actions-cell'; button(actions, 'View Receipt', 'view', t.reference); button(actions, 'Print / Reprint', 'print', t.reference); row.append(actions);
    } else {
      const p = record.preOrder; cell(row, 'Pre-order deposit'); cell(row, p.acknowledgmentReference, 'receipt-reference'); cell(row, p.reference); cell(row, customerDisplayName(p));
      cell(row, formatDateTime(p.createdAt)); cell(row, p.cashier?.displayName); cell(row, p.itemCount); cell(row, formatPeso(p.totalCentavos)); cell(row, `Cash deposit ${formatPeso(record.payment?.amountAppliedCentavos)}`);
      const actions = document.createElement('td'); actions.className = 'receipt-actions-cell'; button(actions, 'View Acknowledgment', 'view', p.reference); button(actions, 'Print / Reprint', 'print', p.reference); row.append(actions);
    }
    return row;
  }));
}
function open(reference, shouldPrint = false) {
  const record = records.find(item => ['walk-in', 'fulfillment'].includes(item.kind)
    ? item.transaction.reference === reference : item.preOrder.reference === reference);
  const content = document.querySelector('#receipt-content'); const error = document.querySelector('#receipt-error'); error.hidden = true; error.textContent = '';
  try { if (!record) throw new Error('This saved receipt is no longer available. Refresh history and retry.'); ['walk-in', 'fulfillment'].includes(record.kind) ? renderReceipt(content, record) : renderPreOrderAcknowledgment(content, record); }
  catch (e) { content.replaceChildren(); error.textContent = e.message; error.hidden = false; }
  returnFocus = document.activeElement; dialog.showModal(); document.querySelector('#receipt-done').focus(); if (shouldPrint && !error.textContent) window.print();
}
rows.addEventListener('click', event => { const b = event.target.closest('button[data-action]'); if (b) open(b.dataset.reference, b.dataset.action === 'print'); });
search.addEventListener('input', () => { currentPage = 1; render(); }); document.querySelector('#receipt-type').addEventListener('change', () => { currentPage = 1; render(); });
document.querySelector('#close-receipt').addEventListener('click', () => dialog.close()); document.querySelector('#receipt-done').addEventListener('click', () => dialog.close());
document.querySelector('#receipt-print').addEventListener('click', () => window.print()); dialog.addEventListener('close', () => { if (returnFocus?.isConnected) returnFocus.focus(); });
window.addEventListener('storage', event => { if (event.key === 'pan-de-gaianna.sales.v1') render(); }); render();
