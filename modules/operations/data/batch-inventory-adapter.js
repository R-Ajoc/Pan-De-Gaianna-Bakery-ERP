import './order-reference-migration.js';
import { productionOrderSeeds } from './production-order-seed.js';
import { sampleRecipes } from './sample-recipes.js';
import { readHandoffs } from './handoff-store.js';
import { assignedBranch, currentActor } from './operations-context.js';
import { recordProductionUsage, trackedStock } from '../../../integration/services/inventory-ledger.js';

// Shared mock Inventory boundary. Replace this adapter with Inventory's atomic
// check/deduct/start endpoint. Never write a second deduction from Results.
export const batchProcessingKey = 'pan-de-gaianna.operations.batch-processing.v2';
export function readProcessedBatches() {
  const raw=globalThis.localStorage?.getItem(batchProcessingKey);
  if (!raw) return {};
  const saved=JSON.parse(raw);
  if (saved.version!==1 || !saved.batches || typeof saved.batches!=='object' || Array.isArray(saved.batches)) throw new Error('Saved batch deductions could not be read.');
  return saved.batches;
}
const materialKey=line=>`${line.name}|${line.unit}`;

export function branchInventorySnapshot(rawMaterials, receiver, branch=assignedBranch) {
  const batches=readProcessedBatches();
  const rawOrders=globalThis.localStorage?.getItem('pan-de-gaianna.operations.orders.v2');
  let legacy={};
  if (rawOrders) { try {legacy=JSON.parse(rawOrders).orders||{};} catch { throw new Error('Saved order allocations could not be read.'); } }
  const balances=new Map(rawMaterials.map(line=>[materialKey(line),{...line}]));
  const allocations={};
  const allocate=(reference,lines)=>{
    allocations[reference]=lines;
    for (const line of lines) {
      const balance=balances.get(materialKey(line));
      if (balance) balance.quantity=Number((balance.quantity-line.required).toFixed(6));
    }
  };
  for (const seed of [...productionOrderSeeds,...receiver.releases]) {
    if (seed.branchId && seed.branchId!==branch.id) continue;
    const processed=batches[`${branch.id}|${seed.reference}`];
    if (processed) {allocate(seed.reference,processed.materials);continue;}
    // Historical issued/started batches were already allocated; preserve them.
    if (seed.materialsIssued || receiver.issues[seed.reference] || legacy[seed.reference]?.started) {
      const recipe=seed.recipeSnapshot||sampleRecipes.find(item=>item.reference===seed.recipeReference);
      allocate(seed.reference,recipe.ingredients.map(line=>({name:line.name,unit:line.unit,required:line.quantity})));
    }
  }
  for (const handoff of readHandoffs()) {
    if (handoff.kind!=='unused-return' || receiver.responses[handoff.reference]?.decision!=='Received') continue;
    if (handoff.payload.branchId && handoff.payload.branchId!==branch.id) continue;
    for (const line of handoff.payload.materials) {
      const balance=balances.get(materialKey(line));
      if (balance) balance.quantity=Number((balance.quantity+line.quantity).toFixed(6));
    }
  }
  for (const [reference,decision] of Object.entries(receiver.decisions)) {
    if (!decision.returnedAt || !allocations[reference]) continue;
    for (const line of allocations[reference]) {
      const balance=balances.get(materialKey(line));
      if (balance) balance.quantity=Number((balance.quantity+line.required).toFixed(6));
    }
  }
  // Integration: for ingredients Inventory tracks, its real stock (already net of started batches,
  // purchases and returns) replaces this simulated balance. Untracked ingredients keep the simulation.
  for (const balance of balances.values()) {
    const real=trackedStock(balance.name,balance.unit);
    if (real!=null) balance.quantity=Number(real.toFixed(6));
  }
  return {branchId:branch.id, materials:[...balances.values()], allocations, batches};
}

export function processBatch(order, inventoryProvider, branch=assignedBranch) {
  if (order.branchId!==branch.id) throw new Error('This batch belongs to another branch.');
  const batches=readProcessedBatches(), key=`${branch.id}|${order.reference}`;
  if (batches[key]) return batches[key];
  // Recheck the current balance at action time, rather than trust rendered data.
  const inventory=inventoryProvider();
  const previous=inventory.allocations[order.reference]||[];
  const materials=order.materials.map(line=>{
    if (!line.name || !line.unit || !Number.isFinite(line.required) || line.required<=0) throw new Error('Valid recipe ingredient quantities are required.');
    const available=inventory.materials.find(item=>materialKey(item)===materialKey(line))?.quantity;
    const allocated=previous.find(item=>materialKey(item)===materialKey(line))?.required||0;
    if (!Number.isFinite(available) || available+allocated+1e-8<line.required) throw new Error(`${line.name}: insufficient stock. Recheck materials or report the shortage.`);
    return {name:line.name,unit:line.unit,required:line.required,deductedNow:Number(Math.max(0,line.required-allocated).toFixed(6))};
  });
  if (!materials.length) throw new Error('A recipe with ingredient requirements is required.');
  const record={reference:`USE-${branch.id}-${order.reference}`,branchId:branch.id,orderReference:order.reference,batchReference:order.batchReference,
    recipeReference:order.recipeReference,processedAt:new Date().toISOString(),processedBy:currentActor(),materials};
  try {
    if (!globalThis.localStorage) throw new Error('Storage unavailable');
    // One persisted record is both the start event and the deduction evidence.
    globalThis.localStorage.setItem(batchProcessingKey,JSON.stringify({version:1,batches:{...batches,[key]:record}}));
  } catch {throw new Error('Batch start and ingredient deduction were not saved.');}
  recordProductionUsage(record); // Integration: deduct the same ingredients from Inventory's stock
  return record;
}
