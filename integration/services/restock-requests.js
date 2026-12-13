// Inventory → Operations: an approved finished-goods restock request becomes an Operations demand,
// listed under "Sales requests awaiting planning" until a production plan covers it.
import { createPlanningSeed } from '../../modules/operations/data/planning-seed.js';
import { getApprovedRecipes } from '../../modules/operations/data/sample-recipes.js';
import { sampleProductionDate } from '../../modules/operations/data/sample-scenario.js';

export const planningKey = 'pan-de-gaianna.operations.planning.v2';

// The Operations recipe that bakes a product, or null when Operations does not make it.
export function recipeForProduct(productName) {
  const name = String(productName || '').trim().toLowerCase();
  return getApprovedRecipes().find(recipe => String(recipe.productName || recipe.name).toLowerCase() === name) || null;
}

// request: { id, productName, quantity, remarks }. Returns { demandReference } or throws with a reason.
export function sendRestockToOperations(request) {
  const recipe = recipeForProduct(request.productName);
  if (!recipe) throw new Error(`Operations has no approved recipe for ${request.productName}, so it cannot be baked.`);
  if (!Number.isInteger(request.quantity) || request.quantity <= 0) throw new Error('Enter a whole quantity above 0.');
  let state = null;
  try { state = JSON.parse(globalThis.localStorage.getItem(planningKey)); } catch { state = null; }
  if (!state || state.version !== 1 || !Array.isArray(state.demands)) state = createPlanningSeed();
  const existing = state.demands.find(demand => demand.sourceReference === request.id);
  if (existing) return { demandReference: existing.reference };
  const number = Math.max(0, ...state.demands.map(demand => Number(String(demand.reference).split('-').pop()) || 0)) + 1;
  const demand = {
    reference: `DEM-${String(number).padStart(3, '0')}`,
    customer: `Inventory restock ${request.id}${request.remarks ? ` · ${request.remarks}` : ''}`,
    recipeReference: recipe.reference,
    quantity: request.quantity,
    unit: recipe.yieldUnit,
    requiredDate: sampleProductionDate,
    sourceReference: request.id,
  };
  state.demands.push(demand);
  globalThis.localStorage.setItem(planningKey, JSON.stringify(state));
  return { demandReference: demand.reference };
}
