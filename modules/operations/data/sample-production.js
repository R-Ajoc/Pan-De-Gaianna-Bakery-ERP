import { sampleProductionPlans } from './sample-production-plans.js';
import { sampleRecipes } from './sample-recipes.js';
import { sampleProductionDate } from './sample-scenario.js';

// Explicit execution snapshots, not automatic conversion of plans into orders.
// One entry is one standard recipe batch. Unchecked/future plans have no batches.
const batchDefinitions = [
  { reference: 'PRD-001', planReference: 'PLN-001', recipeReference: 'RCP-001', status: 'Completed' },
  { reference: 'PRD-002', planReference: 'PLN-001', recipeReference: 'RCP-001', status: 'In progress' },
  { reference: 'PRD-003', planReference: 'PLN-002', recipeReference: 'RCP-001', status: 'On hold' },
  { reference: 'PRD-004', planReference: 'PLN-002', recipeReference: 'RCP-002', status: 'On hold' },
];
export const sampleBatches = Object.freeze(batchDefinitions.map(definition => {
  const plan = sampleProductionPlans.find(item => item.reference === definition.planReference);
  const recipe = sampleRecipes.find(item => item.reference === definition.recipeReference);
  return Object.freeze({ ...definition, date: plan.date, startTime: plan.startTime,
    product: recipe.productName, detail: `${plan.reference} · ${recipe.name}`,
    quantity: recipe.yieldQuantity, unit: recipe.yieldUnit,
  });
}).filter(batch => batch.date === sampleProductionDate));

// Alerts reuse the exact material rows shown in Planning, without double-counting
// a plan-level shortage once for every affected batch.
export const sampleShortages = Object.freeze(sampleProductionPlans.flatMap(plan => {
  const batches = sampleBatches.filter(batch => batch.planReference === plan.reference && batch.status === 'On hold');
  if (!batches.length) return [];
  return plan.materials.filter(material => material.available != null && material.shortage > 0)
    .map(material => Object.freeze({ ...material, planReference: plan.reference, batches: batches.map(batch => batch.reference) }));
}));
