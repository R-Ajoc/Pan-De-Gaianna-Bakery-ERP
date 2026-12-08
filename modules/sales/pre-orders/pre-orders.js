import { initializeLayout } from '../components/sales-layout.js';
import { businessDate, formatDateTime, formatPeso } from '../data/sales-model.js';
import { customerDisplayName, customerContactNumber } from '../data/customer-model.js';
import { refreshSalesData, salesStorageNotice } from '../data/sales-store.js';
import { getPosSnapshot } from '../pos/pos-stock.js';
import { parseCashCentavos } from '../pos/payment-model.js';
import { calculatePreOrderPayment, filterPreOrderProducts, filterPreOrders, formatTwelveHourTime, normalizeCustomer, normalizePreOrderItems, parsePickupSchedule, twelveHourTimeTo24, uppercaseInputPreservingSelection } from './pre-order-model.js';
import { confirmPreOrder } from '../data/sales-preorder.js';
import { collectPreOrder, markPreOrderReady } from '../data/sales-fulfillment.js';
import { renderPreOrderAcknowledgment } from '../receipts/pre-order-receipt-renderer.js';
import { getReceiptRecord } from '../receipts/receipt-model.js';
import { renderReceipt } from '../receipts/receipt-renderer.js';
import { buildPickupCalendar } from '../dashboard/pickup-calendar-model.js';
import { paginateItems, renderPagination } from '../components/pagination.js';
import { productIconFor } from '../components/product-icons.js';
import { salesCategoryLabels } from '../data/sales-seed.js';
import { groupProductsByCategory } from '../pos/pos-model.js';

initializeLayout('pre-orders', 'Pre-orders');
const $ = selector => document.querySelector(selector);
const draft = new Map(); let products = []; let activeRecord = null; let requestId = ''; let historyPage = 1;
let selectedPickupDate = '';
const initialBusinessDate = businessDate();
let displayedPickupMonth = new Date(`${initialBusinessDate}T12:00:00+08:00`);
const formPanel = $('#order-form-panel'); const form = $('#pre-order-form'); const rows = $('#order-rows');
function setMessage(node, message) { node.textContent = message; node.hidden = !message; }
function unitLabel(unit) { return String(unit || '').replace(/^\w/, letter => letter.toUpperCase()); }
function visibleProducts() {
  return filterPreOrderProducts(products, { query: $('#product-search').value, category: $('#category-filter').value });
}
function renderCatalog() {
  const catalog = $('#product-catalog'); const matches = visibleProducts();
  if (!matches.length) { const empty = document.createElement('p'); empty.className = 'catalog-empty'; empty.textContent = 'No products match this search and category.'; catalog.replaceChildren(empty); return; }
  const sections = groupProductsByCategory(matches, salesCategoryLabels).map(({ category, products: categoryProducts }) => {
    const section = document.createElement('section'); section.className = 'product-category-section';
    const heading = document.createElement('h3'); heading.className = 'product-category-heading';
    const title = document.createElement('span'); title.textContent = category;
    const count = document.createElement('span'); count.className = 'product-category-count';
    count.textContent = `${categoryProducts.length} ${categoryProducts.length === 1 ? 'product' : 'products'}`;
    heading.append(title, count);
    const grid = document.createElement('div'); grid.className = 'product-category-grid pre-product-grid';
    for (const product of categoryProducts) {
      const card = document.createElement('article'); card.className = 'product-card pre-product-card';
      const top = document.createElement('div'); top.className = 'product-card-top';
      const image = document.createElement('img'); image.className = 'product-card-icon'; image.src = `../assets/${productIconFor(product)}`; image.alt = '';
      const badge = document.createElement('span'); badge.className = `stock-badge stock-${product.stockStatus}`;
      badge.textContent = product.stockStatus === 'out' ? 'Out of Stock' : product.stockStatus === 'low' ? 'Low Stock' : 'In Stock';
      top.append(image, badge);
      const name = document.createElement('h4'); name.className = 'product-card-name'; name.textContent = product.name;
      const meta = document.createElement('p'); meta.className = 'product-meta'; meta.textContent = `${category} · ${product.productId}`;
      const unit = document.createElement('p'); unit.className = 'product-unit'; unit.textContent = unitLabel(product.unit);
      const price = document.createElement('strong'); price.className = 'product-price'; price.textContent = formatPeso(product.priceCentavos);
      const stock = document.createElement('p'); stock.className = 'product-availability';
      stock.textContent = `${product.availableQuantity.toLocaleString('en-PH')} available · local demo stock`;
      const add = document.createElement('button'); add.type = 'button'; add.className = 'button button-secondary';
      add.dataset.add = product.productId; add.textContent = 'Add to Order'; add.disabled = !product.sellable;
      card.append(top, name, meta, unit, price, stock, add); grid.append(card);
    }
    section.append(heading, grid); return section;
  });
  catalog.replaceChildren(...sections);
}
function refreshCatalog() {
  const snapshot = getPosSnapshot(); products = snapshot.products;
  const categories = salesCategoryLabels.filter(category => products.some(product => product.category === category));
  const filter = $('#category-filter'); const prior = filter.value || 'all';
  filter.replaceChildren(new Option('All Products', 'all'), ...categories.map(category => new Option(category, category)));
  filter.value = categories.includes(prior) || prior === 'all' ? prior : 'all';
  renderCatalog();
}
function renderPickupDateCalendar() {
  const year = displayedPickupMonth.getUTCFullYear(); const monthIndex = displayedPickupMonth.getUTCMonth();
  const monthSelect = $('#pickup-month-select'); const yearSelect = $('#pickup-year-select');
  if (!monthSelect.options.length) monthSelect.replaceChildren(...Array.from({ length: 12 }, (_, month) => new Option(new Intl.DateTimeFormat('en-PH', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, month, 1))), String(month))));
  const currentYear = Number(businessDate().slice(0, 4)); const startYear = Math.min(currentYear - 1, year); const endYear = Math.max(currentYear + 5, year);
  yearSelect.replaceChildren(...Array.from({ length: endYear - startYear + 1 }, (_, offset) => new Option(String(startYear + offset), String(startYear + offset))));
  monthSelect.value = String(monthIndex); yearSelect.value = String(year);
  const weeks = buildPickupCalendar(year, monthIndex, [], businessDate(), selectedPickupDate, { disablePast: true });
  const grid = $('#pickup-date-calendar');
  grid.replaceChildren(...weeks.map(week => {
    const row = document.createElement('div'); row.className = 'calendar-week'; row.setAttribute('role', 'row');
    week.forEach(day => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'calendar-day'; button.setAttribute('role', 'gridcell'); button.dataset.date = day.date;
      if (!day.inMonth) button.classList.add('outside-month'); if (day.isToday) button.classList.add('is-today'); if (day.isSelected) button.classList.add('is-selected'); if (day.disabled) button.classList.add('is-past');
      button.disabled = day.disabled; button.setAttribute('aria-selected', String(day.isSelected)); button.setAttribute('aria-label', `${day.date}${day.isToday ? ', today' : ''}${day.disabled ? ', unavailable because it is in the past' : ''}`);
      if (day.isToday) button.setAttribute('aria-current', 'date');
      const number = document.createElement('span'); number.className = 'calendar-day-number'; number.textContent = String(day.day); button.append(number); row.append(button);
    }); return row;
  }));
  renderPickupSummary();
}
function renderPickupSummary() {
  const dateText = $('#pickup-summary-date'); const timeText = $('#pickup-summary-time');
  if (!selectedPickupDate) dateText.textContent = 'Choose a date';
  else dateText.textContent = new Intl.DateTimeFormat('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' }).format(new Date(`${selectedPickupDate}T12:00:00+08:00`));
  const hour = $('#pickup-hour').value; const minute = $('#pickup-minute').value; const period = $('#pickup-period').value;
  if (!hour || !minute || !period) { timeText.textContent = 'Choose an hour, minute, and AM/PM'; timeText.classList.remove('is-invalid'); return; }
  try {
    const time24 = twelveHourTimeTo24(hour, minute, period);
    parsePickupSchedule(selectedPickupDate, time24);
    timeText.textContent = formatTwelveHourTime(hour, minute, period); timeText.classList.remove('is-invalid');
  } catch (error) { timeText.textContent = error.message; timeText.classList.add('is-invalid'); }
}
function initializePickupPicker() {
  const hour = $('#pickup-hour'); const minute = $('#pickup-minute');
  hour.replaceChildren(new Option('Hour', ''), ...Array.from({ length: 12 }, (_, index) => { const value = String(index + 1).padStart(2, '0'); return new Option(value, value); }));
  minute.replaceChildren(new Option('Minute', ''), ...Array.from({ length: 60 }, (_, index) => { const value = String(index).padStart(2, '0'); return new Option(value, value); }));
  renderPickupDateCalendar();
}
function renderDraft() {
  const container = $('#draft-lines');
  const lines = [...draft.entries()].map(([productId, entry]) => ({ product: products.find(p => p.productId === productId), ...entry })).filter(x => x.product);
  container.replaceChildren(...lines.map(({ product, quantity, unitPriceCentavos }) => {
    const row = document.createElement('div'); row.className = 'draft-line'; row.dataset.productId = product.productId;
    const title = document.createElement('strong'); title.textContent = product.name;
    const unit = document.createElement('span'); unit.className = 'draft-unit'; unit.textContent = `${formatPeso(unitPriceCentavos)} ${product.unit}`;
    const controls = document.createElement('div'); controls.className = 'quantity-controls';
    const minus = document.createElement('button'); minus.type = 'button'; minus.dataset.quantityAction = 'decrease'; minus.dataset.productId = product.productId; minus.setAttribute('aria-label', `Decrease ${product.name}`); minus.textContent = '−';
    const input = document.createElement('input'); input.type = 'number'; input.min = '1'; input.step = '1'; input.inputMode = 'numeric'; input.value = String(quantity); input.dataset.quantityInput = product.productId; input.setAttribute('aria-label', `${product.name} quantity`);
    const plus = document.createElement('button'); plus.type = 'button'; plus.dataset.quantityAction = 'increase'; plus.dataset.productId = product.productId; plus.setAttribute('aria-label', `Increase ${product.name}`); plus.textContent = '+';
    controls.append(minus, input, plus);
    const subtotal = document.createElement('strong'); subtotal.className = 'draft-subtotal'; const lineTotal = unitPriceCentavos * quantity; subtotal.textContent = Number.isSafeInteger(lineTotal) ? formatPeso(lineTotal) : 'Amount too large';
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'text-button'; remove.dataset.remove = product.productId; remove.textContent = 'Remove';
    row.append(title, unit, controls, subtotal, remove); return row;
  }));
  $('#empty-order').hidden = lines.length > 0; $('#clear-order').disabled = lines.length === 0;
  let normalized; let validSummary = true;
  try { normalized = normalizePreOrderItems(lines.map(x => ({ productId: x.product.productId, quantity: x.quantity })), products); }
  catch { validSummary = false; normalized = { itemCount: 0, totalCentavos: 0 }; }
  $('#draft-count').textContent = validSummary ? String(normalized.itemCount) : '—'; $('#draft-total').textContent = validSummary ? formatPeso(normalized.totalCentavos) : '—';
  const minimum = normalized.totalCentavos ? Number((BigInt(normalized.totalCentavos) * 50n + 99n) / 100n) : 0;
  $('#draft-minimum').textContent = validSummary ? formatPeso(minimum) : '—';
  const applied = parseCashCentavos($('#deposit-applied').value); const cash = parseCashCentavos($('#deposit-cash').value);
  const paid = applied.valid ? applied.centavos : 0;
  $('#draft-balance').textContent = paid <= normalized.totalCentavos ? formatPeso(normalized.totalCentavos - paid) : '—';
  $('#draft-change').textContent = applied.valid && cash.valid && cash.centavos >= paid ? formatPeso(cash.centavos - paid) : '—';
  return normalized;
}
function addProduct(productId) {
  const product = products.find(p => p.productId === productId && p.sellable);
  if (!product) return setMessage($('#form-error'), 'That product is no longer available in the catalog.');
  const prior = draft.get(productId); const quantity = (prior?.quantity || 0) + 1;
  if (!Number.isSafeInteger(quantity) || !Number.isSafeInteger(product.priceCentavos * quantity)) return setMessage($('#form-error'), 'Quantity or line amount exceeds the supported limit.');
  draft.set(productId, { quantity, unitPriceCentavos: prior?.unitPriceCentavos ?? product.priceCentavos });
  setMessage($('#form-error'), ''); renderDraft();
}
function openForm() { formPanel.hidden = false; $('#first-name').focus(); }
function closeForm() { formPanel.hidden = true; setMessage($('#form-error'), ''); }
function resetDraft() { draft.clear(); form.reset(); selectedPickupDate = ''; $('#pickup-date').value = ''; renderDraft(); renderCatalog(); renderPickupDateCalendar(); }
function readDraft() {
  const customer = normalizeCustomer({ firstName: $('#first-name').value, lastName: $('#last-name').value, middleInitial: $('#middle-initial').value, contactNumber: $('#customer-contact').value, notes: $('#order-notes').value });
  const time24 = twelveHourTimeTo24($('#pickup-hour').value, $('#pickup-minute').value, $('#pickup-period').value);
  const pickup = parsePickupSchedule(selectedPickupDate, time24);
  const changed = [...draft].filter(([id, entry]) => products.find(p => p.productId === id)?.priceCentavos !== entry.unitPriceCentavos);
  if (changed.length) {
    changed.forEach(([id]) => { const p = products.find(item => item.productId === id); const entry = draft.get(id); if (p) entry.unitPriceCentavos = p.priceCentavos; });
    $('#deposit-applied').value = ''; $('#deposit-cash').value = ''; renderDraft();
    throw new Error('Product prices changed. Updated prices are shown and payment fields were cleared. Review the order again.');
  }
  const order = normalizePreOrderItems([...draft].map(([productId, entry]) => ({ productId, quantity: entry.quantity })), products);
  const applied = parseCashCentavos($('#deposit-applied').value); const cash = parseCashCentavos($('#deposit-cash').value);
  if (!applied.valid) throw new Error(applied.error || 'Enter the applied down payment.');
  if (!cash.valid) throw new Error(cash.error || 'Enter the cash tendered.');
  const payment = calculatePreOrderPayment(order.totalCentavos, applied.centavos, cash.centavos);
  return { customer, pickup, order, payment };
}
function renderReview(data) {
  const content = $('#review-content'); const section = document.createElement('div'); section.className = 'pre-review-summary';
  const name = customerDisplayName({ customer: data.customer.customer });
  const customer = document.createElement('p'); customer.textContent = `${name} · ${data.customer.customer.contactNumber}`;
  const pickup = document.createElement('p'); pickup.textContent = `Pickup: ${formatDateTime(data.pickup.pickupAt)} (Asia/Manila)`;
  const list = document.createElement('ul'); data.order.items.forEach(item => { const li = document.createElement('li'); li.textContent = `${item.productName}: ${item.quantity} × ${formatPeso(item.unitPriceCentavos)}${item.unit ? ` ${item.unit}` : ''} = ${formatPeso(item.lineSubtotalCentavos)}`; list.append(li); });
  const sums = document.createElement('p'); sums.textContent = `Total ${formatPeso(data.order.totalCentavos)} · minimum deposit ${formatPeso(data.payment.minimumDownPaymentCentavos)} · applied ${formatPeso(data.payment.amountPaidCentavos)} · cash ${formatPeso(data.payment.cashTenderedCentavos)} · change ${formatPeso(data.payment.changeCentavos)} · balance ${formatPeso(data.payment.remainingBalanceCentavos)}`;
  const note = document.createElement('p'); note.textContent = 'Pre-order status will be Confirmed. No stock is reserved or deducted; future production and fulfillment are subject to coordination.';
  section.append(customer, pickup, list, sums, note); content.replaceChildren(section);
}
function renderHistory() {
  const data = refreshSalesData(); setMessage($('#storage-notice'), salesStorageNotice);
  const orders = data.preOrders.filter(o => o.id);
  $('#pending-count').textContent = String(orders.filter(o => o.status === 'confirmed').length);
  $('#ready-count').textContent = String(orders.filter(o => o.status === 'ready').length);
  const today = businessDate(); $('#today-count').textContent = String(orders.filter(o => o.pickupDate === today && o.status !== 'collected').length);
  $('#outstanding-total').textContent = formatPeso(orders.filter(o => o.status !== 'collected').reduce((sum, o) => sum + (o.remainingBalanceCentavos || 0), 0));
  const filtered = filterPreOrders(orders, { query: $('#order-search').value, status: $('#status-filter').value, pickupDate: $('#pickup-filter').value });
  $('#order-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'pre-order' : 'pre-orders'}`;
  const pagination = $('#order-pagination');
  if (salesStorageNotice || !filtered.length) {
    renderPagination(pagination, paginateItems([], 1), () => {});
    const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 10; td.textContent = salesStorageNotice ? 'Pre-order history is unavailable until Sales data access is restored.' : orders.length ? 'No pre-orders match those filters.' : 'No pre-orders recorded yet. Create one to begin.'; tr.append(td); rows.replaceChildren(tr); return;
  }
  const pageInfo = paginateItems(filtered, historyPage);
  historyPage = pageInfo.page;
  renderPagination(pagination, pageInfo, page => { historyPage = page; renderHistory(); });
  rows.replaceChildren(...pageInfo.items.map(order => {
    const tr = document.createElement('tr');
    [order.reference, customerDisplayName(order), customerContactNumber(order), formatDateTime(order.createdAt), formatDateTime(order.pickupAt), formatPeso(order.totalCentavos), formatPeso(order.amountPaidCentavos), formatPeso(order.remainingBalanceCentavos), order.status].forEach(value => { const td = document.createElement('td'); td.textContent = String(value ?? '—'); tr.append(td); });
    const actions = document.createElement('td'); const view = document.createElement('button'); view.type = 'button'; view.dataset.view = order.reference; view.className = 'text-button'; view.textContent = 'View Details'; actions.append(view); tr.append(actions); return tr;
  }));
}
function showRecord(order) {
  const data = refreshSalesData(); const latest = data.preOrders.find(item => item.reference === order.reference) || order;
  const payment = data.payments.find(p => p.reference === latest.depositPaymentReference);
  activeRecord = { preOrder: latest, payment };
  setMessage($('#detail-error'), '');
  const content = $('#detail-content');
  if (payment) renderPreOrderAcknowledgment(content, activeRecord);
  else {
    const card = document.createElement('article'); card.className = 'receipt-print-surface';
    const heading = document.createElement('h3'); heading.textContent = customerDisplayName(latest);
    const reference = document.createElement('p'); reference.textContent = latest.reference;
    const contact = document.createElement('p'); contact.textContent = customerContactNumber(latest);
    const pickup = document.createElement('p'); pickup.textContent = `Pickup: ${formatDateTime(latest.pickupAt)}`;
    const status = document.createElement('p'); status.textContent = `Status: ${latest.status}`;
    const total = document.createElement('p'); total.textContent = `Total: ${formatPeso(latest.totalCentavos)}`;
    const balance = document.createElement('p'); balance.textContent = `Remaining balance: ${formatPeso(latest.remainingBalanceCentavos || 0)}`;
    card.append(heading, reference, contact, pickup, status, total, balance); content.replaceChildren(card);
  }
  $('#detail-ready').hidden = latest.status !== 'confirmed';
  $('#detail-collect').hidden = latest.status !== 'ready';
  $('#detail-final-receipt').hidden = latest.status !== 'collected';
  $('#detail-print').disabled = !payment;
  $('#detail-print').textContent = 'Print Acknowledgment';
  if (!$('#detail-dialog').open) $('#detail-dialog').showModal();
}
function showFinalReceipt() {
  const record = getReceiptRecord(refreshSalesData(), activeRecord?.preOrder?.saleReference);
  if (!record) return setMessage($('#detail-error'), 'The saved final receipt is unavailable. Refresh Sales data and try again.');
  try {
    renderReceipt($('#detail-content'), record);
    $('#detail-print').textContent = 'Print Final Receipt';
    $('#detail-print').disabled = false;
    setMessage($('#detail-error'), '');
  } catch (error) { setMessage($('#detail-error'), error.message); }
}

$('#create-order').addEventListener('click', openForm); $('#close-form').addEventListener('click', closeForm); $('#cancel-form').addEventListener('click', closeForm);
$('#product-search').addEventListener('input', renderCatalog); $('#category-filter').addEventListener('change', renderCatalog);
$('#product-catalog').addEventListener('click', event => { const id = event.target.closest('[data-add]')?.dataset.add; if (id) addProduct(id); });
$('#draft-lines').addEventListener('click', event => {
  const remove = event.target.closest('[data-remove]')?.dataset.remove; if (remove) { draft.delete(remove); renderDraft(); return; }
  const button = event.target.closest('[data-quantity-action]'); if (!button) return;
  const id = button.dataset.productId; const line = draft.get(id); if (!line) return;
  const next = line.quantity + (button.dataset.quantityAction === 'increase' ? 1 : -1);
  if (next < 1) draft.delete(id); else if (Number.isSafeInteger(next) && Number.isSafeInteger(line.unitPriceCentavos * next)) line.quantity = next;
  renderDraft();
});
$('#draft-lines').addEventListener('change', event => {
  const input = event.target.closest('[data-quantity-input]'); if (!input) return;
  const id = input.dataset.quantityInput; const line = draft.get(id); const quantity = Number(input.value);
  if (!Number.isSafeInteger(quantity) || quantity <= 0) { input.setCustomValidity('Enter a positive whole-number quantity.'); input.reportValidity(); input.setCustomValidity(''); renderDraft(); return; }
  if (!Number.isSafeInteger(products.find(p => p.productId === id).priceCentavos * quantity)) { input.setCustomValidity('This quantity exceeds the supported amount.'); input.reportValidity(); input.setCustomValidity(''); renderDraft(); return; }
  line.quantity = quantity; renderDraft();
});
$('#clear-order').addEventListener('click', () => { if (draft.size && window.confirm('Clear all products from this pre-order? Customer and pickup details will be kept.')) { draft.clear(); renderDraft(); } });
for (const selector of ['#first-name', '#last-name', '#middle-initial', '#order-notes']) {
  const input = $(selector);
  const normalize = event => { if (!event.isComposing) uppercaseInputPreservingSelection(input); };
  input.addEventListener('input', normalize); input.addEventListener('compositionend', normalize);
}
$('#customer-contact').addEventListener('input', event => {
  const input = event.currentTarget;
  if (input.value.length > 11) input.value = input.value.slice(0, 11);
});
$('#pickup-date-calendar').addEventListener('click', event => {
  const day = event.target.closest('[data-date]'); if (!day || day.disabled) return;
  selectedPickupDate = day.dataset.date; $('#pickup-date').value = selectedPickupDate; renderPickupDateCalendar();
});
$('#pickup-month-prev').addEventListener('click', () => { displayedPickupMonth = new Date(Date.UTC(displayedPickupMonth.getUTCFullYear(), displayedPickupMonth.getUTCMonth() - 1, 1)); renderPickupDateCalendar(); });
$('#pickup-month-next').addEventListener('click', () => { displayedPickupMonth = new Date(Date.UTC(displayedPickupMonth.getUTCFullYear(), displayedPickupMonth.getUTCMonth() + 1, 1)); renderPickupDateCalendar(); });
$('#pickup-month-select').addEventListener('change', () => { displayedPickupMonth = new Date(Date.UTC(displayedPickupMonth.getUTCFullYear(), Number($('#pickup-month-select').value), 1)); renderPickupDateCalendar(); });
$('#pickup-year-select').addEventListener('change', () => { displayedPickupMonth = new Date(Date.UTC(Number($('#pickup-year-select').value), displayedPickupMonth.getUTCMonth(), 1)); renderPickupDateCalendar(); });
$('#pickup-today').addEventListener('click', () => { displayedPickupMonth = new Date(`${businessDate()}T12:00:00+08:00`); renderPickupDateCalendar(); });
['#pickup-hour', '#pickup-minute', '#pickup-period'].forEach(selector => $(selector).addEventListener('change', renderPickupSummary));
$('#deposit-applied').addEventListener('input', renderDraft); $('#deposit-cash').addEventListener('input', renderDraft);
form.addEventListener('submit', event => { event.preventDefault(); try { refreshCatalog(); const current = readDraft(); renderReview(current); setMessage($('#review-error'), ''); $('#review-dialog').showModal(); $('#review-confirm').focus(); } catch (error) { setMessage($('#form-error'), error.message); } });
$('#review-close').addEventListener('click', () => $('#review-dialog').close()); $('#review-cancel').addEventListener('click', () => $('#review-dialog').close());
$('#review-confirm').addEventListener('click', () => {
  const button = $('#review-confirm'); button.disabled = true; setMessage($('#review-error'), '');
  try {
    refreshCatalog(); const current = readDraft();
    if (!requestId) requestId = `POR-${crypto.randomUUID().replaceAll('-', '').toUpperCase()}`;
    const saved = confirmPreOrder({ customer: { ...current.customer.customer }, notes: current.customer.notes, pickupDate: current.pickup.pickupDate, pickupTime: current.pickup.pickupTime, items: [...draft].map(([productId, entry]) => ({ productId, quantity: entry.quantity, unitPriceCentavos: entry.unitPriceCentavos })), amountPaidCentavos: current.payment.amountPaidCentavos, cashTenderedCentavos: current.payment.cashTenderedCentavos, requestId });
    activeRecord = saved; $('#review-dialog').close(); $('#success-reference').textContent = `${saved.preOrder.reference} · ${saved.duplicate ? 'Previously saved confirmation' : 'Saved successfully'}`;
    renderPreOrderAcknowledgment($('#success-content'), saved); $('#success-dialog').showModal(); resetDraft(); requestId = ''; historyPage = 1; renderHistory();
  } catch (error) {
    if (error.code === 'PRICE_CHANGED') { refreshCatalog(); [...draft].forEach(([id, entry]) => { const p = products.find(item => item.productId === id); if (p) entry.unitPriceCentavos = p.priceCentavos; }); $('#deposit-applied').value = ''; $('#deposit-cash').value = ''; renderDraft(); setMessage($('#review-error'), 'Prices changed. Updated prices are shown and payment fields cleared; review the order and retry.'); }
    else setMessage($('#review-error'), error.message || 'The pre-order was not saved. Your draft remains available for retry.');
  } finally { button.disabled = false; }
});
rows.addEventListener('click', event => { const ref = event.target.closest('[data-view]')?.dataset.view; if (!ref) return; const order = refreshSalesData().preOrders.find(item => item.reference === ref); if (order) showRecord(order); });
['#order-search', '#status-filter', '#pickup-filter'].forEach(selector => $(selector).addEventListener('input', () => { historyPage = 1; renderHistory(); }));
$('#detail-close').addEventListener('click', () => $('#detail-dialog').close()); $('#detail-print').addEventListener('click', () => window.print());
$('#detail-ready').addEventListener('click', () => {
  try { showRecord(markPreOrderReady(activeRecord.preOrder.reference)); renderHistory(); }
  catch (error) { setMessage($('#detail-error'), error.message); }
});
$('#detail-collect').addEventListener('click', () => {
  const order = activeRecord?.preOrder;
  if (!order) return;
  $('#collection-reference').textContent = order.reference;
  $('#collection-balance').textContent = formatPeso(order.remainingBalanceCentavos);
  $('#collection-change').textContent = '—';
  $('#collection-cash').value = '';
  $('#collection-cash-field').hidden = order.remainingBalanceCentavos === 0;
  $('#prepaid-pickup-note').hidden = order.remainingBalanceCentavos !== 0;
  $('#collection-confirm').disabled = false;
  setMessage($('#collection-error'), '');
  $('#collection-dialog').showModal();
});
$('#detail-final-receipt').addEventListener('click', showFinalReceipt);
$('#collection-cash').addEventListener('input', () => {
  const cash = parseCashCentavos($('#collection-cash').value);
  const balance = activeRecord?.preOrder?.remainingBalanceCentavos ?? 0;
  $('#collection-change').textContent = cash.valid && cash.centavos >= balance ? formatPeso(cash.centavos - balance) : '—';
});
$('#collection-close').addEventListener('click', () => $('#collection-dialog').close());
$('#collection-cancel').addEventListener('click', () => $('#collection-dialog').close());
$('#collection-confirm').addEventListener('click', () => {
  const order = activeRecord?.preOrder;
  if (!order) return;
  const cash = order.remainingBalanceCentavos === 0 ? { valid: true, centavos: 0 } : parseCashCentavos($('#collection-cash').value);
  if (!cash.valid) return setMessage($('#collection-error'), cash.error || 'Enter a valid cash amount.');
  const button = $('#collection-confirm'); button.disabled = true;
  try {
    const result = collectPreOrder({ reference: order.reference, cashTenderedCentavos: cash.centavos });
    $('#collection-dialog').close();
    showRecord(result.preOrder);
    renderHistory();
  } catch (error) { setMessage($('#collection-error'), error.message || 'The order was not collected.'); }
  finally { button.disabled = false; }
});
$('#success-close').addEventListener('click', () => $('#success-dialog').close()); $('#success-print').addEventListener('click', () => window.print());
$('#success-view').addEventListener('click', () => { $('#success-dialog').close(); if (activeRecord?.preOrder) showRecord(activeRecord.preOrder); });
$('#new-order').addEventListener('click', () => { $('#success-dialog').close(); openForm(); });
for (const id of ['review-dialog', 'detail-dialog', 'collection-dialog', 'success-dialog']) { $(`#${id}`).addEventListener('close', () => { const paper = $(`#${id} .receipt-print-surface`); if (paper) paper.classList.add('print-target'); }); }
window.addEventListener('storage', event => { if (event.key === 'pan-de-gaianna.sales.v1') renderHistory(); });
initializePickupPicker();
try { refreshCatalog(); } catch (error) { setMessage($('#storage-notice'), error.message); }
renderDraft(); renderHistory();
