import { initializeLayout } from '../components/sales-layout.js';
import { icon } from '../components/icons.js';
import { formatPeso } from '../data/sales-model.js';
import { completeWalkInSale, createCheckoutId, CheckoutError } from '../data/sales-checkout.js';
import { calculateCart, filterProducts, getStockAlerts, groupProductsByCategory, quantityError, validateCartForPayment } from './pos-model.js';
import { calculateCashPayment, parseCashCentavos } from './payment-model.js';
import { getPosSnapshot } from './pos-stock.js';
import { renderReceipt } from '../receipts/receipt-renderer.js';
import { productIconFor } from '../components/product-icons.js';
import { salesCategoryLabels } from '../data/sales-seed.js';
import {
  createSalesReplenishmentRequest,
  getSalesReplenishmentState,
  markSalesNotificationsRead,
  salesReplenishmentStorageKey,
} from '../../../integration/services/sales-replenishment.js';

initializeLayout('pos', 'Point of Sale');

const cart = [];
let snapshot = null;
let snapshotError = '';
let checkoutId = null;
let checkoutBusy = false;
let paymentBlocked = false;
let paymentCompleted = false;
let lastFocusedElement = null;
const elements = {
  search: document.querySelector('#product-search'), category: document.querySelector('#category-filter'),
  productGrid: document.querySelector('#product-grid'), catalogError: document.querySelector('#catalog-error'),
  feedback: document.querySelector('#pos-feedback'), cartError: document.querySelector('#cart-error'),
  cartLines: document.querySelector('#cart-lines'), cartEmpty: document.querySelector('#cart-empty'),
  cartCount: document.querySelector('#cart-count'), totalQuantity: document.querySelector('#total-quantity'),
  subtotal: document.querySelector('#order-subtotal'), total: document.querySelector('#order-total'),
  clear: document.querySelector('#clear-cart'), proceed: document.querySelector('#proceed-payment'),
  dialog: document.querySelector('#order-review'), paymentPanel: document.querySelector('#payment-panel'),
  paymentSuccess: document.querySelector('#payment-success'), paymentError: document.querySelector('#payment-error'),
  reviewLines: document.querySelector('#review-lines'), cash: document.querySelector('#cash-received'),
  cashFeedback: document.querySelector('#cash-feedback'), change: document.querySelector('#customer-change'),
  confirm: document.querySelector('#confirm-payment'),
};

document.querySelector('#cart-empty-icon').innerHTML = icon('bread');

function setMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function getSnapshot() {
  try {
    snapshot = getPosSnapshot();
    snapshotError = '';
  } catch (error) {
    snapshot = null;
    snapshotError = error instanceof Error ? error.message : 'Product availability could not be loaded.';
  }
  return snapshot;
}

function unitLabel(unit) { return String(unit || '').replace(/^\w/, letter => letter.toUpperCase()); }

function renderCategoryOptions(products) {
  const selected = elements.category.value || 'all';
  const categories = salesCategoryLabels.filter(category => products.some(product => product.category === category));
  const options = [new Option('All Products', 'all'), ...categories.map(category => new Option(category, category))];
  elements.category.replaceChildren(...options);
  elements.category.value = categories.includes(selected) ? selected : 'all';
}

function stockLabel(product) {
  if (!product.sellable) return 'Not Sellable';
  if (product.stockStatus === 'out') return 'Out of Stock';
  if (product.stockStatus === 'low') return 'Low Stock';
  return 'In Stock';
}

function renderProducts() {
  updateSalesNotificationButton();
  if (!snapshot) {
    updateStockAlertButton();
    elements.catalogError.textContent = snapshotError || 'Product availability could not be verified.';
    elements.catalogError.hidden = false;
    elements.productGrid.replaceChildren();
    const empty = document.createElement('p'); empty.className = 'catalog-empty';
    empty.textContent = 'The catalog is unavailable. Reload after Sales data access has been restored.';
    elements.productGrid.append(empty);
    return;
  }
  updateStockAlertButton();
  elements.catalogError.hidden = true;
  renderCategoryOptions(snapshot.products);
  const products = filterProducts(snapshot.products, elements.search.value.trim(), elements.category.value);
  if (!products.length) {
    const empty = document.createElement('p'); empty.className = 'catalog-empty';
    empty.textContent = elements.search.value.trim() || elements.category.value !== 'all'
      ? 'No products match your search and category.' : 'No products are available in the catalog.';
    elements.productGrid.replaceChildren(empty);
    return;
  }
  const sections = groupProductsByCategory(products, salesCategoryLabels).map(({ category, products: categoryProducts }) => {
    const section = document.createElement('section'); section.className = 'product-category-section';
    const heading = document.createElement('h3'); heading.className = 'product-category-heading';
    const title = document.createElement('span'); title.textContent = category;
    const count = document.createElement('span'); count.className = 'product-category-count';
    count.textContent = `${categoryProducts.length} ${categoryProducts.length === 1 ? 'product' : 'products'}`;
    heading.append(title, count);
    const grid = document.createElement('div'); grid.className = 'product-category-grid';
    for (const product of categoryProducts) {
      const card = document.createElement('article'); card.className = 'product-card';
      const top = document.createElement('div'); top.className = 'product-card-top';
      const productIcon = document.createElement('img'); productIcon.className = 'product-card-icon';
      productIcon.src = `../assets/${productIconFor(product)}`; productIcon.alt = '';
      const badge = document.createElement('span'); badge.className = `stock-badge stock-${product.sellable ? product.stockStatus : 'out'}`;
      badge.textContent = stockLabel(product); top.append(productIcon, badge);
      const name = document.createElement('h4'); name.className = 'product-card-name'; name.textContent = product.name;
      const meta = document.createElement('p'); meta.className = 'product-meta'; meta.textContent = `${category} · ${product.productId}`;
      const unit = document.createElement('p'); unit.className = 'product-unit'; unit.textContent = unitLabel(product.unit);
      const price = document.createElement('strong'); price.className = 'product-price'; price.textContent = formatPeso(product.priceCentavos);
      const availability = document.createElement('p'); availability.className = 'product-availability';
      availability.textContent = `${product.availableQuantity.toLocaleString('en-PH')} available · local demo stock`;
      const add = document.createElement('button'); add.type = 'button'; add.className = 'button button-secondary add-button';
      add.dataset.action = 'add'; add.dataset.productId = product.productId;
      add.disabled = product.availableQuantity === 0 || !product.sellable;
      add.textContent = !product.sellable ? 'Not Sellable' : add.disabled ? 'Unavailable' : 'Add to Cart';
      card.append(top, name, meta, unit, price, availability, add); grid.append(card);
    }
    section.append(heading, grid); return section;
  });
  elements.productGrid.replaceChildren(...sections);
}

function updateStockAlertButton() {
  const count = snapshot ? getStockAlerts(snapshot.products).length : '—';
  document.querySelector('#stock-alert-count').textContent = String(count);
  document.querySelector('#stock-alert-button').disabled = !snapshot;
}

function updateSalesNotificationButton() {
  const button = document.querySelector('#sales-notifications-button');
  const error = document.querySelector('#sales-notifications-error');
  try {
    const state = getSalesReplenishmentState();
    const unread = state.events.filter(event => event.readAt === null).length;
    document.querySelector('#sales-notifications-count').textContent = String(unread);
    button.disabled = false;
    setMessage(error, '');
  } catch (failure) {
    document.querySelector('#sales-notifications-count').textContent = '!';
    button.disabled = true;
    setMessage(error, failure instanceof Error ? failure.message : 'Sales notifications could not be loaded.');
  }
}

function renderStockAlerts(products) {
  const alerts = getStockAlerts(products);
  const list = document.querySelector('#stock-alert-list');
  const error = document.querySelector('#stock-alert-error');
  let state;
  try {
    state = getSalesReplenishmentState();
    setMessage(error, '');
  } catch (failure) {
    setMessage(error, failure instanceof Error ? failure.message : 'Replenishment requests could not be loaded.');
    list.replaceChildren();
    return;
  }
  if (!alerts.length) {
    const empty = document.createElement('p');
    empty.className = 'stock-alert-empty';
    empty.textContent = 'No low-stock or out-of-stock products right now.';
    list.replaceChildren(empty);
    return;
  }
  const rows = alerts.map(product => {
    const row = document.createElement('article');
    row.className = `stock-alert-row stock-alert-${product.stockStatus}`;
    const details = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = product.name;
    const identifier = document.createElement('span');
    identifier.textContent = `${product.category} · ${product.productId}`;
    details.append(name, identifier);
    const status = document.createElement('span');
    status.className = 'stock-alert-status';
    status.textContent = product.stockStatus === 'out'
      ? 'Out of stock · 0 available'
      : `Low stock · ${product.availableQuantity.toLocaleString('en-PH')} available`;
    const activeRequest = state.requests.find(request => request.productId === product.productId
      && ['pending-manager', 'approved-for-operations'].includes(request.status));
    const requestButton = document.createElement('button');
    requestButton.type = 'button';
    requestButton.className = 'button button-secondary stock-request-trigger';
    if (activeRequest) {
      requestButton.disabled = true;
      requestButton.textContent = activeRequest.status === 'pending-manager'
        ? 'Awaiting manager review' : 'Approved · awaiting Operations';
    } else {
      requestButton.dataset.requestProduct = product.productId;
      requestButton.textContent = 'Request manager approval';
    }
    row.append(details, status, requestButton);
    return row;
  });
  list.replaceChildren(...rows);
}

function renderSalesNotifications(state) {
  const list = document.querySelector('#sales-notifications-list');
  if (!state.events.length) {
    const empty = document.createElement('p');
    empty.className = 'stock-alert-empty';
    empty.textContent = 'No manager responses or Operations product releases yet.';
    list.replaceChildren(empty);
    return;
  }
  const requestById = new Map(state.requests.map(request => [request.id, request]));
  const entries = [...state.events].reverse().map(event => {
    const request = requestById.get(event.requestId);
    const item = document.createElement('article');
    item.className = `sales-notification sales-notification-${event.type}`;
    const heading = document.createElement('strong');
    heading.textContent = event.title;
    const message = document.createElement('p');
    message.textContent = event.message;
    const meta = document.createElement('span');
    meta.textContent = `${request?.reference || 'Request'} · ${request?.productName || 'Product'} · ${new Date(event.createdAt).toLocaleString('en-PH')}`;
    item.append(heading, message, meta);
    return item;
  });
  list.replaceChildren(...entries);
}

function cartValidation() {
  if (!snapshot) return { errors: [snapshotError || 'Stock availability could not be verified.'], priceChanges: [] };
  return validateCartForPayment(cart, snapshot.products, snapshot.availabilityById);
}

function renderCart() {
  const hasItems = cart.length > 0;
  const totalQuantity = cart.reduce((count, line) => count + line.quantity, 0);
  elements.cartEmpty.hidden = hasItems;
  elements.cartLines.hidden = !hasItems;
  elements.clear.disabled = !hasItems;
  elements.cartCount.textContent = `${totalQuantity} ${totalQuantity === 1 ? 'item' : 'items'}`;
  elements.cartError.hidden = true;
  try {
    const summary = calculateCart(cart);
    elements.totalQuantity.textContent = summary.totalQuantity.toLocaleString('en-PH');
    elements.subtotal.textContent = formatPeso(summary.subtotalCentavos);
    elements.total.textContent = formatPeso(summary.totalCentavos);
    const rows = summary.lines.map(line => {
      const row = document.createElement('article'); row.className = 'cart-line';
      const productHeading = document.createElement('div'); productHeading.className = 'cart-line-heading';
      const name = document.createElement('strong'); name.textContent = line.name;
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-button';
      remove.dataset.action = 'remove'; remove.dataset.productId = line.productId; remove.setAttribute('aria-label', `Remove ${line.name}`); remove.textContent = 'Remove';
      productHeading.append(name, remove);
      const currentProduct = snapshot?.products.find(product => product.productId === line.productId);
      const currentPrice = currentProduct?.priceCentavos;
      const unitPrice = document.createElement('span'); unitPrice.className = 'cart-unit-price';
      unitPrice.textContent = `Unit price ${formatPeso(line.unitPriceCentavos)}${line.unit ? ` ${line.unit}` : ''}`;
      if (Number.isSafeInteger(currentPrice) && currentPrice !== line.unitPriceCentavos) {
        const changed = document.createElement('span'); changed.className = 'price-change-note';
        changed.textContent = `Current price ${formatPeso(currentPrice)} · review required`;
        unitPrice.append(document.createElement('br'), changed);
      }
      const controls = document.createElement('div'); controls.className = 'cart-line-controls';
      const decrement = document.createElement('button'); decrement.type = 'button'; decrement.className = 'quantity-button';
      decrement.dataset.action = 'decrease'; decrement.dataset.productId = line.productId; decrement.setAttribute('aria-label', `Decrease ${line.name} quantity`); decrement.textContent = '−';
      const input = document.createElement('input'); input.type = 'number'; input.min = '1'; input.step = '1'; input.inputMode = 'numeric';
      input.className = 'quantity-input'; input.value = String(line.quantity); input.dataset.productId = line.productId;
      input.setAttribute('aria-label', `${line.name} quantity`);
      const available = snapshot?.availabilityById.get(line.productId);
      if (Number.isSafeInteger(available)) input.max = String(available);
      const increase = document.createElement('button'); increase.type = 'button'; increase.className = 'quantity-button';
      increase.dataset.action = 'increase'; increase.dataset.productId = line.productId; increase.setAttribute('aria-label', `Increase ${line.name} quantity`); increase.textContent = '+';
      increase.disabled = !Number.isSafeInteger(available) || line.quantity >= available;
      const lineSubtotal = document.createElement('strong'); lineSubtotal.className = 'line-subtotal'; lineSubtotal.textContent = formatPeso(line.lineSubtotalCentavos);
      controls.append(decrement, input, increase, lineSubtotal);
      const lineStockError = Number.isSafeInteger(available) ? quantityError(line.quantity, available) : snapshotError || 'Availability unverified.';
      if (lineStockError) {
        const warning = document.createElement('p'); warning.className = 'line-stock-warning'; warning.textContent = lineStockError;
        row.append(productHeading, unitPrice, controls, warning);
      } else row.append(productHeading, unitPrice, controls);
      return row;
    });
    elements.cartLines.replaceChildren(...rows);
  } catch (error) {
    elements.totalQuantity.textContent = '—'; elements.subtotal.textContent = '—'; elements.total.textContent = '—';
    setMessage(elements.cartError, error.message); elements.cartLines.replaceChildren();
  }
  const validation = cartValidation();
  elements.proceed.disabled = !hasItems || validation.errors.length > 0;
}

function render() { renderProducts(); renderCart(); }
function refreshAndRender() { getSnapshot(); render(); }
function showFeedback(message) { setMessage(document.querySelector('#pos-feedback'), message); }

function handleAdd(productId) {
  const fresh = getSnapshot(); render();
  if (!fresh) { showFeedback(snapshotError); return; }
  const product = fresh.products.find(item => item.productId === productId);
  if (!product || !product.sellable) { showFeedback('This product is no longer available for sale.'); return; }
  const existing = cart.find(item => item.productId === productId);
  const requestedQuantity = (existing?.quantity || 0) + 1;
  const error = quantityError(requestedQuantity, fresh.availabilityById.get(productId));
  if (error) { showFeedback(`${product.name}: ${error}`); return; }
  if (existing) existing.quantity = requestedQuantity;
  else cart.push({ productId: product.productId, name: product.name, category: product.category, unit: product.unit, quantity: 1, unitPriceCentavos: product.priceCentavos });
  setMessage(elements.cartError, ''); showFeedback(`${product.name} added to the order.`); render();
}

function updateQuantity(productId, requestedQuantity) {
  const fresh = getSnapshot(); render();
  const line = cart.find(item => item.productId === productId);
  if (!line) return;
  if (!fresh) { showFeedback(snapshotError); return; }
  const error = quantityError(requestedQuantity, fresh.availabilityById.get(productId));
  if (error) { showFeedback(`${line.name}: ${error}`); return; }
  line.quantity = requestedQuantity;
  setMessage(elements.cartError, ''); showFeedback(`${line.name} quantity updated.`); render();
}

function removeLine(productId) {
  const index = cart.findIndex(item => item.productId === productId);
  if (index < 0) return;
  const [removed] = cart.splice(index, 1);
  showFeedback(`${removed.name} removed from the order.`); render();
}

function handleCartClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, productId } = button.dataset;
  if (action === 'add') return handleAdd(productId);
  if (action === 'remove') return removeLine(productId);
  const line = cart.find(item => item.productId === productId);
  if (action === 'increase' && line) updateQuantity(productId, line.quantity + 1);
  if (action === 'decrease' && line?.quantity === 1) {
    removeLine(productId); showFeedback(`${line.name} removed because its quantity was decreased from one.`);
  } else if (action === 'decrease' && line) updateQuantity(productId, line.quantity - 1);
}

function renderPaymentSummary() {
  const summary = calculateCart(cart);
  const rows = summary.lines.map(line => {
    const row = document.createElement('div'); row.className = 'review-line';
    const details = document.createElement('div');
    const name = document.createElement('strong'); name.textContent = line.name;
    const unit = document.createElement('span'); unit.textContent = `${line.quantity} × ${formatPeso(line.unitPriceCentavos)}${line.unit ? ` ${line.unit}` : ''}`;
    details.append(name, unit);
    const subtotal = document.createElement('strong'); subtotal.textContent = formatPeso(line.lineSubtotalCentavos);
    row.append(details, subtotal); return row;
  });
  elements.reviewLines.replaceChildren(...rows);
  document.querySelector('#review-quantity').textContent = summary.totalQuantity.toLocaleString('en-PH');
  document.querySelector('#review-total').textContent = formatPeso(summary.totalCentavos);
  return summary.totalCentavos;
}

function updatePaymentState() {
  let totalCentavos = 0;
  try { totalCentavos = renderPaymentSummary(); }
  catch { setMessage(elements.cashFeedback, 'The order total could not be verified.'); elements.change.textContent = '—'; elements.confirm.disabled = true; return; }
  const parsed = parseCashCentavos(elements.cash.value);
  if (!parsed.valid) {
    setMessage(elements.cashFeedback, parsed.error); elements.change.textContent = '—';
    elements.cashFeedback.classList.add('is-error');
    elements.confirm.disabled = true;
    return;
  }
  const payment = calculateCashPayment(parsed.centavos, totalCentavos);
  if (!payment.sufficient) {
    setMessage(elements.cashFeedback, `${payment.error} Remaining: ${formatPeso(payment.amountDueCentavos)}.`);
    elements.change.textContent = '—';
    elements.cashFeedback.classList.add('is-error');
    elements.confirm.disabled = true;
    return;
  }
  setMessage(elements.cashFeedback, 'Cash amount is sufficient.');
  elements.cashFeedback.classList.remove('is-error');
  elements.change.textContent = formatPeso(payment.changeCentavos);
  elements.confirm.disabled = checkoutBusy || paymentBlocked;
}

function openPayment() {
  const fresh = getSnapshot(); render();
  if (!fresh) { showFeedback(snapshotError); return; }
  const validation = validateCartForPayment(cart, fresh.products, fresh.availabilityById);
  if (validation.errors.length) { setMessage(elements.cartError, validation.errors.join(' ')); showFeedback('Resolve the unavailable items before payment.'); render(); return; }
  if (validation.priceChanges.length) {
    for (const change of validation.priceChanges) {
      const item = cart.find(line => line.productId === change.productId);
      if (item) item.unitPriceCentavos = change.currentPriceCentavos;
    }
    render(); showFeedback('Prices changed. Review the updated cart total before opening payment.'); return;
  }
  try { checkoutId = createCheckoutId(); }
  catch (error) { showFeedback(error.message); return; }
  paymentBlocked = false; paymentCompleted = false;
  setMessage(elements.paymentError, ''); elements.paymentPanel.hidden = false; elements.paymentSuccess.hidden = true;
  elements.cash.value = ''; elements.confirm.textContent = 'Confirm Payment';
  renderPaymentSummary(); updatePaymentState();
  lastFocusedElement = document.activeElement;
  elements.dialog.showModal(); elements.cash.focus();
}

function handleCheckoutFailure(error) {
  const code = error instanceof CheckoutError ? error.code : 'CHECKOUT_FAILED';
  if (code === 'PRICE_CHANGED') {
    const fresh = getSnapshot(); render();
    if (fresh) {
      for (const change of error.details.priceChanges || []) {
        const item = cart.find(line => line.productId === change.productId);
        if (item) item.unitPriceCentavos = change.currentPriceCentavos;
      }
      elements.cash.value = '';
      setMessage(elements.paymentError, 'A current price changed. Review the updated total, re-enter cash, and confirm again.');
      paymentBlocked = false; updatePaymentState();
      return;
    }
  }
  if (code === 'STOCK_INVALID') {
    getSnapshot(); render(); paymentBlocked = true;
    setMessage(elements.paymentError, `${error.message} Return to the cart to correct the quantities.`);
    updatePaymentState(); return;
  }
  if (code === 'STORAGE_UNAVAILABLE') {
    paymentBlocked = true;
    setMessage(elements.paymentError, `${error.message} No sale was saved. Return to the cart and retry when Sales storage is available.`);
    updatePaymentState(); return;
  }
  paymentBlocked = false;
  setMessage(elements.paymentError, `${error.message || 'Payment was not completed.'} The order remains available; you can retry or return to the cart.`);
  updatePaymentState();
}

function showCompletedSale(result) {
  paymentCompleted = true; checkoutId = null;
  cart.splice(0, cart.length);
  document.querySelector('#payment-panel').hidden = true;
  elements.paymentSuccess.hidden = false;
  document.querySelector('#payment-success-reference').textContent = `Receipt ${result.transaction.receiptReference} · Transaction ${result.transaction.reference}`;
  document.querySelector('#success-amount-paid').textContent = formatPeso(result.payment.amountAppliedCentavos);
  document.querySelector('#success-change').textContent = formatPeso(result.payment.changeCentavos);
  const notice = document.querySelector('.payment-success-note');
  notice.textContent = result.duplicate
    ? 'This confirmation was already saved. The existing sale and receipt are shown; no records or stock were added again.'
    : 'Payment was recorded and the completed sale, receipt reference, and demo stock movements were saved together.';
  renderReceipt(document.querySelector('#dialog-receipt'), result);
  getSnapshot(); render();
}

function confirmPayment() {
  if (checkoutBusy || paymentBlocked) return;
  const parsed = parseCashCentavos(elements.cash.value);
  if (!parsed.valid) { updatePaymentState(); return; }
  const summary = calculateCart(cart);
  const payment = calculateCashPayment(parsed.centavos, summary.totalCentavos);
  if (!payment.valid) { updatePaymentState(); return; }
  checkoutBusy = true; elements.confirm.disabled = true;
  try {
    const result = completeWalkInSale({ cart: structuredClone(cart), cashReceivedCentavos: parsed.centavos, checkoutId });
    showCompletedSale(result);
  } catch (error) {
    handleCheckoutFailure(error);
  } finally {
    checkoutBusy = false;
    if (!paymentCompleted) updatePaymentState();
  }
}

function returnToCart() {
  if (elements.dialog.open) elements.dialog.close();
  checkoutId = null; paymentBlocked = false; paymentCompleted = false;
  elements.cash.value = ''; setMessage(elements.paymentError, '');
  elements.paymentPanel.hidden = false; elements.paymentSuccess.hidden = true;
  refreshAndRender(); showFeedback('Payment cancelled. Your order remains in the cart.');
}

function startNewSale() {
  if (elements.dialog.open) elements.dialog.close();
  checkoutId = null; paymentBlocked = false; paymentCompleted = false;
  elements.cash.value = ''; setMessage(elements.paymentError, '');
  elements.paymentPanel.hidden = false; elements.paymentSuccess.hidden = true;
  elements.cartError.hidden = true; showFeedback('Ready for a new sale.'); refreshAndRender();
  elements.search.focus();
}

elements.productGrid.addEventListener('click', handleCartClick);
elements.cartLines.addEventListener('click', handleCartClick);
elements.cartLines.addEventListener('change', event => {
  const input = event.target.closest('input.quantity-input');
  if (!input) return;
  const line = cart.find(item => item.productId === input.dataset.productId);
  const raw = input.value.trim();
  if (!/^\d+$/.test(raw)) {
    showFeedback(`${line?.name || 'Product'}: enter a positive whole-number quantity.`); render(); return;
  }
  updateQuantity(input.dataset.productId, Number(raw));
});
elements.search.addEventListener('input', renderProducts);
elements.category.addEventListener('change', renderProducts);
const stockAlertDialog = document.querySelector('#stock-alert-dialog');
const stockAlertButton = document.querySelector('#stock-alert-button');
let stockAlertReturnFocus = null;
stockAlertButton.addEventListener('click', () => {
  const fresh = getSnapshot();
  render();
  if (!fresh) {
    renderStockAlerts([]);
    setMessage(document.querySelector('#stock-alert-error'), snapshotError || 'Stock availability could not be verified.');
  } else {
    setMessage(document.querySelector('#stock-alert-error'), '');
    renderStockAlerts(fresh.products);
  }
  stockAlertReturnFocus = stockAlertButton;
  stockAlertDialog.showModal();
  document.querySelector('#close-stock-alerts').focus();
});
document.querySelector('#close-stock-alerts').addEventListener('click', () => stockAlertDialog.close());
stockAlertDialog.addEventListener('close', () => {
  if (stockAlertReturnFocus?.isConnected) stockAlertReturnFocus.focus();
});
const stockAlertList = document.querySelector('#stock-alert-list');
const stockRequestDialog = document.querySelector('#stock-request-dialog');
const stockRequestForm = document.querySelector('#stock-request-form');
const stockRequestQuantity = document.querySelector('#stock-request-quantity');
let stockRequestProductId = null;
stockAlertList.addEventListener('click', event => {
  const button = event.target.closest('button[data-request-product]');
  if (!button) return;
  const product = snapshot?.products.find(item => item.productId === button.dataset.requestProduct);
  if (!product || !['low', 'out'].includes(product.stockStatus)) {
    showFeedback('Stock changed. Refresh the alert list before requesting replenishment.');
    return;
  }
  stockRequestProductId = product.productId;
  document.querySelector('#stock-request-product').textContent = `${product.name} · ${product.availableQuantity} ${product.unit} available`;
  stockRequestQuantity.value = '';
  setMessage(document.querySelector('#stock-request-error'), '');
  stockRequestDialog.showModal();
  stockRequestQuantity.focus();
});
stockRequestForm.addEventListener('submit', event => {
  event.preventDefault();
  const rawQuantity = stockRequestQuantity.value.trim();
  if (!/^\d+$/.test(rawQuantity) || !Number.isSafeInteger(Number(rawQuantity)) || Number(rawQuantity) <= 0) {
    setMessage(document.querySelector('#stock-request-error'), 'Enter a positive whole-number quantity.');
    return;
  }
  const fresh = getSnapshot();
  const product = fresh?.products.find(item => item.productId === stockRequestProductId);
  if (!product || !['low', 'out'].includes(product.stockStatus)) {
    setMessage(document.querySelector('#stock-request-error'), snapshotError || 'This product is no longer low on stock. Refresh and review availability.');
    return;
  }
  try {
    const request = createSalesReplenishmentRequest({
      productId: product.productId,
      productName: product.name,
      category: product.category,
      unit: product.unit,
      currentStock: product.availableQuantity,
      requestedQuantity: Number(rawQuantity),
    });
    stockRequestDialog.close();
    refreshAndRender();
    if (stockAlertDialog.open && snapshot) renderStockAlerts(snapshot.products);
    showFeedback(`Request ${request.reference} sent for manager approval.`);
  } catch (error) {
    setMessage(document.querySelector('#stock-request-error'), error instanceof Error ? error.message : 'The request could not be saved.');
  }
});
document.querySelector('#close-stock-request').addEventListener('click', () => stockRequestDialog.close());
document.querySelector('#cancel-stock-request').addEventListener('click', () => stockRequestDialog.close());
stockRequestDialog.addEventListener('close', () => { stockRequestProductId = null; });
const salesNotificationsDialog = document.querySelector('#sales-notifications-dialog');
document.querySelector('#sales-notifications-button').addEventListener('click', () => {
  try {
    const state = markSalesNotificationsRead();
    renderSalesNotifications(state);
    updateSalesNotificationButton();
    salesNotificationsDialog.showModal();
    document.querySelector('#close-sales-notifications').focus();
  } catch (error) {
    setMessage(document.querySelector('#sales-notifications-error'), error instanceof Error ? error.message : 'Sales notifications could not be loaded.');
  }
});
document.querySelector('#close-sales-notifications').addEventListener('click', () => salesNotificationsDialog.close());
elements.clear.addEventListener('click', () => {
  if (!cart.length || !window.confirm('Clear all items from the current order?')) return;
  cart.splice(0, cart.length); setMessage(elements.cartError, ''); showFeedback('Current order cleared.'); render();
});
elements.proceed.addEventListener('click', openPayment);
elements.cash.addEventListener('input', () => {
  if (!paymentBlocked) setMessage(elements.paymentError, '');
  updatePaymentState();
});
elements.confirm.addEventListener('click', confirmPayment);
document.querySelector('#cancel-payment').addEventListener('click', returnToCart);
document.querySelector('#close-payment').addEventListener('click', returnToCart);
document.querySelector('#dialog-print-receipt').addEventListener('click', () => window.print());
document.querySelector('#dialog-new-sale').addEventListener('click', startNewSale);
elements.dialog.addEventListener('cancel', () => {
  if (!paymentCompleted) { checkoutId = null; paymentBlocked = false; }
});
elements.dialog.addEventListener('close', () => {
  if (!paymentCompleted && checkoutId) { checkoutId = null; paymentBlocked = false; refreshAndRender(); }
  if (lastFocusedElement?.isConnected) lastFocusedElement.focus();
});
window.addEventListener('storage', event => {
  if (event.key === 'pan-de-gaianna.sales.v1') {
    refreshAndRender();
    if (elements.dialog.open && !paymentCompleted) {
      paymentBlocked = Boolean(snapshotError || cartValidation().errors.length);
      setMessage(elements.paymentError, snapshotError || (paymentBlocked ? 'Sales stock changed. Return to the cart and review the order.' : 'Sales data changed. Reconfirm the order before payment.'));
      updatePaymentState();
    }
  }
  if (event.key === salesReplenishmentStorageKey) {
    updateSalesNotificationButton();
    if (stockAlertDialog.open && snapshot) renderStockAlerts(snapshot.products);
    if (salesNotificationsDialog.open) {
      try { renderSalesNotifications(getSalesReplenishmentState()); }
      catch (error) { setMessage(document.querySelector('#sales-notifications-error'), error.message); }
    }
  }
});

refreshAndRender();
