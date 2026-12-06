import { sampleRecipes } from '../data/sample-recipes.js';
import { availabilityOf } from '../data/planning-model.js';

export function getRecipe(reference) {
  return sampleRecipes.find(recipe => recipe.reference === reference);
}

export function materialAvailability(material) {
  if (material.available == null || material.shortage == null) return 'Not checked';
  return material.shortage > 0 ? 'Shortage' : 'Available';
}

export const planAvailability = availabilityOf;

export function filterPlans(plans, { query = '', date = '', availability = '', status = '', sort = 'attention' } = {}) {
  const term = query.trim().toLocaleLowerCase('en-PH');
  return plans.filter(plan => (!date || plan.date === date)
    && (!availability || planAvailability(plan) === availability)
    && (!status || plan.planningStatus === status)
    && [plan.reference, ...plan.targets.map(target => getRecipe(target.recipeReference)?.productName || target.recipeReference), ...plan.demands.map(demand => demand.reference)]
      .some(value => value.toLocaleLowerCase('en-PH').includes(term)))
    .sort((a,b) => {
      if(sort === 'reference') return a.reference.localeCompare(b.reference);
      const dateOrder=a.date.localeCompare(b.date);
      if(dateOrder) return dateOrder;
      if(sort === 'attention') {
        const rank={'Not checked':0,Shortage:1,Available:2};
        const attention=rank[planAvailability(a)]-rank[planAvailability(b)];
        if(attention) return attention;
      }
      return a.startTime.localeCompare(b.startTime)||a.reference.localeCompare(b.reference);
    });
}

export function formatPlanDate(date) {
  if (!date) return 'Not specified';
  return new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' }).format(new Date(`${date}T00:00:00+08:00`));
}

export function formatPlanTime(time) {
  const [hour, minute] = time.split(':');
  return `${String(Number(hour) % 12 || 12).padStart(2, '0')}:${minute} ${Number(hour) < 12 ? 'AM' : 'PM'}`;
}
