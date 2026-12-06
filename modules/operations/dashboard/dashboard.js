import { initializeLayout } from '../components/operations-layout.js';
import { sampleBaker } from '../components/operations-header.js';
import { icon } from '../components/icons.js';
import { sampleBatches, sampleShortage } from '../data/sample-production.js';

initializeLayout('dashboard', 'Production Dashboard');

const dateFormat = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
function updateDate() {
  const now = new Date();
  document.querySelector('#current-date').textContent = dateFormat.format(now);
  document.querySelector('#current-date').dateTime = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
updateDate();
setInterval(updateDate, 60000);
document.querySelector('#welcome-name').textContent = sampleBaker.firstName;

const statuses = [
  { status: 'Ready', label: 'Ready for production', symbol: 'orders', tone: 'info' },
  { status: 'In progress', label: 'In progress', symbol: 'clock', tone: 'warning' },
  { status: 'Completed', label: 'Completed batches', symbol: 'check', tone: 'success' },
  { status: 'On hold', label: 'On hold', symbol: 'pause', tone: 'danger' },
];
document.querySelector('#production-overview').innerHTML = statuses.map(item => `<article class="stat-card"><div class="stat-top"><h3>${item.label}</h3><span class="stat-icon tone-${item.tone}">${icon(item.symbol)}</span></div><strong class="stat-number">${sampleBatches.filter(batch => batch.status === item.status).length.toString().padStart(2, '0')}</strong></article>`).join('');

const toneByStatus = { Ready: 'info', 'In progress': 'warning', Completed: 'success', 'On hold': 'danger' };
document.querySelector('#production-queue').innerHTML = sampleBatches.map(batch => `<tr><td><span class="batch-reference">${batch.reference}</span></td><td><strong class="product-name">${batch.product}</strong><span class="product-detail">${batch.detail}</span></td><td><strong class="quantity">${batch.quantity.toLocaleString('en-PH')}</strong><span class="unit"> pcs</span></td><td class="scheduled">${batch.scheduled}</td><td><span class="status-badge tone-${toneByStatus[batch.status]}"><span class="status-dot"></span>${batch.status}</span></td></tr>`).join('');
document.querySelector('#queue-count').textContent = `${sampleBatches.length} batches`;
document.querySelector('#planned-total').textContent = sampleBatches.reduce((sum, batch) => sum + batch.quantity, 0).toLocaleString('en-PH');
document.querySelector('#shortage-details').innerHTML = `<div class="shortage-title"><strong>${sampleShortage.ingredient}</strong><span class="shortage-amount">${sampleShortage.shortage} short</span></div><dl class="shortage-list"><div><dt>Required</dt><dd>${sampleShortage.required}</dd></div><div><dt>Available</dt><dd>${sampleShortage.available}</dd></div><div><dt>Affected batch</dt><dd>${sampleShortage.batch}</dd></div></dl>`;
