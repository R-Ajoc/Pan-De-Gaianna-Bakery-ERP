import { initializeLayout } from '../components/operations-layout.js';
import { icon } from '../components/icons.js';
import {
  getPlanningSnapshot,
  savePlan,
  checkPlanMaterials,
  prepareShortageRequest,
  planDemand,
  allocateDemandToPlan,
  storageNotice,
} from '../data/planning-store.js';
import { demandPlanCandidates } from '../data/planning-model.js';
import { filterDemands, demandPlanningStatus } from './demand-list.js';
import { getProductionOrders } from '../data/production-orders-store.js';
import {
  filterPlans,
  planExecutionSummary,
  getRecipe,
  planAvailability,
  materialAvailability,
  formatPlanDate,
  formatPlanTime,
} from './plan-list.js';

initializeLayout('production-plans', 'Production Planning');
const find = selector => document.querySelector(selector);
const quantity = value => new Intl.NumberFormat('en-PH', {
  maximumFractionDigits: 3,
}).format(value);
const product = reference => getRecipe(reference)?.productName || reference;
let snapshot = getPlanningSnapshot();
let currentReference;
let opener;
let dirty = false;
let isEditing = false;
let selectedTab = 'overview';
let currentView = 'today';
let listScroll = 0;
let returnToSalesDemand = false;
const workspace = find('#plan-dialog');
const close = find('#close-plan');
const form = find('#plan-edit-form');
const salesWorkspace = find('#sales-demand-worklist');
const allocationDialog = find('#allocate-demand-dialog');
const expandedDemands = new Set();
let demandView = 'needs-planning';
let planListScroll = 0;
let allocationReference;
let allocationOpener;
const closeSales = find('#close-sales-demand');
const openSales = find('#open-sales-demand');

function amount(
  value,
  unit = 'pcs',
) {
  if (value == null) {
    return 'Not checked';
  }
  return `${quantity(value)} ${unit}`;
}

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

function setBackButton(
  element,
  label,
) {
  const arrow = document.createElement('span');
  arrow.className = 'back-button-icon';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.innerHTML = icon('back');
  element.replaceChildren(arrow, textElement('span', label));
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

function badge(status) {
  let tone = 'unchecked';
  if (['Available', 'Ready for production'].includes(status)) {
    tone = 'available';
  } else if (['Shortage', 'On hold'].includes(status)) {
    tone = 'shortage';
  }
  return textElement('span', status, `availability-badge ${tone}`);
}

function row(values) {
  const element = document.createElement('tr');
  for (const value of values) {
    const cell = document.createElement('td');
    if (value instanceof Node) {
      cell.append(value);
    } else {
      cell.textContent = value;
    }
    element.append(cell);
  }
  return element;
}

function summary(
  container,
  entries,
) {
  container.replaceChildren();
  for (const [label, text] of entries) {
    const group = document.createElement('div');
    group.append(textElement('dt', label), textElement('dd', text));
    container.append(group);
  }
}

function button(
  text,
  label,
  handler,
) {
  const action = textElement('button', text, 'plan-button view-plan');
  action.type = 'button';
  action.setAttribute('aria-label', label);
  action.addEventListener('click', () => handler(action));
  return action;
}

function populate(
  selector,
  region,
  empty,
  records,
) {
  find(selector).replaceChildren(...records);
  find(region).hidden = records.length === 0;
  find(empty).hidden = records.length > 0;
}

function currentPlan() {
  return snapshot.plans.find(plan => plan.reference === currentReference);
}

function formatTimestamp(value) {
  if (!value || Number.isNaN(Date.parse(value))) {
    return 'Time not recorded';
  }
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(new Date(value));
}

function focusDemandSource(
  reference,
  action = 'details',
  planReference,
) {
  const controls = [...find('#incoming-rows').querySelectorAll('button[data-demand]')];
  const source = controls.find(control => (
    control.dataset.demand === reference
    && control.dataset.action === action
    && (!planReference || control.dataset.linkedPlan === planReference)
  )) || controls.find(control => control.dataset.demand === reference);
  (source || find('#sales-demand-title')).focus({preventScroll: true});
}

function demandPlanButton(
  demand,
  planReference,
) {
  const action = button(
    planReference,
    `View production plan ${planReference} for ${demand.reference}`,
    trigger => openPlan(planReference, trigger),
  );
  action.dataset.demand = demand.reference;
  action.dataset.action = 'plan';
  action.dataset.linkedPlan = planReference;
  return action;
}

function demandDetailRow(demand) {
  const detail = document.createElement('tr');
  detail.className = 'demand-detail-row';
  detail.id = `demand-detail-${demand.reference}`;
  const cell = document.createElement('td');
  cell.colSpan = 6;
  const breakdown = document.createElement('dl');
  breakdown.className = 'demand-quantity-breakdown';
  summary(breakdown, [
    ['Requested', amount(demand.quantity)],
    ['Stock allocated to this demand', amount(demand.allocated)],
    ['Production allocated', amount(demand.planned)],
    ['Still to plan', amount(demand.additionalRequired)],
  ]);
  cell.append(breakdown);
  const stockAssigned = snapshot.demands.filter(item => (
    item.recipeReference === demand.recipeReference
  )).reduce((total, item) => total + item.allocated, 0);
  const stockRemaining = Math.max(0, demand.sellable - stockAssigned);
  cell.append(textElement(
    'p',
    `${product(demand.recipeReference)} finished stock · ${amount(demand.sellable)} recorded · ${amount(stockAssigned)} allocated across requests · ${amount(stockRemaining)} unallocated`,
    'record-note',
  ));
  if (demand.allocations.length) {
    const table = document.createElement('table');
    table.className = 'plan-table demand-allocation-table';
    const caption = textElement('caption', `Production allocated to ${demand.reference}`, 'sr-only');
    const head = document.createElement('thead');
    const headings = document.createElement('tr');
    for (const title of ['Plan', 'Allocated to demand', 'Total plan output', 'Plan status', 'Materials']) {
      const heading = textElement('th', title);
      heading.scope = 'col';
      headings.append(heading);
    }
    head.append(headings);
    const body = document.createElement('tbody');
    for (const allocation of demand.allocations) {
      const plan = snapshot.plans.find(item => item.reference === allocation.planReference);
      const target = plan.targets.find(item => item.recipeReference === demand.recipeReference);
      body.append(row([
        demandPlanButton(demand, plan.reference),
        amount(allocation.quantity),
        amount(target.quantity),
        badge(plan.planningStatus),
        badge(planAvailability(plan)),
      ]));
    }
    table.append(caption, head, body);
    const region = document.createElement('div');
    region.className = 'plan-scroll';
    region.tabIndex = 0;
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', `Production allocations for ${demand.reference}`);
    region.append(table);
    cell.append(region);
  }
  detail.append(cell);
  return detail;
}

function createDemandPlan(
  reference,
  trigger,
) {
  try {
    const planReference = planDemand(reference);
    snapshot = getPlanningSnapshot();
    renderList();
    renderDemand();
    openPlan(planReference, trigger);
    message('#plan-feedback', 'Draft created and saved in this browser. Review quantities and schedule.');
  } catch (error) {
    message('#demand-feedback', error.message, true);
  }
}

function renderDemand() {
  const unplanned = snapshot.demands.filter(demand => demand.additionalRequired > 0).length;
  const requestLabel = unplanned === 1 ? 'request' : 'requests';
  find('#demand-count').textContent = `${unplanned} ${requestLabel} awaiting planning`;
  find('#demand-count').title = 'Requests still needing a planning allocation. Allocated demand may still await approval, production or fulfillment.';
  const query = find('#demand-search').value;
  const date = find('#demand-required-date').value;
  const matches = filterDemands(snapshot.demands, {query, date, view: demandView});
  const records = [];
  for (const demand of matches) {
    const identity = document.createElement('div');
    const reference = button(
      demand.reference,
      `Review demand ${demand.reference}`,
      () => {
        if (expandedDemands.has(demand.reference)) {
          expandedDemands.delete(demand.reference);
        } else {
          expandedDemands.add(demand.reference);
        }
        renderDemand();
        focusDemandSource(demand.reference);
      },
    );
    reference.dataset.demand = demand.reference;
    reference.dataset.action = 'details';
    reference.classList.add('demand-reference');
    reference.setAttribute('aria-expanded', String(expandedDemands.has(demand.reference)));
    reference.setAttribute('aria-controls', `demand-detail-${demand.reference}`);
    identity.append(reference, textElement('small', demand.customer, 'plan-secondary-text'));
    const state = document.createElement('div');
    const status = badge(demandPlanningStatus(demand));
    if (demand.additionalRequired > 0) {
      status.classList.add('shortage');
      status.classList.remove('unchecked');
    }
    state.append(status);
    if (demand.planReferences.length) {
      const plans = snapshot.plans.filter(plan => demand.planReferences.includes(plan.reference));
      const shortPlans = plans.filter(plan => planAvailability(plan) === 'Shortage').length;
      let context = `${plans.length} linked plans`;
      if (plans.length === 1) {
        context = `${plans[0].reference} · Materials ${planAvailability(plans[0]).toLocaleLowerCase('en-PH')}`;
      } else if (shortPlans) {
        context += ` · ${shortPlans} with shortages`;
      }
      state.append(textElement('small', context, 'plan-secondary-text'));
    }
    const actions = document.createElement('div');
    actions.className = 'demand-row-actions';
    if (demand.additionalRequired > 0) {
      const candidates = demandPlanCandidates(snapshot, demand.reference);
      if (candidates.length) {
        const usePlan = button(
          'Use existing plan',
          `Allocate an existing draft to ${demand.reference}`,
          trigger => openAllocation(demand.reference, trigger),
        );
        usePlan.className = 'plan-button primary';
        usePlan.dataset.demand = demand.reference;
        usePlan.dataset.action = 'allocate';
        usePlan.setAttribute('aria-haspopup', 'dialog');
        actions.append(usePlan);
      }
      const create = button(
        'Create draft plan',
        `Create draft production plan for ${demand.reference}`,
        trigger => createDemandPlan(demand.reference, trigger),
      );
      create.className = candidates.length ? 'plan-button secondary' : 'plan-button primary';
      create.dataset.demand = demand.reference;
      create.dataset.action = 'create';
      actions.append(create);
    } else if (demand.planReferences.length === 1) {
      const view = demandPlanButton(demand, demand.planReferences[0]);
      view.textContent = 'View plan';
      actions.append(view);
    }
    records.push(row([
      identity,
      product(demand.recipeReference),
      formatPlanDate(demand.requiredDate),
      amount(demand.additionalRequired),
      state,
      actions,
    ]));
    const detail = demandDetailRow(demand);
    detail.hidden = !expandedDemands.has(demand.reference);
    records.push(detail);
  }
  find('#incoming-rows').replaceChildren(...records);
  find('#incoming-region').hidden = !matches.length;
  find('#demand-list-empty').hidden = Boolean(matches.length);
  const filtered = Boolean(query || date);
  let demandEmptyIcon = 'orders';
  if (filtered) {
    demandEmptyIcon = 'search';
  } else if (snapshot.demands.length && !unplanned) {
    demandEmptyIcon = 'check';
  }
  find('#demand-list-empty-icon').innerHTML = icon(demandEmptyIcon);
  find('#clear-demand-filters').hidden = !filtered;
  const viewLabel = demandView === 'needs-planning' ? 'Needs planning' : 'All demand';
  find('#demand-result-count').textContent = `${viewLabel} · ${matches.length} ${matches.length === 1 ? 'request' : 'requests'}`;
  find('#demand-empty-title').textContent = filtered
    ? 'No matching demand'
    : demandView === 'needs-planning' ? 'No demand needs planning' : 'No sales demand available';
  let emptyMessage = 'Open All demand to review existing stock and production allocations.';
  if (filtered) {
    emptyMessage = 'Clear the filters or try another search.';
  } else if (!snapshot.demands.length) {
    emptyMessage = 'Sales requests will appear here when available.';
  }
  find('#demand-empty-message').textContent = emptyMessage;
  find('#demand-empty-action').textContent = filtered ? 'Clear filters' : 'View all demand';
  find('#demand-empty-action').hidden = !snapshot.demands.length;
  for (const control of document.querySelectorAll('[data-demand-view]')) {
    control.setAttribute('aria-pressed', String(control.dataset.demandView === demandView));
  }
  populate(
    '#history-rows',
    '#history-region',
    '#history-empty',
    snapshot.salesHistory.map(sale => row([
      formatPlanDate(sale.date),
      product(sale.recipeReference),
      amount(sale.quantity, sale.unit),
    ])),
  );
}

function showDemandWorklist(updateHistory = true) {
  if (!find('#planning-list').hidden) {
    planListScroll = window.scrollY;
  }
  find('#planning-list').hidden = true;
  workspace.hidden = true;
  salesWorkspace.hidden = false;
  renderDemand();
  if (updateHistory) {
    const url = new URL(location.href);
    url.searchParams.set('screen', 'demand');
    url.searchParams.delete('plan');
    history.pushState(null, '', url);
  }
  window.scrollTo(0, 0);
  find('#sales-demand-title').focus();
}

function closeDemandWorklist() {
  salesWorkspace.hidden = true;
  workspace.hidden = true;
  find('#planning-list').hidden = false;
  const url = new URL(location.href);
  url.searchParams.delete('screen');
  url.searchParams.delete('plan');
  history.replaceState(null, '', url);
  window.scrollTo(0, planListScroll);
  openSales.focus({preventScroll: true});
}

function renderAllocationOptions() {
  const demand = snapshot.demands.find(item => item.reference === allocationReference);
  const candidates = demandPlanCandidates(snapshot, allocationReference);
  find('#allocation-demand-summary').textContent = `${demand.reference} · ${product(demand.recipeReference)} · ${amount(demand.additionalRequired)} still to plan`;
  find('#allocation-plan-rows').replaceChildren(...candidates.map(candidate => {
    const schedule = document.createElement('div');
    schedule.append(
      textElement('strong', candidate.planReference),
      textElement('small', `${formatPlanDate(candidate.date)} · ${formatPlanTime(candidate.startTime)}`, 'plan-secondary-text'),
    );
    const allocate = button(
      `Allocate ${amount(candidate.quantity)}`,
      `Allocate ${amount(candidate.quantity)} from ${candidate.planReference}`,
      () => {
        try {
          const before = demand.planned;
          snapshot = allocateDemandToPlan(allocationReference, candidate.planReference);
          const updated = snapshot.demands.find(item => item.reference === allocationReference);
          renderList();
          renderDemand();
          allocationDialog.close();
          message('#demand-feedback', `${amount(updated.planned - before)} allocated from ${candidate.planReference}. Saved in this browser.`);
        } catch (error) {
          message('#allocation-feedback', error.message, true);
        }
      },
    );
    allocate.className = 'plan-button primary';
    allocate.dataset.plan = candidate.planReference;
    return row([schedule, badge(candidate.materialStatus), amount(candidate.available), allocate]);
  }));
  find('#allocation-empty').hidden = Boolean(candidates.length);
  find('#allocation-region').hidden = !candidates.length;
}

function openAllocation(
  reference,
  trigger,
) {
  allocationReference = reference;
  allocationOpener = trigger;
  message('#allocation-feedback', '');
  renderAllocationOptions();
  allocationDialog.showModal();
  find('#close-allocation').focus();
}

function renderList() {
  const date = find('#plan-date').value;
  const query = find('#plan-search').value;
  const availability = find('#plan-availability').value;
  const status = find('#plan-status').value;
  const sort = find('#plan-sort').value;
  const orders = getProductionOrders();
  const matches = filterPlans(snapshot.plans, {
    query,
    date,
    availability,
    status,
    sort,
    view: currentView,
    today: shortcutDate('today'),
    orders,
  });
  const viewNames = {
    today: 'Today’s plans',
    attention: 'Needs attention',
    all: 'All plans',
  };
  const countLabel = matches.length === 1 ? 'plan' : 'plans';
  find('#plan-count').textContent = `${viewNames[currentView]} · ${matches.length} ${countLabel}`;
  const descriptions = [];
  if (date) {
    descriptions.push(formatPlanDate(date));
  }
  if (availability) {
    descriptions.push(`Materials ${availability.toLocaleLowerCase('en-PH')}`);
  }
  if (status) {
    descriptions.push(status);
  }
  if (sort === 'reference') {
    descriptions.push('Sorted by plan reference');
  }
  find('#active-plan-filters').textContent = descriptions.join(' · ');
  find('#active-plan-filters').hidden = !descriptions.length;
  find('#toggle-plan-filters').textContent = descriptions.length
    ? `Filters (${descriptions.length})`
    : 'Filters';
  const filtered = Boolean(query || descriptions.length);
  find('#clear-plan-filters').hidden = !filtered;
  const rows = matches.map(plan => {
    const reference = button(
      plan.reference,
      `View plan ${plan.reference}`,
      trigger => openPlan(plan.reference, trigger),
    );
    reference.dataset.plan = plan.reference;
    reference.classList.add('plan-reference');
    const schedule = document.createElement('div');
    schedule.append(
      textElement('span', formatPlanDate(plan.date)),
      textElement('small', formatPlanTime(plan.startTime), 'plan-secondary-text'),
    );
    const products = document.createElement('div');
    for (const target of plan.targets) {
      products.append(textElement(
        'span',
        `${product(target.recipeReference)} · ${amount(target.quantity, target.unit)}`,
        'plan-product-line',
      ));
    }
    const lifecycle = document.createElement('div');
    lifecycle.append(badge(plan.planningStatus));
    const progress = planExecutionSummary(plan, orders);
    if (progress) {
      lifecycle.append(textElement('small', progress, 'plan-secondary-text'));
    }
    const materials = document.createElement('div');
    materials.append(badge(planAvailability(plan)));
    const shortages = plan.materials.filter(material => material.shortage > 0);
    if (shortages.length) {
      const ingredientLabel = shortages.length === 1 ? 'ingredient' : 'ingredients';
      materials.append(textElement(
        'small',
        `${shortages.length} ${ingredientLabel} short`,
        'plan-secondary-text',
      ));
    }
    const navigation = textElement('span', '', 'plan-row-chevron');
    navigation.setAttribute('aria-hidden', 'true');
    navigation.innerHTML = icon('chevron');
    const planRow = row([
      reference,
      schedule,
      products,
      lifecycle,
      materials,
      navigation,
    ]);
    planRow.className = 'plan-navigable-row';
    planRow.addEventListener('click', event => {
      if (
        event.defaultPrevented
        || event.button !== 0
        || event.ctrlKey
        || event.metaKey
        || event.shiftKey
        || event.altKey
        || event.target.closest(
          'a, button, input, select, textarea, label, summary, '
          + '[contenteditable]:not([contenteditable="false"]), '
          + '[role="button"], [role="link"]',
        )
      ) {
        return;
      }
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed) {
        return;
      }
      openPlan(plan.reference, reference);
    });
    return planRow;
  });
  find('#plan-rows').replaceChildren(...rows);
  find('#plan-table-region').hidden = !matches.length;
  find('#plans-empty').hidden = Boolean(matches.length);
  const emptyTitles = {
    today: 'No plans scheduled for today',
    attention: 'No plans need attention',
    all: 'No production plans available',
  };
  find('#plans-empty-title').textContent = emptyTitles[currentView];
  let emptyIcon = 'plans';
  if (filtered) {
    emptyIcon = 'search';
  } else if (currentView === 'attention' && snapshot.plans.length) {
    emptyIcon = 'check';
  }
  find('#plans-empty-icon').innerHTML = icon(emptyIcon);
  if (filtered) {
    find('#plans-empty-title').textContent = 'No matching plans';
    find('#plans-empty-message').textContent = 'Clear the filters or try another search.';
  } else {
    find('#plans-empty-message').textContent = currentView === 'today'
      ? 'There are no plans scheduled for today. Open All plans to review other dates.'
      : 'There are no plans in this view.';
  }
  find('#empty-clear-plan-filters').textContent = filtered ? 'Clear filters' : 'View all plans';
  find('#empty-clear-plan-filters').hidden = !snapshot.plans.length;
  for (const control of document.querySelectorAll('[data-view]')) {
    control.setAttribute('aria-pressed', String(control.dataset.view === currentView));
  }
}

function renderMaterials(plan) {
  const materials = [...plan.materials].sort((a, b) => (
    Number(b.shortage > 0) - Number(a.shortage > 0)
  ));
  const visible = materials.filter(material => (
    !find('#shortages-only').checked || material.shortage > 0
  ));
  const rows = visible.map(material => {
    const sources = plan.targets.filter(target => (
      getRecipe(target.recipeReference).ingredients.some(ingredient => (
        ingredient.name === material.name && ingredient.unit === material.unit
      ))
    )).map(target => product(target.recipeReference));
    const identity = document.createElement('div');
    identity.append(
      textElement('span', material.name),
      textElement('small', sources.join(', '), 'plan-secondary-text'),
    );
    return row([
      identity,
      amount(material.required, material.unit),
      amount(material.available, material.unit),
      amount(material.shortage, material.unit),
      badge(materialAvailability(material)),
    ]);
  });
  populate('#material-rows', '#material-region', '#materials-empty', rows);
  let title = 'No ingredient requirements';
  let explanation = 'Ingredient requirements will appear here when this plan has production targets.';
  let emptyIcon = 'results';
  const unchecked = planAvailability(plan) === 'Not checked';
  const hasMaterials = plan.materials.length > 0;
  if (hasMaterials && unchecked) {
    title = 'Material availability needs checking';
    explanation = 'Check recorded stock to identify ingredient shortages for this plan.';
  } else if (hasMaterials) {
    title = 'No ingredient shortages';
    explanation = 'Recorded stock covers all ingredient requirements for this plan.';
    emptyIcon = 'check';
  }
  find('#materials-empty-title').textContent = title;
  find('#materials-empty-message').textContent = explanation;
  find('#materials-empty [data-empty-icon]').innerHTML = icon(emptyIcon);
  find('#materials-empty-action').hidden = !hasMaterials;
  find('#materials-empty-action').textContent = unchecked ? 'Check materials' : 'View all ingredients';
  find('#materials-toolbar').hidden = !hasMaterials;
  find('#material-check-time').hidden = !hasMaterials;
  find('#material-stock-note').hidden = !hasMaterials;
}

function targetSurplus(
  target,
  demands,
) {
  const extra = document.createElement('div');
  extra.id = `surplus-${target.recipeReference}`;
  if (!demands.length) {
    extra.textContent = 'Internal target';
    return extra;
  }
  const recipe = getRecipe(target.recipeReference);
  const net = demands.reduce((total, demand) => total + demand.planAllocated, 0);
  extra.append(textElement('span', amount(Math.max(0, target.quantity - net), recipe.yieldUnit)));
  extra.title = 'Planned quantity not allocated to linked sales demand. This quantity has not necessarily been produced.';
  return extra;
}

function renderTargets(plan) {
  const hasDemand = plan.demands.length > 0;
  for (const column of document.querySelectorAll('[data-demand-column]')) {
    column.hidden = !hasDemand;
  }
  const rows = plan.targets.map(target => {
    const recipe = getRecipe(target.recipeReference);
    const identity = document.createElement('div');
    identity.append(
      textElement('strong', recipe.productName),
      textElement('small', target.recipeReference, 'plan-secondary-text'),
    );
    const planned = document.createElement('div');
    const display = textElement('span', amount(target.quantity, target.unit));
    display.dataset.displayField = '';
    const input = document.createElement('input');
    input.type = 'number';
    input.id = `target-${target.recipeReference}`;
    input.dataset.recipe = target.recipeReference;
    input.dataset.editField = '';
    input.className = 'target-quantity-input';
    input.setAttribute('aria-label', `${recipe.productName} planned quantity in ${target.unit}`);
    input.min = recipe.yieldQuantity;
    input.step = recipe.yieldQuantity;
    input.max = recipe.yieldQuantity * 1000;
    input.required = true;
    input.value = target.quantity;
    planned.append(display, input);
    const batches = document.createElement('div');
    const batchCount = textElement('span', quantity(target.batches));
    batchCount.id = `batches-${target.recipeReference}`;
    batches.append(
      batchCount,
      textElement('small', `${amount(recipe.yieldQuantity, recipe.yieldUnit)} / batch`, 'plan-secondary-text'),
    );
    const values = [identity, planned, batches];
    if (hasDemand) {
      const demands = plan.demands.filter(demand => (
        demand.recipeReference === target.recipeReference
      ));
      const net = demands.reduce((total, demand) => total + demand.planAllocated, 0);
      const extra = targetSurplus(target, demands);
      values.push(demands.length ? amount(net, target.unit) : '—', extra);
    }
    return row(values);
  });
  populate('#target-rows', '#target-region', '#targets-empty', rows);
  find('#plan-demand-origin').textContent = hasDemand
    ? `${plan.demands.length} linked sales demand references`
    : 'Internal production plan';
  find('#plan-demand-origin').hidden = !plan.targets.length;
}

function renderPriority(plan) {
  const shortages = plan.materials.filter(material => material.shortage > 0);
  const unchecked = planAvailability(plan) === 'Not checked';
  const strip = find('#plan-priority');
  strip.hidden = !shortages.length && !unchecked;
  if (shortages.length) {
    find('#plan-priority-description').textContent = plan.planningStatus === 'Confirmed'
      ? `${shortages.length} ingredient shortages affect material readiness.`
      : `${shortages.length} ingredient shortages to resolve before release.`;
  } else if (unchecked) {
    find('#plan-priority-description').textContent = 'Check material availability before submitting for approval.';
  }
}

function renderOrders(plan) {
  const orders = getProductionOrders().filter(order => order.planReference === plan.reference);
  const destination = `../production-orders/production-orders.html?plan=${encodeURIComponent(plan.reference)}`;
  find('#linked-orders').href = destination;
  find('#orders-toolbar').hidden = !orders.length;
  find('#orders-tab-count').textContent = orders.length;
  find('#linked-order-list').replaceChildren();
  if (orders.length) {
    const region = document.createElement('div');
    region.className = 'plan-scroll';
    region.tabIndex = 0;
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', 'Linked production orders');
    const table = document.createElement('table');
    table.className = 'plan-table';
    const head = document.createElement('thead');
    const headings = document.createElement('tr');
    for (const title of ['Order / batch', 'Product', 'Quantity', 'Status', '']) {
      const cell = textElement('th', title);
      cell.scope = 'col';
      if (!title) {
        cell.append(textElement('span', 'Actions', 'sr-only'));
      }
      headings.append(cell);
    }
    head.append(headings);
    const body = document.createElement('tbody');
    for (const order of orders) {
      const identity = document.createElement('div');
      identity.append(
        textElement('span', order.reference),
        textElement('small', order.batchReference, 'plan-secondary-text'),
      );
      const action = textElement('a', 'View order', 'plan-button view-plan');
      action.href = `${destination}&order=${encodeURIComponent(order.reference)}`;
      action.setAttribute('aria-label', `View production order ${order.reference}`);
      body.append(row([
        identity,
        order.product,
        amount(order.quantity, order.unit),
        order.status,
        action,
      ]));
    }
    table.append(head, body);
    region.append(table);
    find('#linked-order-list').append(region);
  }
  find('#orders-empty').hidden = orders.length > 0;
  find('#orders-empty-message').textContent = plan.planningStatus === 'Confirmed'
    ? 'Production orders will appear here when this confirmed plan is released.'
    : 'Production orders will appear here after this plan is confirmed and released.';
}

function applyEditMode() {
  const editable = (
    currentPlan().planningStatus === 'Draft'
    && !currentPlan().executionLinked
  );
  find('#edit-plan').hidden = !editable || isEditing;
  find('#submit-plan').hidden = !editable || isEditing;
  find('#save-plan').hidden = !isEditing;
  find('#cancel-plan-edit').hidden = !isEditing;
  find('#target-edit-note').hidden = !isEditing || !currentPlan().targets.length;
  for (const field of workspace.querySelectorAll('[data-edit-field]')) {
    field.hidden = !isEditing;
    field.disabled = !isEditing;
  }
  for (const field of workspace.querySelectorAll('[data-display-field]')) {
    field.hidden = isEditing;
  }
  workspace.classList.toggle('is-editing', isEditing);
}

function selectTab(
  name,
  focus = false,
) {
  selectedTab = name;
  for (const tab of workspace.querySelectorAll('[role="tab"]')) {
    const selected = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    find(`#${tab.getAttribute('aria-controls')}`).hidden = !selected;
  }
  if (focus) {
    find(`#tab-${name}`).focus();
  }
}

function renderDetails() {
  const plan = currentPlan();
  dirty = false;
  find('#plan-detail-title').textContent = `Production plan ${plan.reference}`;
  find('#plan-lifecycle').replaceChildren(badge(plan.planningStatus));
  find('#plan-lifecycle').title = 'Plan approval status. Confirmed does not mean materials are issued or production can start.';
  find('#plan-schedule-date').textContent = formatPlanDate(plan.date);
  find('#plan-schedule-time').textContent = formatPlanTime(plan.startTime);
  find('#draft-date').value = plan.date;
  find('#draft-time').value = plan.startTime;
  let lockMessage = '';
  if (plan.executionLinked) {
    lockMessage = 'Schedule and quantities locked · Production orders released';
  } else if (plan.planningStatus === 'Awaiting approval') {
    lockMessage = 'Schedule and quantities locked · Awaiting Admin approval';
  }
  find('#plan-lock-message').textContent = lockMessage;
  find('#plan-lock-message').hidden = !lockMessage;
  renderPriority(plan);
  renderTargets(plan);
  renderMaterials(plan);
  renderOrders(plan);
  applyEditMode();
  selectTab(selectedTab);
  populate('#demand-rows', '#demand-region', '#demand-empty', plan.demands.map(demand => row([
    demand.reference,
    product(demand.recipeReference),
    amount(demand.quantity),
    amount(demand.allocated),
    amount(demand.netRequired),
    amount(demand.planAllocated),
    formatPlanDate(demand.requiredDate),
  ])));
  find('#demand-tab-count').textContent = plan.demands.length;
  const shortages = plan.materials.filter(material => material.shortage > 0);
  find('#materials-tab-count').textContent = shortages.length
    ? `${shortages.length} short`
    : '';
  find('#check-materials').textContent = plan.materialsChecked ? 'Recheck availability' : 'Check materials';
  find('#material-check-time').textContent = plan.materialsCheckedAt
    ? `Last checked ${formatTimestamp(plan.materialsCheckedAt)}`
    : 'Last check time not recorded';
  find('#prepare-request').hidden = planAvailability(plan) !== 'Shortage' || Boolean(plan.shortageRequest);
  const request = plan.shortageRequest;
  find('#plan-request-link').hidden = !request;
  find('#jump-shortage').textContent = request
    ? `${request.reference} · ${request.status}`
    : '';
  find('#request-title').textContent = request
    ? `Internal shortage request ${request.reference}`
    : 'Internal shortage request';
  summary(find('#request-summary'), [
    ['Production plan', plan.reference],
    ['Needed by', `${formatPlanDate(plan.date)} · ${formatPlanTime(plan.startTime)}`],
    ['Internal review status', request?.status || 'Not prepared'],
    ['Purchasing handoff', 'Pending — receipt and approval are not recorded'],
    ['Created', formatTimestamp(request?.createdAt)],
  ]);
  find('#shortage-rows').replaceChildren(...shortages.map(material => row([
    material.name,
    amount(material.required, material.unit),
    amount(material.available, material.unit),
    amount(material.shortage, material.unit),
  ])));
  find('#shortage-current-note').hidden = shortages.length > 0;
  find('#shortage-region').hidden = !shortages.length;
  const checked = planAvailability(plan) === 'Available';
  find('#shortage-current-note-title').textContent = checked
    ? 'No current ingredient shortages'
    : 'Material availability needs checking';
  find('#shortage-current-note-message').textContent = checked
    ? 'Recorded stock covers the current requirements. The existing request remains available for review.'
    : 'Recheck material availability to review the current shortages for this plan.';
  find('#shortage-current-note [data-empty-icon]').innerHTML = icon(checked ? 'check' : 'results');
}

function openPlan(
  reference,
  trigger,
  updateHistory = true,
) {
  if (!snapshot.plans.some(plan => plan.reference === reference)) {
    message('#planning-feedback', 'The requested plan could not be found.', true);
    return;
  }
  if (workspace.hidden) {
    listScroll = window.scrollY;
    returnToSalesDemand = !salesWorkspace.hidden;
    opener = trigger;
  }
  salesWorkspace.hidden = true;
  currentReference = reference;
  find('#shortages-only').checked = currentPlan().materials.some(material => material.shortage > 0);
  isEditing = false;
  selectedTab = 'overview';
  message('#plan-feedback', '');
  renderDetails();
  find('#planning-list').hidden = true;
  workspace.hidden = false;
  setBackButton(
    close,
    returnToSalesDemand ? 'Back to sales demand' : 'Back to plans',
  );
  if (updateHistory) {
    const url = new URL(location.href);
    url.searchParams.set('plan', reference);
    history.pushState(null, '', url);
  }
  window.scrollTo(0, 0);
  find('#plan-detail-title').focus();
}

function closePlan() {
  const discarded = dirty;
  dirty = false;
  isEditing = false;
  workspace.hidden = true;
  find('#planning-list').hidden = false;
  const url = new URL(location.href);
  url.searchParams.delete('plan');
  history.replaceState(null, '', url);
  if (discarded) {
    message('#planning-feedback', 'Unsaved changes were discarded.');
  }
  if (returnToSalesDemand) {
    returnToSalesDemand = false;
    find('#planning-list').hidden = true;
    salesWorkspace.hidden = false;
    window.scrollTo(0, listScroll);
    focusDemandSource(
      opener?.dataset.demand,
      opener?.dataset.action,
      opener?.dataset.linkedPlan,
    );
    if (discarded) {
      message('#demand-feedback', 'Unsaved changes were discarded.');
    }
    return;
  }
  window.scrollTo(0, listScroll);
  const source = document.querySelector(`#plan-rows button[data-plan="${currentReference}"]`);
  (source || find('#plan-search')).focus({ preventScroll: true });
}

function draftValues() {
  return {
    date: find('#draft-date').value,
    startTime: find('#draft-time').value,
    targets: [...find('#target-rows').querySelectorAll('input')].map(input => ({
      recipeReference: input.dataset.recipe,
      quantity: Number(input.value),
    })),
  };
}

function perform(
  action,
  success,
) {
  const restoreEditFocus = (
    document.activeElement.matches('[data-edit-field]')
    || ['save-plan', 'submit-plan'].includes(document.activeElement.id)
  );
  try {
    action();
    snapshot = getPlanningSnapshot();
    isEditing = false;
    renderList();
    renderDemand();
    renderDetails();
    message('#plan-feedback', success);
    message('#planning-feedback', success);
    if (restoreEditFocus) {
      const destination = find('#edit-plan').hidden
        ? find('#plan-detail-title')
        : find('#edit-plan');
      destination.focus({ preventScroll: true });
    }
  } catch (error) {
    message('#plan-feedback', error.message, true);
  }
}

function shortcutDate(shortcut) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = name => parts.find(item => item.type === name).value;
  const today = `${part('year')}-${part('month')}-${part('day')}`;
  if (shortcut === 'tomorrow') {
    return new Date(Date.parse(`${today}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  }
  return today;
}

function clearFilters() {
  for (const selector of ['#plan-search', '#plan-date', '#plan-availability', '#plan-status']) {
    find(selector).value = '';
  }
  find('#plan-sort').value = 'schedule';
  renderList();
  find('#plan-search').focus();
}

form.addEventListener('input', event => {
  if (!event.target.matches('[data-edit-field]')) {
    return;
  }
  dirty = true;
  if (event.target.dataset.recipe) {
    const recipe = getRecipe(event.target.dataset.recipe);
    const batches = Number(event.target.value) / recipe.yieldQuantity;
    find(`#batches-${recipe.reference}`).textContent = quantity(batches);
    const surplus = find(`#surplus-${recipe.reference}`);
    if (surplus) {
      const demands = currentPlan().demands.filter(demand => (
        demand.recipeReference === recipe.reference
      ));
      surplus.replaceWith(targetSurplus({
        recipeReference: recipe.reference,
        quantity: Number(event.target.value),
      }, demands));
    }
  }
  message('#plan-feedback', 'Unsaved changes.');
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (isEditing) {
    perform(() => savePlan(currentReference, draftValues()), 'Draft saved.');
  }
});
find('#edit-plan').addEventListener('click', () => {
  isEditing = true;
  applyEditMode();
  selectTab('overview');
  find('#draft-date').focus();
});
find('#cancel-plan-edit').addEventListener('click', () => {
  isEditing = false;
  renderDetails();
  message('#plan-feedback', '');
  find('#edit-plan').focus();
});
find('#submit-plan').addEventListener('click', () => perform(() => {
  const latest = getPlanningSnapshot().plans.find(plan => plan.reference === currentReference);
  if (planAvailability(latest) === 'Not checked') {
    selectTab('materials');
    throw new Error('Check materials before submitting for approval.');
  }
  savePlan(currentReference, draftValues(), true);
}, 'Plan saved in this browser for Admin approval.'));
find('#check-materials').addEventListener('click', () => perform(() => {
  if (dirty) {
    throw new Error('Save or cancel your draft changes before checking materials.');
  }
  checkPlanMaterials(currentReference);
}, 'Availability rechecked against current recorded stock.'));
find('#prepare-request').addEventListener('click', () => perform(() => {
  if (dirty) {
    throw new Error('Save changes and check materials before preparing a request.');
  }
  prepareShortageRequest(currentReference);
}, 'Internal shortage request saved in this browser. Purchasing handoff is pending.'));
find('#shortages-only').addEventListener('change', () => renderMaterials(currentPlan()));
find('#materials-empty-action').addEventListener('click', () => {
  if (planAvailability(currentPlan()) === 'Not checked') {
    find('#check-materials').click();
    return;
  }
  find('#shortages-only').checked = false;
  renderMaterials(currentPlan());
  find('#shortages-only').focus();
});
find('#review-materials').addEventListener('click', () => selectTab('materials', true));
const requestDialog = find('#shortage-request-dialog');
find('#jump-shortage').addEventListener('click', () => {
  requestDialog.showModal();
  find('#close-shortage-request').focus();
});
find('#close-shortage-request').addEventListener('click', () => requestDialog.close());
requestDialog.addEventListener('close', () => find('#jump-shortage').focus());
const tabs = [...workspace.querySelectorAll('[role="tab"]')];
for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab.dataset.tab));
  tab.addEventListener('keydown', event => {
    let index = tabs.indexOf(tab);
    if (event.key === 'ArrowRight') {
      index = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      index = (index + tabs.length - 1) % tabs.length;
    } else if (event.key === 'Home') {
      index = 0;
    } else if (event.key === 'End') {
      index = tabs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    selectTab(tabs[index].dataset.tab, true);
  });
}
for (const control of document.querySelectorAll('[data-view]')) {
  control.addEventListener('click', () => {
    currentView = control.dataset.view;
    find('#plan-date').value = '';
    find('#plan-sort').value = 'schedule';
    renderList();
  });
}
find('#toggle-plan-filters').addEventListener('click', () => {
  const filters = find('#plan-filters');
  filters.hidden = !filters.hidden;
  find('#toggle-plan-filters').setAttribute('aria-expanded', String(!filters.hidden));
});
find('#plan-date').addEventListener('change', () => {
  if (find('#plan-date').value && currentView === 'today') {
    currentView = 'all';
  }
  renderList();
});
for (const selector of ['#plan-availability', '#plan-status', '#plan-sort']) {
  find(selector).addEventListener('change', renderList);
}
find('#plan-search').addEventListener('input', renderList);
find('#clear-plan-filters').addEventListener('click', clearFilters);
find('#empty-clear-plan-filters').addEventListener('click', () => {
  if (find('#clear-plan-filters').hidden) {
    currentView = 'all';
  }
  clearFilters();
});
openSales.addEventListener('click', () => showDemandWorklist());
closeSales.addEventListener('click', closeDemandWorklist);
find('#close-allocation').addEventListener('click', () => allocationDialog.close());
allocationDialog.addEventListener('close', () => {
  if (!salesWorkspace.hidden) {
    focusDemandSource(allocationReference, allocationOpener?.dataset.action);
  }
});
for (const control of document.querySelectorAll('[data-demand-view]')) {
  control.addEventListener('click', () => {
    demandView = control.dataset.demandView;
    renderDemand();
  });
}
find('#demand-search').addEventListener('input', renderDemand);
find('#demand-required-date').addEventListener('change', renderDemand);
function clearDemandFilters() {
  find('#demand-search').value = '';
  find('#demand-required-date').value = '';
  renderDemand();
  find('#demand-search').focus();
}
find('#clear-demand-filters').addEventListener('click', clearDemandFilters);
find('#demand-empty-action').addEventListener('click', () => {
  if (!find('#demand-search').value && !find('#demand-required-date').value) {
    demandView = 'all';
  }
  clearDemandFilters();
});
close.addEventListener('click', closePlan);
window.addEventListener('popstate', () => {
  if (allocationDialog.open) {
    allocationDialog.close();
  }
  const url = new URL(location.href);
  const reference = url.searchParams.get('plan');
  if (reference) {
    if (url.searchParams.get('screen') === 'demand' && workspace.hidden) {
      salesWorkspace.hidden = false;
    }
    openPlan(reference, null, false);
  } else if (!workspace.hidden) {
    closePlan();
    if (url.searchParams.get('screen') !== 'demand') {
      closeDemandWorklist();
    }
  } else if (url.searchParams.get('screen') === 'demand') {
    showDemandWorklist(false);
  } else {
    closeDemandWorklist();
  }
});
window.addEventListener('storage', event => {
  if (['pan-de-gaianna.operations.planning.v1', 'pan-de-gaianna.operations.orders.v1'].includes(event.key)) {
    location.reload();
  }
});
for (const element of document.querySelectorAll('[data-empty-icon]')) {
  element.innerHTML = icon(element.dataset.emptyIcon);
}
setBackButton(close, 'Back to plans');
setBackButton(closeSales, 'Back to production plans');
renderList();
renderDemand();
if (storageNotice) {
  message('#planning-feedback', storageNotice, true);
}
if (new URL(location.href).searchParams.get('screen') === 'demand') {
  showDemandWorklist(false);
}
const initialReference = new URL(location.href).searchParams.get('plan');
if (initialReference) {
  openPlan(initialReference, null, false);
}
