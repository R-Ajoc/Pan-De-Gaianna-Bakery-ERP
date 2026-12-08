import { sampleRecipes, getApprovedRecipes } from './sample-recipes.js';

export const ingredientKey = ingredient => `${ingredient.name}|${ingredient.unit}`;
export const recipeFor = reference => getApprovedRecipes().find(recipe => recipe.reference === reference);
export const requirementFor = (demand, allocated) => Math.max(0, demand.quantity - allocated);

export function requirements(targets) {
  const totals = new Map();
  for (const target of targets) {
    const recipe = target.recipeSnapshot || recipeFor(target.recipeReference);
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

function buildDemandCoverage(state) {
  const finishedRemaining = new Map(state.finishedGoods.map(stock => [
    stock.recipeReference,
    stock.quantity,
  ]));
  const demands = [...state.demands].sort((a, b) => (
    a.requiredDate.localeCompare(b.requiredDate)
    || a.reference.localeCompare(b.reference)
  )).map(demand => {
    const sellable = state.finishedGoods.find(stock => (
      stock.recipeReference === demand.recipeReference
    ))?.quantity ?? 0;
    const allocated = Math.min(
      demand.quantity,
      finishedRemaining.get(demand.recipeReference) || 0,
    );
    finishedRemaining.set(
      demand.recipeReference,
      (finishedRemaining.get(demand.recipeReference) || 0) - allocated,
    );
    return {
      ...demand,
      sellable,
      allocated,
      netRequired: requirementFor(demand, allocated),
    };
  });
  const demandByReference = new Map(demands.map(demand => [demand.reference, demand]));
  const remainingDemand = new Map(demands.map(demand => [demand.reference, demand.netRequired]));
  const plans = [...state.plans].sort((a, b) => (
    a.date.localeCompare(b.date)
    || a.startTime.localeCompare(b.startTime)
    || a.reference.localeCompare(b.reference)
  ));
  const allocations = new Map(plans.map(plan => [plan.reference, []]));
  const remainingTargets = new Map(plans.flatMap(plan => plan.targets.map(target => [
    `${plan.reference}|${target.recipeReference}`,
    target.quantity,
  ])));

  function assign(
    plan,
    demandReference,
    requested,
  ) {
    const demand = demandByReference.get(demandReference);
    if (!demand) {
      throw new Error('A production plan references an unknown demand.');
    }
    const targetKey = `${plan.reference}|${demand.recipeReference}`;
    if (!remainingTargets.has(targetKey)) {
      throw new Error('A production plan must include the demanded product.');
    }
    if (
      plan.date > demand.requiredDate
      || !['Draft', 'Awaiting approval', 'Confirmed'].includes(plan.planningStatus)
    ) {
      return;
    }
    const quantity = Math.min(
      requested,
      remainingTargets.get(targetKey),
      remainingDemand.get(demandReference),
    );
    if (quantity <= 0) {
      return;
    }
    allocations.get(plan.reference).push({demandReference, quantity});
    remainingTargets.set(targetKey, remainingTargets.get(targetKey) - quantity);
    remainingDemand.set(demandReference, remainingDemand.get(demandReference) - quantity);
  }

  // Explicit reservations take precedence when loading mixed old and new data.
  for (const plan of plans) {
    if (plan.demandAllocations === undefined) {
      continue;
    }
    if (!Array.isArray(plan.demandAllocations)) {
      throw new Error('Invalid production demand allocations.');
    }
    const references = new Set();
    const requestedByRecipe = new Map();
    for (const allocation of plan.demandAllocations) {
      const demand = demandByReference.get(allocation.demandReference);
      if (
        !demand
        || !plan.demandReferences.includes(allocation.demandReference)
        || references.has(allocation.demandReference)
        || !Number.isSafeInteger(allocation.quantity)
        || allocation.quantity <= 0
      ) {
        throw new Error('Invalid production demand allocation.');
      }
      references.add(allocation.demandReference);
      const target = plan.targets.find(item => item.recipeReference === demand.recipeReference);
      const requested = (requestedByRecipe.get(demand.recipeReference) || 0) + allocation.quantity;
      if (!target || requested > target.quantity) {
        throw new Error('Demand allocations exceed the production target.');
      }
      requestedByRecipe.set(demand.recipeReference, requested);
      assign(plan, allocation.demandReference, allocation.quantity);
    }
  }
  // Older records reserved by reference only. Split their finite output by due date.
  for (const plan of plans) {
    if (plan.demandAllocations !== undefined) {
      continue;
    }
    const linked = demands.filter(demand => plan.demandReferences.includes(demand.reference));
    if (linked.length !== new Set(plan.demandReferences).size) {
      throw new Error('A production plan references an unknown demand.');
    }
    for (const demand of linked) {
      assign(plan, demand.reference, remainingDemand.get(demand.reference));
    }
  }
  return {
    allocations,
    demands: demands.map(demand => {
      const linked = plans.flatMap(plan => allocations.get(plan.reference)
        .filter(allocation => allocation.demandReference === demand.reference)
        .map(allocation => ({
          planReference: plan.reference,
          planningStatus: plan.planningStatus,
          quantity: allocation.quantity,
        })));
      const planned = linked.reduce((total, allocation) => total + allocation.quantity, 0);
      return {
        ...demand,
        planned,
        additionalRequired: Math.max(0, demand.netRequired - planned),
        planReferences: linked.map(allocation => allocation.planReference),
        allocations: linked,
      };
    }),
  };
}

export function derivePlanning(state) {
  const coverage = buildDemandCoverage(state);
  const demands = coverage.demands;
  const stock = new Map(state.rawMaterials.map(material => [material.ingredientKey, material.quantity]));
  const plans = [...state.plans].sort((a, b) => (
    a.date.localeCompare(b.date)
    || a.startTime.localeCompare(b.startTime)
    || a.reference.localeCompare(b.reference)
  )).map(base => {
    const demandAllocations = coverage.allocations.get(base.reference);
    const plan = {
      ...base,
      demandAllocations,
      demands: demandAllocations.map(allocation => ({
        ...demands.find(demand => demand.reference === allocation.demandReference),
        planAllocated: allocation.quantity,
      })),
      targets: base.targets.map(target => ({
        ...target,
        unit: (target.recipeSnapshot||recipeFor(target.recipeReference)).yieldUnit,
        batches: target.quantity / (target.recipeSnapshot||recipeFor(target.recipeReference)).yieldQuantity,
      })),
      materials: requirements(base.targets).map(material => {
        const allocated=base.allocatedMaterials?.find(line=>ingredientKey(line)===material.ingredientKey)?.required||0;
        const remaining=stock.get(material.ingredientKey);
        const available=base.materialsChecked && remaining!=null ? remaining+allocated : null;
        return {
          ...material,
          allocated,
          available,
          shortage: available == null
            ? null
            : Number(Math.max(0, material.required - available).toFixed(6)),
        };
      }),
    };
    plan.readiness = readinessOf(plan);
    // Checked confirmed plans commit raw stock in the shared planning simulation.
    if (plan.readiness === 'Ready for production') {
      for (const material of plan.materials) {
        stock.set(
          material.ingredientKey,
          Number((stock.get(material.ingredientKey) - Math.max(0,material.required-material.allocated)).toFixed(6)),
        );
      }
    }
    if (base.shortageRequest) {
      plan.shortageRequest = {
        ...base.shortageRequest,
        neededBy: plan.date,
        lines: plan.materials.filter(material => material.shortage > 0).map(material => ({...material})),
      };
    }
    return plan;
  });
  return {...state, demands, plans};
}

export function demandPlanCandidates(
  snapshot,
  reference,
) {
  const demand = snapshot.demands.find(item => item.reference === reference);
  if (!demand || demand.additionalRequired <= 0) {
    return [];
  }
  return snapshot.plans.filter(plan => (
    plan.planningStatus === 'Draft'
    && !plan.executionLinked
    && plan.date <= demand.requiredDate
  )).flatMap(plan => {
    const target = plan.targets.find(item => item.recipeReference === demand.recipeReference);
    if (!target) {
      return [];
    }
    const reserved = plan.demands.filter(item => item.recipeReference === demand.recipeReference)
      .reduce((total, item) => total + item.planAllocated, 0);
    const available = Math.max(0, target.quantity - reserved);
    if (!available) {
      return [];
    }
    return [{
      planReference: plan.reference,
      date: plan.date,
      startTime: plan.startTime,
      available,
      quantity: Math.min(available, demand.additionalRequired),
      materialStatus: availabilityOf(plan),
    }];
  });
}

export function validatePlanDraft(
  state,
  reference,
  draft,
) {
  const plan = state.plans.find(item => item.reference === reference);
  if (
    !plan
    || plan.executionLinked
    || plan.planningStatus !== 'Draft'
  ) {
    throw new Error('This plan is locked for editing.');
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(draft.date)
    || Number.isNaN(Date.parse(draft.date))
    || new Date(`${draft.date}T00:00:00Z`).toISOString().slice(0, 10) !== draft.date
  ) {
    throw new Error('Enter a valid production date.');
  }
  if (draft.date < state.scenarioDate) {
    throw new Error('Production must use the scenario date or a later date.');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.startTime)) {
    throw new Error('Enter a valid start time.');
  }
  if (plan.demandReferences.some(demandReference => (
    draft.date > state.demands.find(demand => demand.reference === demandReference).requiredDate
  ))) {
    throw new Error('Production must be scheduled by the demand required date.');
  }
  if (draft.targets.length !== plan.targets.length) {
    throw new Error('Keep all planned products.');
  }
  const targetRecipes = new Set(draft.targets.map(target => target.recipeReference));
  if (targetRecipes.size !== draft.targets.length) {
    throw new Error('Each planned product must appear once.');
  }
  const current = derivePlanning(state).plans.find(item => item.reference === reference);
  for (const target of draft.targets) {
    const recipe = target.recipeSnapshot || recipeFor(target.recipeReference);
    if (
      !recipe
      || !plan.targets.some(item => item.recipeReference === target.recipeReference)
    ) {
      throw new Error('Select a valid recipe.');
    }
    if (
      !Number.isSafeInteger(target.quantity)
      || target.quantity <= 0
      || target.quantity / recipe.yieldQuantity > 1000
    ) {
      throw new Error('Enter a positive whole-piece target of at most 1,000 batches.');
    }
    if (target.quantity % recipe.yieldQuantity !== 0) {
      throw new Error(`${recipe.productName} targets must use full batches of ${recipe.yieldQuantity} ${recipe.yieldUnit}.`);
    }
    const allocated = current.demands.filter(demand => (
      demand.recipeReference === target.recipeReference
    )).reduce((total, demand) => total + demand.planAllocated, 0);
    if (target.quantity < allocated) {
      throw new Error(`${recipe.productName} target must cover its allocated demand of ${allocated} ${recipe.yieldUnit}.`);
    }
  }
}
