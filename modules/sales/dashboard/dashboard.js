import { initializeLayout } from '../components/sales-layout.js';
import { demoCashier } from '../data/sales-seed.js';
import { getSalesData, refreshSalesData, salesStorageNotice } from '../data/sales-store.js';
import { businessDate, deriveDashboardMetrics, formatBusinessDate, formatDateTime, formatPeso, formatStatus } from '../data/sales-model.js';
import { customerDisplayName } from '../data/customer-model.js';
import { buildPickupCalendar, pickupTime, pickupsForDate } from './pickup-calendar-model.js';
import { getSalesPeriodHistory } from './sales-history-model.js';
import { paginateItems, renderPagination } from '../components/pagination.js';
import { icon } from '../components/icons.js';

initializeLayout('dashboard', 'Cashier Dashboard');
document.querySelector('#welcome-name').textContent = demoCashier.firstName;

const definitions = [
  { title: "Today's Sales", iconName: 'sales', render: metrics => formatPeso(metrics.salesCentavos) },
  { title: "Today's Transactions", iconName: 'receipt', render: metrics => metrics.transactionCount.toLocaleString('en-PH') },
  { title: 'Pending Pre-orders', iconName: 'preorder', render: metrics => metrics.pendingPreOrders.toLocaleString('en-PH') },
  { title: 'Ready for Pickup', iconName: 'bread', render: metrics => metrics.readyForPickup.toLocaleString('en-PH') },
];
let displayed = new Date(`${businessDate()}T12:00:00+08:00`); let selectedDate = businessDate(); let currentData; let historyPage = 1;

function appendTextCell(row, value, className = '') { const cell = document.createElement('td'); if (className) cell.className = className; cell.textContent = value; row.append(cell); return cell; }
function emptyRow(body, columns, message) { const row = document.createElement('tr'); row.className = 'empty-row'; const cell = document.createElement('td'); cell.colSpan = columns; cell.textContent = message; row.append(cell); body.replaceChildren(row); }
function tone(status) { if (['completed', 'ready', 'collected'].includes(status)) return 'tone-success'; if (['pending', 'confirmed'].includes(status)) return 'tone-warning'; if (status === 'cancelled') return 'tone-danger'; return ''; }

function renderTransactions(data) {
  const body = document.querySelector('#recent-transactions');
  const period = document.querySelector('#history-period').value;
  const selectedHistoryDate = document.querySelector('#history-date').value || businessDate();
  const history = getSalesPeriodHistory(data.transactions, period, selectedHistoryDate);
  const pageInfo = paginateItems(history.transactions, historyPage);
  historyPage = pageInfo.page;
  const periodLabels = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
  const salesLabels = { daily: 'Sales for this day', weekly: 'Sales for this week', monthly: 'Sales for this month', yearly: 'Sales for this year' };
  document.querySelector('#history-range').textContent = `${periodLabels[period]} · ${history.startDate}${history.startDate === history.endDate ? '' : ` to ${history.endDate}`}`;
  document.querySelector('#history-sales-label').textContent = salesLabels[period];
  document.querySelector('#history-sales').textContent = formatPeso(history.salesCentavos);
  document.querySelector('#history-transactions').textContent = history.transactionCount.toLocaleString('en-PH');
  document.querySelector('#transaction-count').textContent = `${history.transactionCount} ${history.transactionCount === 1 ? 'transaction' : 'transactions'}`;
  const pagination = document.querySelector('#history-pagination');
  renderPagination(pagination, pageInfo, page => { historyPage = page; renderTransactions(data); });
  if (!pageInfo.items.length) return emptyRow(body, 5, 'No completed sales for this period.');
  body.replaceChildren(...pageInfo.items.map(record => {
    const row = document.createElement('tr'); appendTextCell(row, record.reference, 'record-ref'); appendTextCell(row, formatDateTime(record.createdAt));
    appendTextCell(row, Number.isFinite(record.itemCount) ? `${record.itemCount} ${record.itemCount === 1 ? 'item' : 'items'}` : '—'); appendTextCell(row, formatPeso(record.totalCentavos));
    const statusCell = document.createElement('td'); const badge = document.createElement('span'); badge.className = `status-badge ${tone(record.status)}`; const dot = document.createElement('span'); dot.className = 'status-dot'; badge.append(dot, document.createTextNode(formatStatus(record.status))); statusCell.append(badge); row.append(statusCell); return row;
  }));
}

function renderPickupDetails(order) {
  const content = document.querySelector('#pickup-detail-content'); content.replaceChildren();
  const title = document.createElement('h3'); title.textContent = `${order.reference} · ${customerDisplayName(order)}`;
  const details = document.createElement('dl'); details.className = 'pickup-detail-list';
  const add = (label, value) => { const row = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = label; const dd = document.createElement('dd'); dd.textContent = value; row.append(dt, dd); details.append(row); };
  add('Contact', order.customer?.contactNumber || order.contactNumber || '—'); add('Pickup schedule', formatDateTime(order.pickupAt));
  add('Pre-order status', formatStatus(order.status)); add('Remaining balance', formatPeso(Number.isSafeInteger(order.remainingBalanceCentavos) ? order.remainingBalanceCentavos : 0));
  const itemsTitle = document.createElement('h4'); itemsTitle.textContent = 'Order items'; const list = document.createElement('ul'); list.className = 'pickup-detail-items';
  for (const item of order.items || []) { const li = document.createElement('li'); li.textContent = `${item.productName} · ${item.quantity} × ${formatPeso(item.unitPriceCentavos)}${item.unit ? ` ${item.unit}` : ''} = ${formatPeso(item.lineSubtotalCentavos)}`; list.append(li); }
  content.append(title, details, itemsTitle, list); document.querySelector('#pickup-detail-dialog').showModal(); document.querySelector('#close-pickup-detail').focus();
}

function renderPickups(data) {
  const year = displayed.getUTCFullYear(); const monthIndex = displayed.getUTCMonth();
  document.querySelector('#pickup-month').textContent = new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, monthIndex, 1)));
  document.querySelector('#selected-date-title').textContent = new Intl.DateTimeFormat('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${selectedDate}T12:00:00Z`));
  const orders = data.preOrders.filter(order => !['collected', 'cancelled', 'completed'].includes(order.status));
  const calendar = document.querySelector('#pickup-calendar'); const weeks = buildPickupCalendar(year, monthIndex, orders, businessDate(), selectedDate);
  calendar.replaceChildren(...weeks.map(week => {
    const row = document.createElement('div'); row.className = 'calendar-week'; row.setAttribute('role', 'row');
    week.forEach(day => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'calendar-day'; button.setAttribute('role', 'gridcell'); button.dataset.date = day.date; button.setAttribute('aria-selected', String(day.isSelected));
      if (!day.inMonth) button.classList.add('outside-month'); if (day.isToday) button.classList.add('is-today'); if (day.isSelected) button.classList.add('is-selected');
      const number = document.createElement('span'); number.className = 'calendar-day-number'; number.textContent = String(day.day); button.append(number);
      if (day.confirmedCount) { const label = document.createElement('span'); label.className = 'calendar-status confirmed'; label.textContent = `${day.confirmedCount} confirmed`; button.append(label); }
      if (day.readyCount) { const label = document.createElement('span'); label.className = 'calendar-status ready'; label.textContent = `${day.readyCount} ready`; button.append(label); }
      if (day.pickupCount > 1) { const count = document.createElement('span'); count.className = 'calendar-count'; count.textContent = `${day.pickupCount} pickups`; button.append(count); }
      button.setAttribute('aria-label', `${day.date}${day.pickupCount ? `, ${day.confirmedCount} confirmed, ${day.readyCount} ready, ${day.pickupCount} pickups` : ', no pickups'}${day.isToday ? ', today' : ''}`); row.append(button);
    }); return row;
  }));
  const selected = pickupsForDate(orders, selectedDate, businessDate); document.querySelector('#pickup-count').textContent = `${selected.length} ${selected.length === 1 ? 'pickup' : 'pickups'}`;
  const list = document.querySelector('#selected-pickup-list');
  if (!selected.length) { const empty = document.createElement('p'); empty.className = 'pickup-empty'; empty.textContent = 'No pickups scheduled for this date.'; list.replaceChildren(empty); return; }
  list.replaceChildren(...selected.map(order => {
    const card = document.createElement('article'); card.className = 'pickup-schedule-card'; const time = document.createElement('time'); time.textContent = pickupTime(order); time.dateTime = order.pickupAt || '';
    const info = document.createElement('div'); info.className = 'pickup-schedule-info'; const customer = document.createElement('strong'); customer.textContent = customerDisplayName(order);
    const reference = document.createElement('span'); reference.textContent = order.reference; const balance = document.createElement('span'); balance.textContent = `Balance ${formatPeso(Number.isSafeInteger(order.remainingBalanceCentavos) ? order.remainingBalanceCentavos : 0)}`;
    const status = document.createElement('span'); status.className = `pickup-status-label status-${order.status}`; status.textContent = formatStatus(order.status);
    const view = document.createElement('button'); view.type = 'button'; view.className = 'text-button'; view.dataset.viewPreorder = order.reference; view.textContent = 'View Pre-order';
    info.append(customer, reference, balance, status); card.append(time, info, view); return card;
  }));
}

function render() {
  const data = getSalesData(); currentData = data; const metrics = deriveDashboardMetrics(data, businessDate());
  document.querySelector('#current-date').textContent = formatBusinessDate(); document.querySelector('#current-date').dateTime = businessDate();
  document.querySelector('#sales-overview').replaceChildren(...definitions.map(item => {
    const card = document.createElement('article'); card.className = 'stat-card'; const top = document.createElement('div'); top.className = 'stat-top';
    const heading = document.createElement('h3'); heading.textContent = item.title; const symbol = document.createElement('span'); symbol.className = 'stat-icon'; symbol.innerHTML = icon(item.iconName);
    const value = document.createElement('strong'); value.className = 'stat-number'; value.textContent = item.render(metrics); top.append(heading, symbol); card.append(top, value); return card;
  }));
  renderTransactions(data); renderPickups(data); const notice = document.querySelector('#storage-notice'); notice.hidden = !salesStorageNotice; notice.textContent = salesStorageNotice;
}

document.querySelector('#history-date').value = businessDate();
render();
document.querySelector('#history-period').addEventListener('change', () => { historyPage = 1; renderTransactions(currentData); });
document.querySelector('#history-date').addEventListener('change', () => { historyPage = 1; renderTransactions(currentData); });
document.querySelector('#calendar-prev').addEventListener('click', () => { displayed = new Date(Date.UTC(displayed.getUTCFullYear(), displayed.getUTCMonth() - 1, 1)); selectedDate = `${displayed.getUTCFullYear()}-${String(displayed.getUTCMonth() + 1).padStart(2, '0')}-01`; renderPickups(currentData); });
document.querySelector('#calendar-next').addEventListener('click', () => { displayed = new Date(Date.UTC(displayed.getUTCFullYear(), displayed.getUTCMonth() + 1, 1)); selectedDate = `${displayed.getUTCFullYear()}-${String(displayed.getUTCMonth() + 1).padStart(2, '0')}-01`; renderPickups(currentData); });
document.querySelector('#calendar-today').addEventListener('click', () => { selectedDate = businessDate(); displayed = new Date(`${selectedDate}T12:00:00+08:00`); renderPickups(currentData); });
document.querySelector('#pickup-calendar').addEventListener('click', event => { const day = event.target.closest('[data-date]'); if (!day) return; selectedDate = day.dataset.date; renderPickups(currentData); });
document.querySelector('#selected-pickup-list').addEventListener('click', event => { const button = event.target.closest('[data-view-preorder]'); if (!button) return; const order = currentData.preOrders.find(item => item.reference === button.dataset.viewPreorder); if (order) renderPickupDetails(order); });
document.querySelector('#close-pickup-detail').addEventListener('click', () => document.querySelector('#pickup-detail-dialog').close());
window.addEventListener('storage', event => { if (event.key === 'pan-de-gaianna.sales.v1') { refreshSalesData(); render(); } });
window.addEventListener('focus', () => { refreshSalesData(); render(); });
