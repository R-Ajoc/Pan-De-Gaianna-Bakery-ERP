import { initializeLayout } from '../components/operations-layout.js';
import { currentBaker } from '../components/operations-header.js';
import { icon } from '../components/icons.js';
import { sampleBatches, sampleShortages } from '../data/sample-production.js';
import { formatPlanTime } from '../production-plans/plan-list.js';

initializeLayout('dashboard', 'Production Dashboard');
document.querySelector('[data-dashboard-alert]').innerHTML = icon(sampleShortages.length?'circle-alert':'check');
document.querySelector('#shortage-attention-label').textContent=sampleShortages.length?'Needs attention':'No shortages';

const dateFormat = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
function updateDate() {
  const now = new Date();
  document.querySelector('#current-date').textContent = dateFormat.format(now);
  document.querySelector('#current-date').dateTime = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
updateDate();
setInterval(updateDate, 60000);
document.querySelector('#welcome-name').textContent = currentBaker().firstName;

const statuses = [
  { status: 'Ready', label: 'Ready for production', symbol: 'orders', tone: 'info' },
  { status: 'In progress', label: 'In progress', symbol: 'clock', tone: 'warning' },
  { status: 'Completed', label: 'Completed batches', symbol: 'check', tone: 'success' },
  { status: 'On hold', label: 'On hold', symbol: 'pause', tone: 'danger' },
];
document.querySelector('#production-overview').innerHTML = statuses.map(item => `<article class="stat-card"><div class="stat-top"><h3>${item.label}</h3><span class="stat-icon tone-${item.tone}">${icon(item.symbol)}</span></div><strong class="stat-number">${sampleBatches.filter(batch => batch.status === item.status).length.toString().padStart(2, '0')}</strong></article>`).join('');

const toneByStatus = { Ready: 'info', 'In progress': 'warning', Completed: 'success', 'On hold': 'danger' };
document.querySelector('#production-queue').innerHTML = sampleBatches.map(batch => `<tr><td><span class="batch-reference">${batch.reference}</span></td><td><strong class="product-name">${batch.product}</strong><span class="product-detail">${batch.detail}</span></td><td><strong class="quantity">${batch.quantity.toLocaleString('en-PH')}</strong><span class="unit"> ${batch.unit}</span></td><td class="scheduled">${formatPlanTime(batch.startTime)}</td><td><span class="status-badge tone-${toneByStatus[batch.status]}"><span class="status-dot"></span>${batch.status}</span></td></tr>`).join('');
document.querySelector('#queue-count').textContent = `${sampleBatches.length} ${sampleBatches.length===1?'batch':'batches'}`;
const outputByUnit=new Map();for(const batch of sampleBatches)outputByUnit.set(batch.unit,(outputByUnit.get(batch.unit)||0)+batch.quantity);
document.querySelector('#planned-total').textContent=[...outputByUnit].map(([unit,value])=>`${value.toLocaleString('en-PH')} ${unit}`).join(' / ')||'0';
const affectedBatches = new Set(sampleShortages.flatMap(shortage => shortage.batches));
document.querySelector('#shortage-message').textContent = affectedBatches.size
  ? `${affectedBatches.size} ${affectedBatches.size === 1 ? 'batch is' : 'batches are'} on hold pending ingredient availability.`
  : 'No material shortages affecting the queue.';
// Fixture text is rendered with textContent; quantities stay numeric until display.
const shortageContainer = document.querySelector('#shortage-details');
for (const shortage of sampleShortages) {
  const heading = document.createElement('div');
  heading.className = 'shortage-title';
  const name = document.createElement('strong');
  name.textContent = shortage.name;
  const amount = document.createElement('span');
  amount.className = 'shortage-amount';
  amount.textContent = `${shortage.shortage} ${shortage.unit} short`;
  heading.append(name, amount);
  const list = document.createElement('dl');
  list.className = 'shortage-list';
  for (const [label, value] of [
    ['Required', `${shortage.required} ${shortage.unit}`],
    ['Available', `${shortage.available} ${shortage.unit}`],
    ['Affected plan', shortage.planReference],
    ['Affected batches', shortage.batches.join(', ')],
  ]) {
    const group = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.textContent = value;
    group.append(term, detail);
    list.append(group);
  }
  shortageContainer.append(heading, list);
}

// Reflect planning changes made from another tab on the same local origin.
window.addEventListener('storage', event => {
  if (['pan-de-gaianna.operations.planning.v2', 'pan-de-gaianna.operations.orders.v2', 'pan-de-gaianna.operations.results.v2'].includes(event.key)) location.reload();
});

window.addEventListener('storage', event => { if (['pan-de-gaianna.operations.receiver.v2','pan-de-gaianna.operations.handoffs.v2'].includes(event.key)) location.reload(); });

window.addEventListener('storage',event=>{if(event.key==='pan-de-gaianna.operations.batch-processing.v2')location.reload();});
