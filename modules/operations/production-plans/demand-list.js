import { recipeFor } from '../data/planning-model.js';

export function demandPlanningStatus(demand) {
  if (demand.netRequired === 0) {
    return 'Covered by stock';
  }
  if (demand.additionalRequired > 0) {
    return demand.planned > 0 ? 'Partially planned' : 'Unplanned';
  }
  if (demand.allocations.some(allocation => allocation.planningStatus === 'Draft')) {
    return 'Draft linked';
  }
  if (demand.allocations.some(allocation => allocation.planningStatus === 'Awaiting approval')) {
    return 'Awaiting approval';
  }
  return 'Confirmed plan linked';
}

export function filterDemands(
  demands,
  {
    query = '',
    date = '',
    view = 'needs-planning',
  } = {},
) {
  const term = query.trim().toLocaleLowerCase('en-PH');
  return demands.filter(demand => (
    (view !== 'needs-planning' || demand.additionalRequired > 0)
    && (!date || demand.requiredDate === date)
    && [
      demand.reference,
      demand.customer,
      recipeFor(demand.recipeReference)?.productName || demand.recipeReference,
      ...demand.planReferences,
    ].some(value => value.toLocaleLowerCase('en-PH').includes(term))
  )).sort((a, b) => (
    a.requiredDate.localeCompare(b.requiredDate)
    || a.reference.localeCompare(b.reference)
  ));
}
