import { initializeLayout } from '../components/purchasing-layout.js';
import { demoManager, loadOrders, orderTotal, money, escapeHtml, downloadBlob } from '../data/procurement-store.js';
import { createTablePagination } from '../components/table-pagination.js';

initializeLayout('reports', 'Reports');

const orders = loadOrders(demoManager.branchId);
const reportDefinitions = [
  { key: 'daily', name: 'Daily Purchase Report', description: 'Purchase orders for a selected day.', icon: '▣' },
  { key: 'weekly', name: 'Weekly Purchase Report', description: 'Weekly procurement activity.', icon: '▦' },
  { key: 'monthly', name: 'Monthly Purchase Report', description: 'Monthly purchasing expenses and order summary.', icon: '▤' },
  { key: 'history', name: 'Purchase History', description: 'All purchase orders and statuses.', icon: '◷' },
  { key: 'vendor', name: 'Vendor Transaction Report', description: 'Typed vendor orders and received values.', icon: '♧' },
  { key: 'expense', name: 'Purchase Expense Summary', description: 'Expenses by item category and source.', icon: '₱' },
];

let reportRows = [];
let reportColumnCount = 0;
let reportPagination;

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2400);
}

function tableMarkup(headers, footer = '') {
  reportColumnCount = headers.length;
  return `<div class="table-scroll"><table><thead><tr>${headers.map(header => `<th>${header}</th>`).join('')}</tr></thead><tbody id="reportRowsBody"></tbody>${footer}</table></div><div id="reportPagination"></div>`;
}

function orderTable(data, title) {
  reportRows = data.map(order => `<tr><td>${escapeHtml(order.id)}</td><td>${escapeHtml(order.vendorName)}</td><td>${escapeHtml(order.vendorType)}</td><td>${escapeHtml(order.date)}</td><td>${escapeHtml(order.received || '—')}</td><td>${order.items.map(item => escapeHtml(item.name)).join(', ')}</td><td>${money(orderTotal(order))}</td><td>${escapeHtml(order.status)}</td></tr>`);
  const total = money(data.reduce((sum, order) => sum + orderTotal(order), 0));
  const footer = `<tfoot><tr><th colspan="6">Total value of listed orders</th><th>${total}</th><th></th></tr></tfoot>`;
  return `<h3>${escapeHtml(title)}</h3>${tableMarkup(['PO Number', 'Vendor', 'Vendor type', 'PO Date', 'Received', 'Items', 'Amount', 'Status'], footer)}`;
}

function categoryFor(name) {
  const text = name.toLowerCase();
  if (/flour|sugar|yeast|margarine|cheese|milk|butter|egg|cocoa|bread/.test(text)) return 'Baking ingredients';
  if (/oil|juice|water|coffee|beverage/.test(text)) return 'Beverages & liquids';
  if (/box|bag|pack|wrapper/.test(text)) return 'Packaging';
  return 'Other supplies';
}

function renderReportRows() {
  const body = document.querySelector('#reportRowsBody');
  if (!body || !reportPagination) return;
  const rows = reportPagination.render(reportRows, row => row);
  body.innerHTML = reportRows.length
    ? rows
    : `<tr><td colspan="${reportColumnCount}" class="empty">No records found for this report.</td></tr>`;
}

function setupReportPagination() {
  reportPagination = createTablePagination(document.querySelector('#reportPagination'), renderReportRows);
  renderReportRows();
}

function generateReport(key) {
  const today = new Date().toISOString().slice(0, 10);
  const definition = reportDefinitions.find(report => report.key === key);
  let content = '';
  let data = [...orders];

  if (key === 'daily') {
    const date = prompt('Enter report date (YYYY-MM-DD):', today);
    if (date === null) return;
    data = data.filter(order => order.date === date || order.received === date);
    content = orderTable(data, `Daily Purchase Report · ${date}`);
  } else if (key === 'weekly') {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 6);
    const startDate = start.toISOString().slice(0, 10);
    const endDate = end.toISOString().slice(0, 10);
    data = data.filter(order => order.date >= startDate && order.date <= endDate);
    content = orderTable(data, `Weekly Purchase Report · ${startDate} to ${endDate}`);
  } else if (key === 'monthly') {
    const month = prompt('Enter month (YYYY-MM):', today.slice(0, 7));
    if (month === null) return;
    data = data.filter(order => order.date.slice(0, 7) === month || (order.received || '').slice(0, 7) === month);
    content = orderTable(data, `Monthly Purchase Report · ${month}`);
  } else if (key === 'history') {
    content = orderTable(data, 'Purchase History');
  } else if (key === 'vendor') {
    const vendors = [...new Set(orders.map(order => order.vendorName))].sort();
    reportRows = vendors.map(vendor => {
      const vendorOrders = orders.filter(order => order.vendorName === vendor);
      const received = vendorOrders.filter(order => order.status === 'Received');
      const receivedValue = received.reduce((sum, order) => sum + orderTotal(order), 0);
      return `<tr><td>${escapeHtml(vendor)}</td><td>${escapeHtml(vendorOrders[0].vendorType)}</td><td>${vendorOrders.length}</td><td>${received.length}</td><td>${money(receivedValue)}</td></tr>`;
    });
    content = `<h3>Vendor Transaction Report</h3>${tableMarkup(['Vendor', 'Type', 'Orders', 'Received', 'Received value'])}`;
  } else if (key === 'expense') {
    const categories = {};
    orders.filter(order => order.status === 'Received').forEach(order => order.items.forEach(item => {
      const category = categoryFor(item.name);
      categories[category] = (categories[category] || 0) + item.qty * item.price;
    }));
    const entries = Object.entries(categories).sort((a, b) => b[1] - a[1]);
    reportRows = entries.map(([name, value]) => `<tr><td>${escapeHtml(name)}</td><td><b>${money(value)}</b></td></tr>`);
    const total = money(entries.reduce((sum, [, value]) => sum + value, 0));
    const footer = `<tfoot><tr><th>Total</th><th>${total}</th></tr></tfoot>`;
    content = `<h3>Purchase Expense Summary</h3><p class="muted">Based on confirmed received purchase orders only.</p>${tableMarkup(['Item Category', 'Received Purchase Expense'], footer)}`;
  }

  document.querySelector('#reportOutput').innerHTML = `<div class="table-head"><div><h2>${definition.name}</h2><div class="panel-sub">Generated ${new Date().toLocaleString('en-PH')}</div></div><button class="btn small" id="download-report">↓ Download CSV</button></div><div class="panel" id="reportContent">${content}</div>`;
  setupReportPagination();
  document.querySelector('#download-report').addEventListener('click', downloadReport);
  document.querySelector('#reportOutput').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function downloadReport() {
  const table = document.querySelector('#reportContent table');
  if (!table) return;
  const rowsTable = document.createElement('table');
  rowsTable.innerHTML = `<tbody>${reportRows.join('')}</tbody>`;
  const rows = [
    ...table.querySelectorAll('thead tr'),
    ...rowsTable.querySelectorAll('tbody tr'),
    ...table.querySelectorAll('tfoot tr'),
  ].map(row => [...row.children].map(cell => cell.innerText.trim()));
  const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
  downloadBlob(csv, 'procurement-report.csv', 'text/csv');
}

document.querySelector('#allReports').innerHTML = reportDefinitions.map(report =>
  `<article class="card report-tile" data-report="${report.key}"><div class="tile-icon">${report.icon}</div><h3>${report.name}</h3><p>${report.description}</p></article>`).join('');
document.querySelector('#allReports').addEventListener('click', event => {
  const tile = event.target.closest('[data-report]');
  if (tile) generateReport(tile.dataset.report);
});

document.querySelector('#print-report').addEventListener('click', () => {
  const content = document.querySelector('#reportContent');
  if (!content?.innerHTML) { toast('Generate a report first.'); return; }
  const printableContent = content.cloneNode(true);
  const printableBody = printableContent.querySelector('#reportRowsBody');
  if (printableBody) {
    printableBody.innerHTML = reportRows.length
      ? reportRows.join('')
      : `<tr><td colspan="${reportColumnCount}" class="empty">No records found for this report.</td></tr>`;
  }
  const printWindow = window.open('', '_blank');
  printWindow.document.write(`<html><head><title>Procurement Report</title><style>body{font:12px Arial;padding:25px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:7px;text-align:left}.table-pagination{display:none}</style></head><body>${printableContent.innerHTML}</body></html>`);
  printWindow.document.close();
  printWindow.print();
});
