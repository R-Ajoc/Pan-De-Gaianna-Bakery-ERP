import { renderProductionTimeline } from '../components/production-timeline.js';
import { finalizeProductionResult } from '../data/production-results-store.js';
import { createShortageDialog } from '../components/shortage-dialog.js';
import { latestShortageRequest, shortageRequestStatus, activeShortageRequest } from '../data/shortage-store.js';
import { renderHandoff } from '../components/handoff-action.js';
import { initializeLayout } from '../components/operations-layout.js';
import { icon } from '../components/icons.js';
import {
  getProductionOrders,
  startOrder,
  requestOrderCancellation,
  orderStorageKey,
  orderStorageNotice,
} from '../data/production-orders-store.js';
import { formatPlanDate, formatPlanTime } from '../production-plans/plan-list.js';
import { getPlanningSnapshot } from '../data/planning-store.js';
import { demandsForOrder } from '../data/order-demands.js';
import { getInstructionEntries, formatQuantity } from '../recipes/recipe-list.js';
import { allMaterialsIssued, materialReceiptStatus, orderNextAction, filterOrderWorklist, orderStatusTones } from './order-list.js';

initializeLayout('production-orders', 'Production Orders');
const find = selector => document.querySelector(selector);
const detail = find('#order-detail');
const cancellationDialog = find('#cancellation-dialog');
const tabs = [...detail.querySelectorAll('[role="tab"]')];
let orders = getProductionOrders();
let currentReference;
let returnReference;
let listScroll = 0;
let currentView = 'today';
let routing = false;

function textElement(
  tag,
  text,
  className = '',
) {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function message(
  selector,
  text,
  error = false,
) {
  const element = find(selector);
  element.textContent = text;
  element.hidden = !text;
  element.classList.toggle('is-error', error);
}

function cell(
  value,
  className = '',
) {
  const element = textElement('td', '', className);
  element.append(value);
  return element;
}

function summary(
  container,
  entries,
) {
  container.replaceChildren(...entries.map(([label, value]) => {
    const group = document.createElement('div');
    group.append(textElement('dt', label), textElement('dd', value));
    return group;
  }));
}

function statusBadge(status) {
  return textElement('span', status, `order-badge ${orderStatusTones[status] || 'muted'}`);
}

function todayDate() {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = name => parts.find(item => item.type === name).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function plainClick(event) {
  return (
    event.button === 0
    && !event.ctrlKey
    && !event.metaKey
    && !event.shiftKey
    && !event.altKey
  );
}

function orderUrl(reference) {
  const url = new URL(location.href);
  url.searchParams.set('order', reference);
  url.searchParams.delete('tab');
  return url;
}

function listUrl() {
  const url = new URL(location.href);
  url.searchParams.delete('order');
  url.searchParams.delete('tab');
  return url;
}

function currentOrder() {
  return orders.find(order => order.reference === currentReference);
}

function setFiltersExpanded(expanded) {
  find('#order-filters').hidden = !expanded;
  find('#toggle-order-filters').setAttribute('aria-expanded', String(expanded));
}

function renderList() {
  const query = find('#order-search').value;
  const date = find('#order-date').value;
  const status = find('#order-status').value;
  const matches = filterOrderWorklist(orders, {
    query,
    date,
    status,
    view: currentView,
    today: todayDate(),
  });
  const filtered = Boolean(query.trim() || date || status);
  find('#order-count').textContent = `${matches.length} of ${orders.length} orders`;
  find('#order-view-description').textContent = {
    today: 'Today’s orders · earliest start first',
    active: 'Active orders · completed and cancelled orders excluded',
    all: 'All orders · earliest schedule first',
  }[currentView];
  find('#toggle-order-filters').textContent = date || status ? 'Filters applied' : 'Filters';
  find('#clear-order-filters').hidden = !filtered;
  find('#empty-clear-order-filters').hidden = !filtered;
  for (const button of document.querySelectorAll('[data-order-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.orderView === currentView));
  }
  find('#order-rows').replaceChildren(...matches.map(order => {
    const identity = document.createElement('div');
    const link = textElement('a', order.reference, 'order-link');
    link.dataset.order = order.reference;
    link.href = orderUrl(order.reference).href;
    link.setAttribute('aria-label', `View production order ${order.reference}`);
    identity.append(link, textElement('small', order.batchReference, 'order-secondary-text'));
    const schedule = document.createElement('div');
    schedule.append(
      textElement('span', formatPlanDate(order.date)),
      textElement('small', formatPlanTime(order.startTime), 'order-secondary-text'),
    );
    const chevron = textElement('span', '', 'order-row-chevron');
    chevron.innerHTML = icon('chevron');
    chevron.setAttribute('aria-hidden', 'true');
    const productionStatus=textElement('div','');
    productionStatus.append(statusBadge(order.status));
    if(!['Production in progress','Ready to start','Completed','Cancelled'].includes(order.stage))productionStatus.append(textElement('small',order.stage,'order-secondary-text'));
    const row = document.createElement('tr');
    row.className = 'order-navigation-row';
    row.append(
      cell(identity),
      cell(order.product),
      cell(`${formatQuantity(order.quantity)} ${order.unit}`, 'numeric'),
      cell(schedule),
      cell(productionStatus),
      cell(materialReceiptStatus(order)),
      cell(chevron, 'order-navigation-cell'),
    );
    link.addEventListener('click', event => {
      if (plainClick(event)) {
        event.preventDefault();
        openOrder(order.reference, true);
      }
    });
    row.addEventListener('click', event => {
      if (
        !plainClick(event)
        || event.target.closest('a, button, input, select, textarea, [contenteditable]')
        || window.getSelection()?.toString()
      ) {
        return;
      }
      openOrder(order.reference, true);
    });
    return row;
  }));
  find('#order-table-region').hidden = !matches.length;
  find('#orders-empty').hidden = matches.length > 0;
  find('#orders-empty-icon').innerHTML = icon(filtered ? 'search' : 'orders');
  let emptyTitle = 'No production orders available';
  let emptyMessage = 'Orders will appear after confirmed plans are released for production.';
  if (orders.length && filtered) {
    emptyTitle = 'No matching orders';
    emptyMessage = 'Try another search, date or production status, or clear your filters.';
  } else if (orders.length && currentView === 'today') {
    emptyTitle = 'No orders scheduled for today';
    emptyMessage = 'Open All orders to review batches scheduled for other dates.';
  } else if (orders.length && currentView === 'active') {
    emptyTitle = 'No active production orders';
    emptyMessage = 'There are no open batches. Completed and cancelled orders remain available in All orders.';
  }
  find('#orders-empty-title').textContent = emptyTitle;
  find('#orders-empty-message').textContent = emptyMessage;
  find('#empty-all-orders').hidden = !orders.length || currentView === 'all';
}

function selectTab(
  name,
  focus = false,
  updateUrl = false,
) {
  const active = ['materials', 'method'].includes(name) ? name : 'overview';
  // One visible primary action: beside the current step on Overview, in the header elsewhere.
  for (const selector of ['#order-next-action', '#order-next-reason']) {
    find(selector).classList.toggle('is-shown-in-stepper', active === 'overview');
  }
  for (const tab of tabs) {
    const selected = tab.dataset.orderTab === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    find(`#${tab.getAttribute('aria-controls')}`).hidden = !selected;
    if (selected && focus) {
      tab.focus();
    }
  }
  if (updateUrl) {
    const url = new URL(location.href);
    if (active === 'overview') {
      url.searchParams.delete('tab');
    } else {
      url.searchParams.set('tab', active);
    }
    history.replaceState(history.state, '', url);
  }
}

function renderMethod(order) {
  const entries = getInstructionEntries(order.instructions);
  const container = find('#order-instructions');
  container.replaceChildren();
  const stages = [
    { title: 'Mixing and handling', labels: ['Mixing & handling'] },
    { title: 'Proofing', labels: ['Proofing'] },
    { title: 'Baking', labels: ['Baking temperature', 'Baking duration'] },
    { title: 'Cooling and finishing', labels: ['Cooling & finishing'] },
  ];
  for (const stage of stages) {
    const instructions = entries.filter(entry => stage.labels.includes(entry.label));
    if (!instructions.length) {
      continue;
    }
    const section = textElement('section', '', 'order-method-stage');
    section.append(textElement('h2', stage.title));
    for (const instruction of instructions) {
      if (stage.title === 'Baking') {
        const setting = textElement('div', '', 'order-baking-setting');
        setting.append(
          textElement('span', instruction.label),
          textElement('strong', instruction.value),
        );
        section.append(setting);
      } else {
        section.append(textElement('p', instruction.value));
      }
    }
    container.append(section);
  }
  container.hidden = !entries.length;
  find('#method-empty').hidden = entries.length > 0;
}

// Who this batch is baked for (a Sales pre-order, an Inventory restock request…), from its plan.
function renderMadeFor(order) {
  let demands = [];
  try { demands = demandsForOrder(order, getPlanningSnapshot().plans); } catch { demands = []; }
  find('#order-made-for-row').hidden = demands.length === 0;
  find('#order-made-for').replaceChildren(...demands.map(demand => {
    const item = document.createElement('li');
    const who = document.createElement('span');
    who.textContent = demand.customer || demand.reference;
    const what = document.createElement('small');
    what.textContent = ` · ${formatQuantity(demand.planAllocated ?? demand.quantity)} ${demand.unit} needed by ${formatPlanDate(demand.requiredDate)} · ${demand.reference}`;
    item.append(who, what);
    return item;
  }));
}

function renderDetails() {
  const order = currentOrder();
  const closed = ['Completed', 'Cancelled'].includes(order.status);
  const allIssued = allMaterialsIssued(order);
  const next = orderNextAction(order);
  find('#order-detail-title').textContent = `Production order ${order.reference}`;
  find('#order-status-badge').replaceChildren(statusBadge(order.status));
  find('#order-product-batch').textContent = `${order.product} · ${order.batchReference}`;
  find('#order-quantity').textContent = `${formatQuantity(order.quantity)} ${order.unit}`;
  find('#order-schedule').textContent = `${formatPlanDate(order.date)} · ${formatPlanTime(order.startTime)}`;
  find('#order-plan-link').textContent = order.planReference;
  find('#order-plan-link').href = `../production-plans/production-plans.html?plan=${encodeURIComponent(order.planReference)}`;
  renderMadeFor(order);
  // The stepper's callout states the current step; a separate stage line would only repeat it.
  find('#order-stage').hidden = true;
  find('#order-next-action').hidden = next.type === 'none';
  find('#order-next-action').textContent = next.label;
  find('#order-next-reason').textContent = next.reason;
  renderProductionTimeline(find('#order-timeline'), order.progress, { actionButton: find('#order-next-action') });
  // Before a batch starts, its checks are the next thing to review, so show them open.
  find('#start-requirements').open = ['Ready', 'On hold'].includes(order.status) && !order.cancellationRequest;
  find('#order-actions-menu').hidden = closed || Boolean(order.cancellationRequest);
  find('#order-priority').hidden = (
    closed
    || (!order.cancellationRequest && ['start', 'results', 'finalize'].includes(next.type))
  );
  find('#order-priority-message').textContent = order.cancellationRequest
    ? 'Cancellation requested · Awaiting Manager review. The order has not been cancelled.'
    : next.reason;
  // Keep the prominent strip concise; the same reason remains available to assistive technology.
  find('#order-next-reason').classList.toggle('sr-only', !find('#order-priority').hidden);
  const checks = [
    ['Plan approved', order.planningStatus === 'Confirmed'],
    ['Order authorized', order.authorized],
    ['Ingredients available or already deducted', allIssued || order.materials.length > 0 && order.materials.every(line=>Number.isFinite(line.available)&&line.available+1e-8>=line.required)],
  ];
  find('#start-checks').replaceChildren(...checks.map(([label, passed]) => {
    const item = textElement('li', '', passed ? 'check-passed' : 'check-pending');
    const symbol = textElement('span', '', 'order-check-icon');
    symbol.innerHTML = icon(passed ? 'check' : 'clock');
    symbol.setAttribute('aria-hidden', 'true');
    item.append(symbol, textElement('span', label), textElement('small', passed ? 'Passed' : 'Pending'));
    return item;
  }));
  const shortageRequest=latestShortageRequest(order.planReference);
  if(next.type==='shortage'&&activeShortageRequest(order.planReference))find('#order-next-action').textContent='View shortage request';
  summary(find('#issuance-summary'), [
    ['Deduction reference', order.deductionReference || 'Recorded when production starts'],
    ['Ingredients', materialReceiptStatus(order)],
    ...(shortageRequest?[['Purchasing request',`${shortageRequest.reference} - ${shortageRequestStatus(shortageRequest)}`]]:[]),
    ['Started', order.startedAt ? new Date(order.startedAt).toLocaleString('en-PH',{timeZone:'Asia/Manila'}) : ['Completed','In progress'].includes(order.status) ? 'Historical batch' : 'Not started'],
  ]);
  find('#issued-rows').replaceChildren(...order.materials.map(material => {
    const row = document.createElement('tr');
    row.append(
      cell(material.name),
      cell(`${formatQuantity(material.required)} ${material.unit}`, 'numeric'),
      cell(material.stockAvailable == null ? 'Unknown' : `${formatQuantity(material.stockAvailable)} ${material.unit}`, 'numeric'),
      cell(`${formatQuantity(material.issued)} ${material.unit}`, 'numeric'),
      cell(material.issued >= material.required ? 'Deducted / allocated' : material.available != null && material.available+1e-8>=material.required ? 'Available' : 'Shortage'),
    );
    return row;
  }));
  find('#issued-region').hidden = !order.materials.length;
  find('#materials-empty').hidden = order.materials.length > 0;
  find('#report-order-shortage').hidden=order.status!=='On hold'&&!shortageRequest;
  find('#report-order-shortage').textContent=shortageRequest?'View shortage request':'Report shortage';
  let resultLink=find('#order-results-link');
  if (!resultLink) { resultLink=document.createElement('a'); resultLink.id='order-results-link'; resultLink.className='order-button secondary'; find('#order-stage').after(resultLink); }
  resultLink.textContent=order.status==='Completed'?'View results':'Open results';
  resultLink.href=`../production-results/production-results.html?order=${encodeURIComponent(order.reference)}`;
  resultLink.hidden=order.status!=='Completed';
  renderMethod(order);
  const cancellation = order.cancellationRequest;
  find('#cancellation-record').hidden = !cancellation;
  if (cancellation) renderHandoff(find('#cancellation-submission'), {kind: 'cancellation-review', source: order.reference, destination: 'Manager', payload: cancellation, label: 'Submit cancellation request', disabled: closed, buttonClass: 'order-button primary'});
  summary(find('#cancellation-summary'), cancellation ? [
    ['Request preparation', 'Prepared for review'],
    ['Reason', cancellation.reason],
    ['Material returns', cancellation.materialReturn],
  ] : []);
  find('#return-guidance').textContent = order.materials.some(material => material.issued > 0)
    ? 'Unused deducted ingredients require an Inventory return review. Requesting cancellation does not restore stock.'
    : 'No ingredients have been deducted for this order.';
  document.title = `${order.reference} | Production Orders | Pan De Gianna ERP`;
}

function openOrder(
  reference,
  navigate = false,
) {
  if (detail.hidden) {
    listScroll = window.scrollY;
  }
  if (navigate) {
    returnReference = reference;
    history.pushState({ orderFromList: true }, '', orderUrl(reference));
  }
  currentReference = reference;
  find('#order-actions-menu').open = false;
  message('#order-feedback', '');
  renderDetails();
  selectTab(new URL(location.href).searchParams.get('tab'));
  find('#back-to-orders').href = listUrl().href;
  find('#orders-list').hidden = true;
  find('#orders-heading').hidden = true;
  detail.hidden = false;
  window.scrollTo(0, 0);
  find('#order-detail-title').focus({ preventScroll: true });
}

function showList() {
  const wasDetail = !detail.hidden;
  detail.hidden = true;
  find('#orders-list').hidden = false;
  find('#orders-heading').hidden = false;
  document.title = 'Production Orders | Pan De Gianna ERP';
  if (wasDetail) {
    const link = [...find('#order-rows').querySelectorAll('[data-order]')].find(item => (
      item.dataset.order === returnReference
    ));
    (link || find('#orders-title')).focus({ preventScroll: true });
    window.scrollTo(0, listScroll);
  }
}

function route() {
  if (cancellationDialog.open) {
    routing = true;
    cancellationDialog.close();
  }
  const reference = new URL(location.href).searchParams.get('order');
  if (orders.some(order => order.reference === reference)) {
    openOrder(reference);
  } else {
    showList();
    if (reference) {
      message('#orders-notice', 'The requested production order could not be found. Choose an order from the list.', true);
    }
  }
}

function perform(
  action,
  success,
  feedback = '#order-feedback',
) {
  try {
    action();
    orders = getProductionOrders();
    renderList();
    renderDetails();
    message('#order-feedback', success);
    return true;
  } catch (error) {
    orders = getProductionOrders();
    renderList();
    renderDetails();
    message(feedback, error.message, true);
    return false;
  }
}

const shortageDialog=createShortageDialog(()=>{orders=getProductionOrders();renderList();if(currentReference)renderDetails();});
find('#report-order-shortage').addEventListener('click',event=>shortageDialog.open(currentOrder().planReference,event.currentTarget));
find('#order-next-action').addEventListener('click',event => {
  const next = orderNextAction(currentOrder());
  if (next.type === 'shortage') {
    shortageDialog.open(currentOrder().planReference,event.currentTarget);
  } else if (next.type === 'start') {
    perform(
      () => startOrder(currentReference),
      'Production started. Ingredient deduction recorded once for this batch.',
    );
  } else if(next.type==='results'){
    location.assign(`../production-results/production-results.html?order=${encodeURIComponent(currentReference)}&tab=${next.section||'output'}`);
  } else if(next.type==='finalize'){
    perform(()=>finalizeProductionResult(currentReference),'Production completed. Inventory confirmations are recorded.');
  } else if (['materials', 'method', 'overview'].includes(next.type)) {
    selectTab(next.type, true, true);
    if(next.type==='overview')find('#start-requirements').open=true;
  }
});

find('#request-cancellation').addEventListener('click', () => {
  find('#order-actions-menu').open = false;
  message('#cancellation-feedback', '');
  find('#cancellation-reason').value = '';
  cancellationDialog.showModal();
  find('#cancellation-reason').focus();
});
find('#close-cancellation').addEventListener('click', () => cancellationDialog.close());
cancellationDialog.addEventListener('close', () => {
  if (routing) {
    routing = false;
    return;
  }
  if (!detail.hidden) {
    const target = find('#order-actions-menu').hidden
      ? find('#order-detail-title')
      : find('#order-actions-menu summary');
    target.focus({ preventScroll: true });
  }
});
find('#cancellation-form').addEventListener('submit', event => {
  event.preventDefault();
  const saved = perform(
    () => requestOrderCancellation(currentReference, find('#cancellation-reason').value),
    'Cancellation request saved locally for Manager review. The order has not been cancelled.',
    '#cancellation-feedback',
  );
  if (saved) {
    cancellationDialog.close();
  }
});

function clearFilters() {
  for (const selector of ['#order-search', '#order-date', '#order-status']) {
    find(selector).value = '';
  }
  renderList();
  find('#order-search').focus();
}

find('#order-search').addEventListener('input', renderList);
find('#order-status').addEventListener('change', renderList);
find('#order-date').addEventListener('change', () => {
  if (find('#order-date').value) {
    currentView = 'all';
  }
  renderList();
});
for (const selector of ['#clear-order-filters', '#empty-clear-order-filters']) {
  find(selector).addEventListener('click', clearFilters);
}
find('#toggle-order-filters').addEventListener('click', () => {
  setFiltersExpanded(find('#order-filters').hidden);
});
for (const button of document.querySelectorAll('[data-order-view]')) {
  button.addEventListener('click', () => {
    currentView = button.dataset.orderView;
    if (currentView === 'today') {
      find('#order-date').value = '';
    }
    renderList();
  });
}
find('#empty-all-orders').addEventListener('click', () => {
  currentView = 'all';
  clearFilters();
});
find('#back-to-orders').addEventListener('click', event => {
  if (!plainClick(event)) {
    return;
  }
  event.preventDefault();
  if (history.state?.orderFromList) {
    history.back();
  } else {
    history.pushState(null, '', listUrl());
    showList();
  }
});
for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab.dataset.orderTab, false, true));
  tab.addEventListener('keydown', event => {
    const index = tabs.indexOf(tab);
    let nextIndex;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    selectTab(tabs[nextIndex].dataset.orderTab, true, true);
  });
}
window.addEventListener('popstate', route);
document.addEventListener('pointerdown', event => {
  const menu = find('#order-actions-menu');
  if (menu.open && !menu.contains(event.target)) {
    menu.open = false;
  }
});
find('#order-actions-menu').addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    find('#order-actions-menu').open = false;
    find('#order-actions-menu summary').focus();
  }
});
window.addEventListener('storage', event => {
  if ([orderStorageKey, 'pan-de-gaianna.operations.planning.v2', 'pan-de-gaianna.operations.results.v2'].includes(event.key)) {
    location.reload();
  }
});
find('#back-to-orders').innerHTML = icon('back');
find('#back-to-orders').append(textElement('span', 'Back to orders'));
find('#order-actions-menu summary').insertAdjacentHTML('beforeend', icon('chevron'));
for (const placeholder of document.querySelectorAll('[data-order-icon]')) {
  placeholder.innerHTML = icon(placeholder.dataset.orderIcon);
}
const parameters = new URL(location.href).searchParams;
if (parameters.get('plan')) {
  find('#order-search').value = parameters.get('plan');
  currentView = 'all';
}
renderList();
route();
if (orderStorageNotice) {
  message('#orders-notice', orderStorageNotice, true);
}

window.addEventListener('storage', event => { if (['pan-de-gaianna.operations.receiver.v2','pan-de-gaianna.operations.handoffs.v2'].includes(event.key)) location.reload(); });

window.addEventListener('storage',event=>{if(event.key==='pan-de-gaianna.operations.batch-processing.v2')location.reload();});
