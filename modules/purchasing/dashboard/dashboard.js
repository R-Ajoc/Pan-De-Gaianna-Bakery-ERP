import { initializeLayout } from '../components/purchasing-layout.js';
import {
  demoManager, loadOrders, loadRequisitions, orderTotal, money, escapeHtml, downloadBlob,
} from '../data/procurement-store.js';
import { createTablePagination } from '../components/table-pagination.js';

initializeLayout('dashboard', 'Purchasing Overview');

const orders = loadOrders(demoManager.branchId);
const requisitions = loadRequisitions(demoManager.branchId);
const recentOrdersPagination = createTablePagination(
  document.querySelector('#recentOrdersPagination'),
  renderRecentOrders,
);

function renderDashboard() {
  const received = orders.filter(order => order.status === 'Received');
  const spent = received.reduce((sum, order) => sum + orderTotal(order), 0);
  const financePending = orders.filter(order => order.status === 'Pending Finance').length;
  const openRequisitions = requisitions.filter(requisition => requisition.status === 'Open').length;

  const kpis = [
    ['Total Purchase Orders', orders.length, 'All recorded Spot Purchasing orders', '▤'],
    ['Confirmed Purchase Spend', money(spent), 'Received purchases with confirmed receipt', '₱'],
    ['Awaiting Finance', financePending, 'POs awaiting Finance decision', '◷'],
    ['Open Requisitions', openRequisitions, 'Requests ready for a PO', '＋'],
  ];
  document.querySelector('#kpis').innerHTML = kpis.map(([label, value, detail, symbol]) =>
    `<article class="card kpi"><div class="kpi-top"><span>${label}</span><span class="kpi-icon">${symbol}</span></div><strong>${value}</strong><small>${detail}</small></article>`).join('');

  document.querySelector('#statusCards').innerHTML = ['Pending Finance', 'Approved', 'Ordered', 'Received'].map(status =>
    `<article class="card status-card"><div><small><span class="status-dot dot-${status.toLowerCase().replace(/[^a-z0-9]+/g, '-')}"></span>${status}</small><strong>${orders.filter(order => order.status === status).length}</strong></div><span class="muted">›</span></article>`).join('');

  renderExpenseChart();
  renderVendorBars();
  renderIngredientBars();

  const reports = [
    ['▣', 'Daily Purchase Report', 'Purchase orders for a selected day'],
    ['▦', 'Weekly Purchase Report', 'Weekly procurement activity'],
    ['▤', 'Monthly Purchase Report', 'Monthly confirmed expense summaries'],
  ];
  document.querySelector('#quickReports').innerHTML = reports.map(([icon, title, detail]) =>
    `<article class="card report-tile"><div class="tile-icon">${icon}</div><h3>${title}</h3><p>${detail}</p></article>`).join('');

  renderRecentOrders();
}

function renderRecentOrders() {
  const recentOrders = [...orders].sort((a, b) => b.date.localeCompare(a.date));
  document.querySelector('#recentOrders').innerHTML = recentOrdersPagination.render(recentOrders, order =>
    `<tr><td><b>${escapeHtml(order.id)}</b></td><td>${escapeHtml(order.vendorName)}<br><small class="muted">${escapeHtml(order.vendorType)}</small></td><td>${escapeHtml(order.date)}</td><td>${escapeHtml(order.expected || '—')}</td><td>${money(orderTotal(order))}</td><td><span class="status status-${order.status.toLowerCase().replace(/[^a-z0-9]+/g, '-')}">${escapeHtml(order.status)}</span></td></tr>`);
}

function renderVendorBars() {
  const totals = {};
  orders.filter(order => order.status === 'Received').forEach(order => {
    totals[order.vendorName] = (totals[order.vendorName] || 0) + orderTotal(order);
  });
  renderBars('#vendorBars', Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 5), true);
}

function renderIngredientBars() {
  const totals = {};
  orders.filter(order => order.status === 'Received').forEach(order => {
    order.items.forEach(item => { totals[item.name] = (totals[item.name] || 0) + item.qty; });
  });
  renderBars('#ingredientBars', Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 5), false);
}

function renderBars(selector, data, isMoney) {
  if (!data.length) {
    document.querySelector(selector).innerHTML = '<div class="empty">No received purchases yet.</div>';
    return;
  }
  const max = Math.max(1, ...data.map(([, value]) => value));
  document.querySelector(selector).innerHTML = data.map(([name, value]) =>
    `<div class="bar-row"><span class="bar-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span><div class="track"><div class="fill" style="width:${value / max * 100}%"></div></div><span class="bar-value">${isMoney ? money(value) : value}</span></div>`).join('');
}

function renderExpenseChart() {
  const year = Number(document.querySelector('#yearFilter').value || new Date().getFullYear());
  const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const values = Array(12).fill(0);
  orders.filter(order => order.status === 'Received').forEach(order => {
    const date = order.received || order.date;
    if (Number(date.slice(0, 4)) === year) values[Number(date.slice(5, 7)) - 1] += orderTotal(order);
  });

  const canvas = document.querySelector('#expenseChart');
  const context = canvas.getContext('2d');
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);
  context.clearRect(0, 0, width, height);

  const padding = { left: 48, right: 10, top: 12, bottom: 30 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const max = Math.max(1000, ...values) * 1.15;
  context.font = '10px Inter';
  context.strokeStyle = '#E7E0D8';
  context.fillStyle = '#78716C';
  for (let index = 0; index <= 4; index++) {
    const y = padding.top + chartHeight * index / 4;
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.fillText(`${(max * (1 - index / 4) / 1000).toFixed(0)}k`, 5, y + 3);
  }
  const step = chartWidth / 12;
  const barWidth = Math.min(23, step * .56);
  values.forEach((value, index) => {
    const barHeight = value / max * chartHeight;
    const x = padding.left + index * step + (step - barWidth) / 2;
    const y = padding.top + chartHeight - barHeight;
    context.fillStyle = '#A66A3F';
    context.beginPath();
    context.roundRect(x, y, barWidth, barHeight, 4);
    context.fill();
    context.textAlign = 'center';
    context.fillStyle = '#78716C';
    context.fillText(labels[index], x + barWidth / 2, height - 9);
  });
  context.textAlign = 'left';
}

document.querySelector('#yearFilter').addEventListener('change', renderDashboard);
window.addEventListener('resize', renderExpenseChart);
document.querySelector('#export-orders').addEventListener('click', () => {
  const headers = ['po', 'branch_id', 'requisition_id', 'procurement_type', 'vendor_type', 'vendor_name', 'order_date', 'expected_delivery', 'received_date', 'status', 'total'];
  const rows = orders.map(order => [
    order.id, order.branchId, order.requisitionId || '', 'Spot Purchasing', order.vendorType,
    order.vendorName, order.date, order.expected || '', order.received || '', order.status, orderTotal(order),
  ]);
  const csv = [headers, ...rows].map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  downloadBlob(csv, 'gis-purchase-orders.csv', 'text/csv');
});

renderDashboard();
