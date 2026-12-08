import './order-reference-migration.js';
import { assignedBranch } from './operations-context.js';
import { branchInventorySnapshot } from './batch-inventory-adapter.js';
import { productionOrderSeeds } from './production-order-seed.js';
import { readReceiverState } from './mock-receiver-state.js';
import { createPlanningSeed } from './planning-seed.js';
import {
  derivePlanning,
  validatePlanDraft,
  recipeFor,
  availabilityOf,
  demandPlanCandidates,
} from './planning-model.js';

const storageKey = 'pan-de-gaianna.operations.planning.v2';
let memory;
export let storageNotice = '';

function load() {
  if (memory) {
    return memory;
  }
  try {
    const raw = globalThis.localStorage?.getItem(storageKey);
    if (raw) {
      const value = JSON.parse(raw);
      if (
        value.version !== 1
        || !Array.isArray(value.plans)
        || !Array.isArray(value.demands)
        || !Array.isArray(value.rawMaterials)
        || !Array.isArray(value.finishedGoods)
        || !Array.isArray(value.salesHistory)
      ) {
        throw new Error('Invalid saved data');
      }
      derivePlanning(value);
      memory = value;
    }
  } catch {
    storageNotice = 'Saved planning data could not be read. Sample records are shown.';
  }
  if (!memory) {
    memory = createPlanningSeed();
  }
  return memory;
}

function planningState() {
  const state = structuredClone(load());
  const receiver = readReceiverState();
  for (const plan of state.plans) {
    const approval = receiver.approvals[plan.reference];
    if (approval) {plan.planningStatus = approval.status;plan.targets=plan.targets.map(target=>({...target,...(approval.recipeSnapshots?.[target.recipeReference]?{recipeSnapshot:approval.recipeSnapshots[target.recipeReference]}:{})}));}
    if (receiver.releases.some(order => order.planReference === plan.reference)) plan.executionLinked = true;
  }
  for (const delivery of Object.values(receiver.replenishments)) {
    if(delivery.branchId && delivery.branchId!==assignedBranch.id)continue;
    for (const line of delivery.lines) {
      const material = state.rawMaterials.find(item => item.name === line.name && item.unit === line.unit);
      if (material) material.quantity += line.shortage;
    }
  }
  return {state,receiver};
}

export function getBranchInventory() {
  const {state,receiver}=planningState();
  return branchInventorySnapshot(state.rawMaterials,receiver);
}

export function getPlanningSnapshot() {
  const {state,receiver}=planningState();
  const inventory=branchInventorySnapshot(state.rawMaterials,receiver);
  state.rawMaterials=inventory.materials;
  for (const plan of state.plans) {
    const totals=new Map();
    for (const order of [...productionOrderSeeds,...receiver.releases].filter(item=>item.planReference===plan.reference)) {
      for (const line of inventory.allocations[order.reference]||[]) {
        const key=`${line.name}|${line.unit}`;
        totals.set(key,{...line,required:(totals.get(key)?.required||0)+line.required});
      }
    }
    plan.allocatedMaterials=[...totals.values()];
  }
  return derivePlanning(state);
}

function draftState() {
  const next = structuredClone(load());
  const receiver = readReceiverState();
  for (const plan of next.plans) {
    if (receiver.approvals[plan.reference]) plan.planningStatus = receiver.approvals[plan.reference].status;
    if (receiver.releases.some(order=>order.planReference===plan.reference)) plan.executionLinked = true;
  }
  const snapshot = derivePlanning(next);
  for (const plan of next.plans) {
    const projected = snapshot.plans.find(item => item.reference === plan.reference);
    plan.demandAllocations = projected.demandAllocations;
  }
  return next;
}

function commit(next) {
  const snapshot = derivePlanning(structuredClone(next));
  try {
    if (!globalThis.localStorage) {
      throw new Error('Storage unavailable');
    }
    globalThis.localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    throw new Error('Browser storage is unavailable. Changes were not saved.');
  }
  memory = next;
  return snapshot;
}

export function savePlan(
  reference,
  draft,
  submit = false,
) {
  const next = draftState();
  validatePlanDraft(next, reference, draft);
  const plan = next.plans.find(item => item.reference === reference);
  const changed = (
    JSON.stringify(plan.targets) !== JSON.stringify(draft.targets)
    || plan.date !== draft.date
    || plan.startTime !== draft.startTime
  );
  if (submit && (changed || !plan.materialsChecked)) {
    throw new Error('Check materials before submitting for approval.');
  }
  Object.assign(plan, {
    date: draft.date,
    startTime: draft.startTime,
    targets: draft.targets,
    planningStatus: submit ? 'Awaiting approval' : 'Draft',
  });
  if (changed) {
    plan.materialsChecked = false;
    delete plan.materialsCheckedAt;
    delete plan.shortageRequest;
  }
  return commit(next);
}

export function checkPlanMaterials(reference) {
  const next = draftState();
  const plan = next.plans.find(item => item.reference === reference);
  if (!plan) {
    throw new Error('Plan not found.');
  }
  plan.materialsChecked = true;
  plan.materialsCheckedAt = new Date().toISOString();
  return commit(next);
}

export function prepareShortageRequest(reference) {
  const next = draftState();
  const plan = next.plans.find(item => item.reference === reference);
  const derived = derivePlanning(next).plans.find(item => item.reference === reference);
  if (!plan || availabilityOf(derived) !== 'Shortage') {
    throw new Error('Check materials and identify a shortage first.');
  }
  if (plan.shortageRequest) {
    return getPlanningSnapshot();
  }
  const number = Math.max(0, ...next.plans.map(item => (
    Number(item.shortageRequest?.reference.split('-')[1]) || 0
  ))) + 1;
  plan.shortageRequest = {
    reference: `MSR-${String(number).padStart(3, '0')}`,
    status: 'Awaiting Manager review',
    createdAt: new Date().toISOString(),
  };
  return commit(next);
}

export function planDemand(reference) {
  const next = draftState();
  const snapshot = derivePlanning(next);
  const demand = snapshot.demands.find(item => item.reference === reference);
  if (!demand) {
    throw new Error('Demand not found.');
  }
  if (demand.additionalRequired === 0) {
    if (demand.planReferences.length) {
      return demand.planReferences[0];
    }
    throw new Error('Finished goods already cover this demand.');
  }
  const recipe = recipeFor(demand.recipeReference);
  const number = Math.max(0, ...next.plans.map(plan => (
    Number(plan.reference.split('-')[1]) || 0
  ))) + 1;
  const plan = {
    reference: `PLN-${String(number).padStart(3, '0')}`,
    date: demand.requiredDate,
    startTime: '06:00',
    planningStatus: 'Draft',
    executionLinked: false,
    materialsChecked: false,
    demandReferences: [reference],
    demandAllocations: [{demandReference: reference, quantity: demand.additionalRequired}],
    targets: [{
      recipeReference: demand.recipeReference,
      quantity: Math.ceil(demand.additionalRequired / recipe.yieldQuantity) * recipe.yieldQuantity,
    }],
  };
  next.plans.push(plan);
  commit(next);
  return plan.reference;
}

export function allocateDemandToPlan(
  reference,
  planReference,
) {
  const next = draftState();
  const snapshot = derivePlanning(next);
  const candidate = demandPlanCandidates(snapshot, reference).find(plan => (
    plan.planReference === planReference
  ));
  const plan = next.plans.find(item => item.reference === planReference);
  if (!candidate) {
    if (plan?.demandAllocations.some(item => item.demandReference === reference)) {
      return getPlanningSnapshot();
    }
    throw new Error('This plan has no eligible unallocated quantity for the demand.');
  }
  const existing = plan.demandAllocations.find(item => item.demandReference === reference);
  if (existing) {
    existing.quantity += candidate.quantity;
  } else {
    plan.demandAllocations.push({
      demandReference: reference,
      quantity: candidate.quantity,
    });
  }
  if (!plan.demandReferences.includes(reference)) {
    plan.demandReferences.push(reference);
  }
  return commit(next);
}
