import { icon } from './icons.js';

// Batch progress stepper. The progress model is the single source of truth: step titles,
// the current step and the stage line all come from batchProgress(), so they cannot disagree.
const stateNames = {
  done: 'Completed',
  historical: 'Completed · time not recorded',
  current: 'Current step',
  blocked: 'On hold',
  pending: 'Not started',
  'not-required': 'Not applicable',
};
const markerIcons = { done: 'check', historical: 'check', blocked: 'alert' };
const timeFormat = { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };

function text(tag, value, className = '') {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function stepMeta(step) {
  const meta = text('span', '', 'batch-step-meta');
  if (step.at && Number.isFinite(Date.parse(step.at))) {
    const time = text('time', new Date(step.at).toLocaleString('en-PH', timeFormat));
    time.dateTime = step.at;
    meta.append(time);
  }
  if (step.by) {
    if (meta.childNodes.length) meta.append(' · ');
    meta.append(step.by);
  }
  return meta.childNodes.length ? meta : null;
}

/**
 * @param {HTMLOListElement} container  the <ol> to fill
 * @param {object} progress             result of batchProgress()
 * @param {{actionButton?: HTMLButtonElement}} options
 *   actionButton: the page's primary next-action button; mirrored beside the current step.
 */
export function renderProductionTimeline(container, progress, { actionButton } = {}) {
  const steps = progress.steps;
  container.classList.add('batch-timeline');
  container.replaceChildren(...steps.map((step, index) => {
    const item = document.createElement('li');
    item.className = `batch-step is-${step.state}`;
    if (index > 0 && ['done', 'historical'].includes(steps[index - 1].state)) item.classList.add('is-reached');
    if (['current', 'blocked'].includes(step.state)) item.setAttribute('aria-current', 'step');

    const marker = text('span', '', 'batch-step-marker');
    marker.setAttribute('aria-hidden', 'true');
    if (markerIcons[step.state]) marker.innerHTML = icon(markerIcons[step.state]);
    else marker.textContent = step.state === 'not-required' ? '–' : String(index + 1);

    const body = text('div', '', 'batch-step-body');
    body.append(
      text('strong', step.title || step.label, 'batch-step-title'),
      text('span', stateNames[step.state] || step.state, 'batch-step-state'),
    );
    const meta = ['done', 'historical'].includes(step.state) ? stepMeta(step) : null;
    if (meta) body.append(meta);
    if (step.detail && ['blocked', 'not-required'].includes(step.state)) {
      body.append(text('small', step.detail, 'batch-step-detail'));
    }
    item.append(marker, body);
    return item;
  }));

  // Next-step callout sits directly under the stepper so the next action is never hidden.
  let callout = container.nextElementSibling;
  if (!callout?.classList.contains('batch-step-callout')) {
    callout = text('div', '', 'batch-step-callout');
    container.after(callout);
  }
  const currentIndex = steps.findIndex(step => ['current', 'blocked'].includes(step.state));
  const current = steps[currentIndex];
  callout.classList.toggle('is-blocked', current?.state === 'blocked');
  callout.classList.toggle('is-finished', !current);
  const heading = text('p', '', 'batch-step-callout-title');
  if (current) {
    heading.append(text('span', `Step ${currentIndex + 1} of ${steps.length}`, 'batch-step-callout-count'), current.title);
  } else {
    heading.append(progress.stage);
  }
  const reason = text('p', progress.action?.reason || '', 'batch-step-callout-reason');
  const content = text('div', '');
  content.append(heading);
  if (reason.textContent) content.append(reason);
  callout.replaceChildren(content);
  if (current && actionButton && !actionButton.hidden && actionButton.textContent.trim()) {
    const proxy = text('button', actionButton.textContent, actionButton.className);
    proxy.type = 'button';
    proxy.disabled = actionButton.disabled;
    proxy.addEventListener('click', () => actionButton.click());
    callout.append(proxy);
  }
}
