import { sampleRecipes } from '../data/sample-recipes.js';
import { availabilityOf } from '../data/planning-model.js';
import { startBlocker } from '../data/production-orders-model.js';

export function getRecipe(reference) {
  return sampleRecipes.find(recipe => recipe.reference === reference);
}

export function materialAvailability(material) {
  if (material.available == null || material.shortage == null) {
    return 'Not checked';
  }
  return material.shortage > 0 ? 'Shortage' : 'Available';
}

export const planAvailability = availabilityOf;

export function planNeedsAttention(
  plan,
  orders = [],
) {
  const linked = orders.filter(order => order.planReference === plan.reference);
  if (
    linked.length
    && linked.every(order => ['Completed', 'Cancelled'].includes(order.status))
  ) {
    return false;
  }
  if (
    plan.planningStatus !== 'Confirmed'
    || planAvailability(plan) !== 'Available'
    || !linked.length
  ) {
    return true;
  }
  return linked.some(order => (
    Boolean(order.cancellationRequest)
    || (
      !['Completed', 'Cancelled', 'In progress'].includes(order.status)
      && Boolean(startBlocker(order))
    )
  ));
}

export function planExecutionSummary(
  plan,
  orders = [],
) {
  const linked = orders.filter(order => order.planReference === plan.reference);
  if (!linked.length) {
    return plan.planningStatus === 'Confirmed' ? 'Awaiting order release' : '';
  }
  const counts = new Map();
  for (const order of linked) {
    let label = order.status.toLocaleLowerCase('en-PH');
    if (order.status === 'Ready') {
      label = startBlocker(order) ? 'awaiting start prerequisites' : 'ready to start';
    }
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts].map(([label, count]) => `${count} ${label}`).join(' · ');
}

export function filterPlans(
  plans,
  {
    query = '',
    date = '',
    availability = '',
    status = '',
    sort = 'schedule',
    view = 'all',
    today = '',
    orders = [],
  } = {},
) {
  const term = query.trim().toLocaleLowerCase('en-PH');
  return plans.filter(plan => {
    const searchable = [
      plan.reference,
      ...plan.targets.map(target => (
        getRecipe(target.recipeReference)?.productName || target.recipeReference
      )),
      ...plan.demands.map(demand => demand.reference),
    ];
    return (
      (view !== 'today' || plan.date === today)
      && (view !== 'attention' || planNeedsAttention(plan, orders))
      && (!date || plan.date === date)
      && (!availability || planAvailability(plan) === availability)
      && (!status || plan.planningStatus === status)
      && searchable.some(value => value.toLocaleLowerCase('en-PH').includes(term))
    );
  }).sort((a, b) => {
    if (sort === 'reference') {
      return a.reference.localeCompare(b.reference);
    }
    if (sort === 'attention') {
      const groupOrder = Number(planNeedsAttention(b, orders))
        - Number(planNeedsAttention(a, orders));
      if (groupOrder) {
        return groupOrder;
      }
    }
    return (
      a.date.localeCompare(b.date)
      || a.startTime.localeCompare(b.startTime)
      || a.reference.localeCompare(b.reference)
    );
  });
}

export function formatPlanDate(date) {
  if (!date) return 'Not specified';
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(new Date(`${date}T00:00:00+08:00`));
}

export function formatPlanTime(time) {
  const [hour, minute] = time.split(':');
  return `${String(Number(hour) % 12 || 12).padStart(2, '0')}:${minute} ${Number(hour) < 12 ? 'AM' : 'PM'}`;
}
