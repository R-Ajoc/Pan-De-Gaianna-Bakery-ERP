import { initializeLayout } from '../components/purchasing-layout.js';
import { loadSuppliers, loadOrders, getSupplier, orderTotal, money, escapeHtml, downloadBlob } from '../data/procurement-store.js';

initializeLayout('reports', 'Reports');

const suppliers = loadSuppliers();
const orders = loadOrders();
const reportDefinitions = [
  { key: 'daily', name: 'Daily Purchase Report', description: 'Purchase orders for a selected day.', icon: '▣' },
  { key: 'weekly', name: 'Weekly Purchase Report', description: 'Weekly procurement activity.', icon: '▦' },
  { key: 'monthly', name: 'Monthly Purchase Report', description: 'Monthly purchasing expenses and order summary.', icon: '▤' },
  { key: 'history', name: 'Purchase History', description: 'All purchase orders and statuses.', icon: '◷' },
  { key: 'supplier', name: 'Supplier Transaction Report', description: 'Supplier orders and received values.', icon: '♧' },
  { key: 'expense', name: 'Purchase Expense Summary', description: 'Expenses by item category and source.', icon: '₱' },
];

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2400);
}

function orderTable(data, title) {
  return `<h3>${title}</h3><div class="table-scroll"><table><thead><tr><th>PO Number</th><th>Supplier</th><th>Source</th><th>Order Date</th><th>Received</th><th>Items</th><th>Amount</th><th>Status</th></tr></thead><tbody>${data.map(order => `<tr><td>${order.id}</td><td>${escapeHtml(getSupplier(suppliers, order.supplierId).name)}</td><td>${escapeHtml(order.source)}</td><td>${order.date}</td><td>${order.received || '—'}</td><td>${order.items.map(item => escapeHtml(item.name)).join(', ')}</td><td>${money(orderTotal(order))}</td><td>${order.status}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No records found for this period.</td></tr>'}</tbody><tfoot><tr><th colspan="6">Total value of listed orders</th><th>${money(data.reduce((sum, order) => sum + orderTotal(order), 0))}</th><th></th></tr></tfoot></table></div>`;
}

function categoryFor(name) {
  const text = name.toLowerCase();
  if (/flour|sugar|yeast|margarine|cheese|milk|butter|egg|cocoa|bread/.test(text)) return 'Baking ingredients';
  if (/oil|juice|water|coffee|beverage/.test(text)) return 'Beverages & liquids';
  if (/box|bag|pack|wrapper/.test(text)) return 'Packaging';
  return 'Other supplies';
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
  } else if (key === 'supplier') {
    content = `<h3>Supplier Transaction Report</h3><div class="table-scroll"><table><thead><tr><th>Supplier</th><th>Orders</th><th>Received</th><th>Received value</th><th>Preferred</th></tr></thead><tbody>${suppliers.map(supplier => {
      const supplierOrders = orders.filter(order => order.supplierId === supplier.id);
      const received = supplierOrders.filter(order => order.status === 'Received');
      return `<tr><td>${escapeHtml(supplier.name)}</td><td>${supplierOrders.length}</td><td>${received.length}</td><td>${money(received.reduce((sum, order) => sum + orderTotal(order), 0))}</td><td>${supplier.preferred ? 'Yes' : 'No'}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  } else if (key === 'expense') {
    const categories = {};
    orders.filter(order => order.status === 'Received').forEach(order => order.items.forEach(item => {
      const category = categoryFor(item.name);
      categories[category] = (categories[category] || 0) + item.qty * item.price;
    }));
    content = `<h3>Purchase Expense Summary</h3><p class="muted">Based on confirmed received purchase orders only.</p><div class="table-scroll"><table><thead><tr><th>Item Category</th><th>Received Purchase Expense</th></tr></thead><tbody>${Object.entries(categories).sort((a, b) => b[1] - a[1]).map(([name, value]) => `<tr><td>${escapeHtml(name)}</td><td><b>${money(value)}</b></td></tr>`).join('')}</tbody><tfoot><tr><th>Total</th><th>${money(Object.values(categories).reduce((sum, value) => sum + value, 0))}</th></tr></tfoot></table></div>`;
  }

  document.querySelector('#reportOutput').innerHTML = `<div class="table-head"><div><h2>${definition.name}</h2><div class="panel-sub">Generated ${new Date().toLocaleString('en-PH')}</div></div><button class="btn small" id="download-report">↓ Download CSV</button></div><div class="panel" id="reportContent">${content}</div>`;
  document.querySelector('#download-report').addEventListener('click', downloadReport);
  document.querySelector('#reportOutput').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function downloadReport() {
  const table = document.querySelector('#reportContent table');
  if (!table) return;
  const rows = [...table.querySelectorAll('tr')].map(row =>
    [...row.children].map(cell => cell.innerText.replace(/,/g, ' ')));
  downloadBlob(rows.map(row => row.join(',')).join('\n'), 'procurement-report.csv', 'text/csv');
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
  const printWindow = window.open('', '_blank');
  printWindow.document.write(`<html><head><title>Procurement Report</title><style>body{font:12px Arial;padding:25px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:7px;text-align:left}</style></head><body>${content.innerHTML}</body></html>`);
  printWindow.document.close();
  printWindow.print();
});
