import { sampleRecipes } from './sample-recipes.js';

export const ingredientKey = ingredient => `${ingredient.name}|${ingredient.unit}`;
export const recipeFor = reference => sampleRecipes.find(recipe => recipe.reference === reference);
export const requirementFor = (demand, allocated) => Math.max(0, demand.quantity - allocated);

export function requirements(targets) {
  const totals = new Map();
  for (const target of targets) {
    const recipe = recipeFor(target.recipeReference);
    if (!recipe) throw new Error('Recipe not found.');
    for (const ingredient of recipe.ingredients) {
      const key = ingredientKey(ingredient);
      const material = totals.get(key) || { ingredientKey: key, name: ingredient.name, unit: ingredient.unit, required: 0 };
      material.required = Number((material.required + ingredient.quantity * target.quantity / recipe.yieldQuantity).toFixed(6));
      totals.set(key, material);
    }
  }
  return [...totals.values()];
}

export function availabilityOf(plan) {
  if (!plan.materials.length || plan.materials.some(row => row.available == null)) return 'Not checked';
  return plan.materials.some(row => row.shortage > 0) ? 'Shortage' : 'Available';
}

export function readinessOf(plan) {
  if (!plan.targets.length || !plan.date || !plan.startTime) return 'Incomplete';
  const availability = availabilityOf(plan);
  if (availability === 'Not checked') return 'Needs material check';
  if (availability === 'Shortage') return 'On hold';
  if (plan.planningStatus !== 'Confirmed') return plan.planningStatus === 'Awaiting approval' ? 'Awaiting approval' : 'Needs confirmation';
  return 'Ready for production';
}

export function derivePlanning(state) {
  const finishedRemaining = new Map(state.finishedGoods.map(stock => [stock.recipeReference, stock.quantity]));
  const demands = [...state.demands].sort((a,b) => a.requiredDate.localeCompare(b.requiredDate) || a.reference.localeCompare(b.reference)).map(demand => {
    const sellable = state.finishedGoods.find(stock => stock.recipeReference === demand.recipeReference)?.quantity ?? 0;
    const allocated = Math.min(demand.quantity, finishedRemaining.get(demand.recipeReference) || 0);
    finishedRemaining.set(demand.recipeReference, (finishedRemaining.get(demand.recipeReference) || 0) - allocated);
    const linked = state.plans.filter(plan => plan.demandReferences.includes(demand.reference));
    const planned = linked.reduce((sum,plan) => sum + (plan.targets.find(target => target.recipeReference === demand.recipeReference)?.quantity || 0), 0);
    return { ...demand, sellable, allocated, netRequired: requirementFor(demand,allocated), planned,
      additionalRequired: Math.max(0, requirementFor(demand,allocated) - planned), planReferences: linked.map(plan => plan.reference) };
  });
  const stock = new Map(state.rawMaterials.map(material => [material.ingredientKey, material.quantity]));
  const plans = [...state.plans].sort((a,b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.reference.localeCompare(b.reference)).map(base => {
    const plan = { ...base, demands: demands.filter(demand => base.demandReferences.includes(demand.reference)),
      targets: base.targets.map(target => ({...target, unit:recipeFor(target.recipeReference).yieldUnit, batches:target.quantity/recipeFor(target.recipeReference).yieldQuantity})),
      materials: requirements(base.targets).map(material => {
        const available = base.materialsChecked ? stock.get(material.ingredientKey) ?? null : null;
        return { ...material, available, shortage: available == null ? null : Number(Math.max(0, material.required - available).toFixed(6)) };
      }),
    };
    plan.readiness = readinessOf(plan);
    // Only a fully checked, confirmed plan commits mock raw stock. Drafts and
    // short plans reserve nothing, so their snapshots never spend the pool twice.
    if (plan.readiness === 'Ready for production') for (const material of plan.materials) stock.set(material.ingredientKey, Number((stock.get(material.ingredientKey)-material.required).toFixed(6)));
    if (base.shortageRequest) plan.shortageRequest = { ...base.shortageRequest, neededBy:plan.date,
      lines:plan.materials.filter(material => material.shortage > 0).map(material => ({...material})) };
    return plan;
  });
  return { ...state, demands, plans };
}

export function validatePlanDraft(state, reference, draft) {
  const plan = state.plans.find(item => item.reference === reference);
  if (!plan || plan.executionLinked || plan.planningStatus !== 'Draft') throw new Error('This plan is locked for editing.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || Number.isNaN(Date.parse(draft.date)) || new Date(`${draft.date}T00:00:00Z`).toISOString().slice(0,10) !== draft.date) throw new Error('Enter a valid production date.');
  if(draft.date<state.scenarioDate)throw new Error('Production must use the scenario date or a later date.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.startTime)) throw new Error('Enter a valid start time.');
  if (plan.demandReferences.some(reference => draft.date > state.demands.find(demand => demand.reference === reference).requiredDate)) throw new Error('Production must be scheduled by the demand required date.');
  if (draft.targets.length !== plan.targets.length) throw new Error('Keep all planned products.');
  if(new Set(draft.targets.map(target=>target.recipeReference)).size!==draft.targets.length)throw new Error('Each planned product must appear once.');
  for (const target of draft.targets) {
    const recipe = recipeFor(target.recipeReference);
    if (!recipe || !plan.targets.some(item => item.recipeReference === target.recipeReference)) throw new Error('Select a valid recipe.');
    if (!Number.isSafeInteger(target.quantity) || target.quantity <= 0 || target.quantity/recipe.yieldQuantity > 1000) throw new Error('Enter a positive whole-piece target of at most 1,000 batches.');
    if (target.quantity % recipe.yieldQuantity !== 0) throw new Error(`${recipe.productName} targets must use full batches of ${recipe.yieldQuantity} ${recipe.yieldUnit}.`);
    const netRequired = derivePlanning(state).demands.filter(demand => plan.demandReferences.includes(demand.reference)&&demand.recipeReference===target.recipeReference).reduce((sum,demand)=>sum+demand.netRequired,0);
    if (target.quantity < netRequired) throw new Error(`${recipe.productName} target must cover the net demand of ${netRequired} ${recipe.yieldUnit}.`);
  }
}
