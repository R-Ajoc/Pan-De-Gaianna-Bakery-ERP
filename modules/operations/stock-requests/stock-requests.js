import { initializeLayout } from '../components/operations-layout.js';
import {
  completeSalesReplenishmentRequest,
  getSalesReplenishmentState,
  reviewSalesReplenishmentRequest,
  salesReplenishmentStorageKey,
} from '../../../integration/services/sales-replenishment.js';
import { salesStorageKey } from '../../sales/data/sales-store.js';
import { recordOperationsStockReceipt } from '../../sales/data/sales-stock-receipts.js';

initializeLayout('stock-requests', 'Sales Stock Requests');

const find = selector => document.querySelector(selector);
const requestList = find('#stock-requests-list');
const reviewDialog = find('#manager-review-dialog');
let currentReviewRequestId = null;

function textElement(tag, text, className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function message(selector, text, error = false) {
  const element = find(selector);
  element.textContent = text;
  element.hidden = !text;
  element.classList.toggle('is-error', error);
}

function formatTime(value) {
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(new Date(value));
}

function statusLabel(status) {
  return {
    'pending-manager': 'Awaiting manager review',
    'approved-for-operations': 'Approved · awaiting Operations',
    rejected: 'Rejected',
    fulfilled: 'Pushed to Sales',
  }[status];
}

function renderRequest(request) {
  const card = document.createElement('article');
  card.className = 'stock-request-card';
  const heading = document.createElement('div');
  heading.className = 'stock-request-card-heading';
  const title = document.createElement('div');
  title.append(
    textElement('h3', request.productName),
    textElement('p', `${request.category} · ${request.productId} · ${request.reference}`),
  );
  const badge = textElement('span', statusLabel(request.status), `request-status request-status-${request.status}`);
  heading.append(title, badge);
  const details = document.createElement('dl');
  details.className = 'stock-request-details';
  const entries = [
    ['Stock when requested', `${request.currentStock} ${request.unit}`],
    ['Quantity requested', `${request.requestedQuantity} ${request.unit}`],
    ['Requested', formatTime(request.createdAt)],
  ];
  if (request.managerResponse) {
    entries.push(['Manager response', request.managerResponse.decision === 'approved' ? 'Approved' : 'Rejected']);
    if (request.managerResponse.note) entries.push(['Manager note', request.managerResponse.note]);
  }
  if (request.operationsRelease) {
    entries.push(['Pushed to Sales', `${request.operationsRelease.quantity} ${request.unit} · ${formatTime(request.operationsRelease.pushedAt)}`]);
  }
  for (const [label, value] of entries) {
    const group = document.createElement('div');
    group.append(textElement('dt', label), textElement('dd', value));
    details.append(group);
  }
  card.append(heading, details);

  if (request.status === 'pending-manager') {
    const actions = document.createElement('div');
    actions.className = 'stock-request-actions';
    const review = document.createElement('button');
    review.type = 'button';
    review.className = 'order-button primary';
    review.dataset.reviewRequest = request.id;
    review.textContent = 'Review as manager';
    actions.append(review);
    card.append(actions);
  } else if (request.status === 'approved-for-operations') {
    const form = document.createElement('form');
    form.className = 'stock-release-form';
    form.dataset.releaseRequest = request.id;
    const label = document.createElement('label');
    label.textContent = 'Quantity produced and ready to push';
    const quantity = document.createElement('input');
    quantity.type = 'number';
    quantity.min = '1';
    quantity.step = '1';
    quantity.inputMode = 'numeric';
    quantity.required = true;
    quantity.value = String(request.requestedQuantity);
    label.append(quantity);
    const release = document.createElement('button');
    release.type = 'submit';
    release.className = 'order-button primary';
    release.textContent = 'Push product to Sales';
    form.append(label, release);
    card.append(form);
  }
  return card;
}

function render() {
  try {
    const state = getSalesReplenishmentState();
    const pending = state.requests.filter(request => ['pending-manager', 'approved-for-operations'].includes(request.status)).length;
    find('#stock-requests-count').textContent = `${pending} awaiting action · ${state.requests.length} total`;
    const requests = [...state.requests].reverse();
    if (!requests.length) {
      requestList.replaceChildren(textElement('p', 'No Sales replenishment requests yet.', 'stock-requests-empty'));
    } else {
      requestList.replaceChildren(...requests.map(renderRequest));
    }
    message('#stock-requests-error', '');
  } catch (error) {
    requestList.replaceChildren();
    message('#stock-requests-error', error instanceof Error ? error.message : 'Sales requests could not be loaded.', true);
  }
}

requestList.addEventListener('click', event => {
  const button = event.target.closest('button[data-review-request]');
  if (!button) return;
  try {
    const request = getSalesReplenishmentState().requests.find(item => item.id === button.dataset.reviewRequest);
    if (!request || request.status !== 'pending-manager') throw new Error('This request is no longer awaiting manager review.');
    currentReviewRequestId = request.id;
    find('#manager-review-product').textContent = `${request.productName} · ${request.requestedQuantity} ${request.unit} requested`;
    find('#manager-review-note').value = '';
    message('#manager-review-error', '');
    reviewDialog.showModal();
  } catch (error) {
    message('#stock-requests-feedback', error instanceof Error ? error.message : 'The request could not be opened.', true);
  }
});

find('#manager-review-actions').addEventListener('click', event => {
  const button = event.target.closest('button[data-review-decision]');
  if (!button) return;
  try {
    const decision = button.dataset.reviewDecision;
    reviewSalesReplenishmentRequest(currentReviewRequestId, {
      decision,
      note: find('#manager-review-note').value,
    });
    reviewDialog.close();
    message('#stock-requests-feedback', decision === 'approved'
      ? 'Manager approved the request and sent it to Operations.'
      : 'Manager rejection was saved and Sales was notified.');
    render();
  } catch (error) {
    message('#manager-review-error', error instanceof Error ? error.message : 'The manager response could not be saved.', true);
  }
});

requestList.addEventListener('submit', event => {
  const form = event.target.closest('form[data-release-request]');
  if (!form) return;
  event.preventDefault();
  const quantity = Number(form.querySelector('input').value);
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    message('#stock-requests-feedback', 'Enter a positive whole-number quantity.', true);
    return;
  }
  try {
    const request = getSalesReplenishmentState().requests.find(item => item.id === form.dataset.releaseRequest);
    if (!request) throw new Error('Sales replenishment request was not found.');
    recordOperationsStockReceipt({
      requestReference: request.reference,
      productId: request.productId,
      quantity,
    });
    completeSalesReplenishmentRequest(request.id, { quantity });
    message('#stock-requests-feedback', `${quantity} ${request.unit} of ${request.productName} pushed to Sales POS stock.`);
    render();
  } catch (error) {
    message('#stock-requests-feedback', error instanceof Error ? error.message : 'The product could not be pushed to Sales.', true);
  }
});

find('#close-manager-review').addEventListener('click', () => reviewDialog.close());
reviewDialog.addEventListener('close', () => { currentReviewRequestId = null; });
window.addEventListener('storage', event => {
  if ([salesReplenishmentStorageKey, salesStorageKey].includes(event.key)) render();
});
window.addEventListener('focus', render);

render();
